#!/usr/bin/env node
/**
 * X Filtered Stream worker — near-instant tweets into Supabase.
 *
 * Env:
 *   TWITTER_API_KEY, TWITTER_API_SECRET
 *   SUPABASE_URL, SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY)
 *   PORT (optional, default 8080) — health check for Fly/Railway
 *   RULE_SYNC_MS (optional, default 300000) — refresh watchlist rules
 *
 * Rules are ONLY `from:{username} -is:retweet` for active twitter_accounts.
 * Do not add broad keyword rules — that burns credits.
 *
 * Run: node workers/twitter-filtered-stream.mjs
 * Deploy: see scripts/TWITTER_STREAM_WORKER.md
 */

import http from 'http';
import { createClient } from '@supabase/supabase-js';
import { normalizeTweet } from '../lib/twitterTweetNormalize.js';
import dotenv from 'dotenv';

dotenv.config();

const X_API_BASE = 'https://api.twitter.com/2';
const TWITTER_API_KEY = process.env.TWITTER_API_KEY;
const TWITTER_API_SECRET = process.env.TWITTER_API_SECRET;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
const PORT = Number(process.env.PORT || 8080);
const RULE_SYNC_MS = Number(process.env.RULE_SYNC_MS || 5 * 60 * 1000);
const RULE_TAG = 'moto_watchlist_v1';

const STREAM_FIELDS = new URLSearchParams({
  'tweet.fields': 'created_at,author_id,text,attachments,public_metrics,referenced_tweets',
  expansions: 'author_id,attachments.media_keys,referenced_tweets.id,referenced_tweets.id.author_id',
  'user.fields': 'name,username,profile_image_url',
  'media.fields': 'url,preview_image_url,type'
});

if (!TWITTER_API_KEY || !TWITTER_API_SECRET) {
  console.error('Missing TWITTER_API_KEY / TWITTER_API_SECRET');
  process.exit(1);
}
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing SUPABASE_URL / SUPABASE key');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const state = {
  connected: false,
  lastTweetAt: null,
  tweetsStored: 0,
  lastError: null,
  accounts: 0,
  startedAt: new Date().toISOString()
};

let bearerCache = null;
let bearerAt = 0;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function getBearerToken({ force = false } = {}) {
  if (!force && bearerCache && Date.now() - bearerAt < 55 * 60 * 1000) {
    return bearerCache;
  }
  const credentials = Buffer.from(`${TWITTER_API_KEY}:${TWITTER_API_SECRET}`).toString('base64');
  const res = await fetch('https://api.twitter.com/oauth2/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: 'grant_type=client_credentials'
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Bearer token failed: ${err}`);
  }
  const data = await res.json();
  bearerCache = data.access_token;
  bearerAt = Date.now();
  return bearerCache;
}

async function xJson(method, path, { body, bearerToken } = {}) {
  const token = bearerToken || (await getBearerToken());
  const res = await fetch(`${X_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const msg = json?.detail || json?.title || text || res.statusText;
    const err = new Error(`X API ${method} ${path}: ${msg}`);
    err.status = res.status;
    err.body = json;
    throw err;
  }
  return json;
}

async function loadWatchlist() {
  const { data, error } = await supabase
    .from('twitter_accounts')
    .select('username, display_name, avatar_url, is_active')
    .eq('is_active', true);

  if (error) throw error;
  const accounts = (data || []).filter((a) => a.username);
  state.accounts = accounts.length;
  return accounts;
}

/** Build one rule value: from:a OR from:b … -is:retweet (max ~1024 chars) */
function buildRuleValues(usernames) {
  const values = [];
  let chunk = [];
  let len = 0;
  const suffix = ' -is:retweet';

  for (const raw of usernames) {
    const u = String(raw).replace(/^@/, '').trim();
    if (!u) continue;
    const piece = `from:${u}`;
    const nextLen =
      len + piece.length + (chunk.length ? 4 : 0) + suffix.length; // " OR "
    if (chunk.length && nextLen > 1000) {
      values.push(`${chunk.join(' OR ')}${suffix}`);
      chunk = [piece];
      len = piece.length;
    } else {
      chunk.push(piece);
      len += piece.length + (chunk.length > 1 ? 4 : 0);
    }
  }
  if (chunk.length) values.push(`${chunk.join(' OR ')}${suffix}`);
  return values;
}

async function syncRules(accounts) {
  const usernames = accounts.map((a) => a.username);
  const desiredValues = new Set(buildRuleValues(usernames));

  const existing = await xJson('GET', '/tweets/search/stream/rules');
  const current = existing?.data || [];
  const currentOurs = current.filter((r) => r.tag === RULE_TAG);
  const currentValues = new Set(currentOurs.map((r) => r.value));
  const valuesMatch =
    desiredValues.size === currentValues.size &&
    [...desiredValues].every((v) => currentValues.has(v));

  if (valuesMatch) {
    console.log(`✅ Stream rules already in sync (${desiredValues.size} rule(s), ${usernames.length} accounts)`);
    return;
  }

  if (currentOurs.length) {
    await xJson('POST', '/tweets/search/stream/rules', {
      body: { delete: { ids: currentOurs.map((r) => r.id) } }
    });
    console.log(`🗑️  Removed ${currentOurs.length} old rule(s)`);
  }

  if (desiredValues.size === 0) {
    console.warn('⚠️  No active twitter_accounts — stream will idle');
    return;
  }

  const add = [...desiredValues].map((value) => ({ value, tag: RULE_TAG }));
  const added = await xJson('POST', '/tweets/search/stream/rules', {
    body: { add }
  });
  if (added?.errors?.length) {
    console.error('Rule add errors:', JSON.stringify(added.errors));
  }
  console.log(`✅ Applied ${add.length} stream rule(s) for ${usernames.length} accounts`);
}

async function storeTweet(row, accountByUser) {
  const key = row.account_username?.toLowerCase();
  const acct = accountByUser.get(key);
  if (acct) {
    row.account_username = acct.username; // canonical casing for FK
    if (!row.author_avatar && acct.avatar_url) row.author_avatar = acct.avatar_url;
  }

  // Only store watchlist authors (stream shouldn't deliver others if rules are tight)
  if (!accountByUser.has(row.account_username.toLowerCase())) {
    console.log(`  skip non-watchlist @${row.account_username}`);
    return false;
  }

  const { error } = await supabase.from('tweets').upsert(row, {
    onConflict: 'twitter_id',
    ignoreDuplicates: false
  });
  if (error) {
    console.error('  upsert error:', error.message);
    return false;
  }

  await supabase
    .from('twitter_accounts')
    .update({
      last_fetched: new Date().toISOString(),
      last_tweet_id: row.twitter_id,
      display_name: row.author_name || undefined,
      avatar_url: row.author_avatar || undefined
    })
    .eq('username', row.account_username);

  state.tweetsStored += 1;
  state.lastTweetAt = new Date().toISOString();
  console.log(`📨 @${row.account_username}: ${row.text?.slice(0, 80)}…`);
  return true;
}

async function handleStreamLine(line, accountByUser) {
  const trimmed = line.trim();
  if (!trimmed) return; // keep-alive newline

  let payload;
  try {
    payload = JSON.parse(trimmed);
  } catch {
    console.warn('Non-JSON stream line:', trimmed.slice(0, 120));
    return;
  }

  if (payload.errors) {
    console.error('Stream errors:', JSON.stringify(payload.errors));
    state.lastError = JSON.stringify(payload.errors);
    return;
  }

  const tweet = payload.data;
  if (!tweet) return;

  const row = normalizeTweet(tweet, payload.includes || {}, {});
  if (!row) return;

  await storeTweet(row, accountByUser);
}

async function connectStream(accountByUser) {
  const token = await getBearerToken();
  const url = `${X_API_BASE}/tweets/search/stream?${STREAM_FIELDS}`;

  console.log('🔌 Connecting to filtered stream…');
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Stream connect failed ${res.status}: ${errText}`);
  }

  state.connected = true;
  state.lastError = null;
  console.log('✅ Stream connected');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n');
      buffer = parts.pop() || '';
      for (const part of parts) {
        await handleStreamLine(part, accountByUser);
      }
    }
  } finally {
    state.connected = false;
    console.warn('⚠️  Stream disconnected');
  }
}

function startHealthServer() {
  const server = http.createServer((req, res) => {
    if (req.url === '/health' || req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          ...state,
          uptime_s: Math.round(process.uptime())
        })
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });
  server.listen(PORT, () => console.log(`❤️  Health on :${PORT}/health`));
  return server;
}

async function main() {
  startHealthServer();
  console.log('🐦 X filtered stream worker starting…');

  let backoffMs = 1000;
  let accounts = await loadWatchlist();
  let accountByUser = new Map(
    accounts.map((a) => [a.username.toLowerCase(), a])
  );

  await syncRules(accounts);

  // Periodic rule sync (new accounts in Supabase)
  setInterval(async () => {
    try {
      accounts = await loadWatchlist();
      accountByUser = new Map(
        accounts.map((a) => [a.username.toLowerCase(), a])
      );
      await syncRules(accounts);
    } catch (err) {
      console.error('Rule sync failed:', err.message);
      state.lastError = err.message;
    }
  }, RULE_SYNC_MS).unref?.();

  while (true) {
    try {
      await connectStream(accountByUser);
      backoffMs = 1000; // clean disconnect → quick retry
    } catch (err) {
      state.connected = false;
      state.lastError = err.message;
      console.error('Stream error:', err.message);
      if (err.status === 401) {
        await getBearerToken({ force: true });
      }
      // Pay-per-use = 1 connection. Rapid reconnects leave ghost slots on X.
      if (/TooManyConnections|maximum allowed connection/i.test(err.message)) {
        backoffMs = Math.max(backoffMs, 120_000);
      }
      if (/ProvisioningSubscription/i.test(err.message)) {
        backoffMs = Math.max(backoffMs, 60_000);
      }
    }
    console.log(`⏳ Reconnect in ${Math.round(backoffMs / 1000)}s…`);
    await sleep(backoffMs);
    backoffMs = Math.min(backoffMs * 2, 5 * 60_000);
  }
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
