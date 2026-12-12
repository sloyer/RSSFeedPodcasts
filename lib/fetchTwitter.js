// lib/fetchTwitter.js - Official X API v2 Integration (pay-per-use)
// Cost control: since_id per account, 15-min cron, skip RT-only noise.
import { supabase } from './supabaseClient.js';

const TWITTER_API_KEY = process.env.TWITTER_API_KEY;
const TWITTER_API_SECRET = process.env.TWITTER_API_SECRET;
const X_API_BASE = 'https://api.twitter.com/2';

/** Process-local bearer cache (reused across accounts in one serverless invocation) */
let cachedBearer = null;
let cachedBearerAt = 0;
const BEARER_TTL_MS = 55 * 60 * 1000; // refresh before typical 2h expiry

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getBearerToken({ force = false } = {}) {
  if (
    !force &&
    cachedBearer &&
    Date.now() - cachedBearerAt < BEARER_TTL_MS
  ) {
    return cachedBearer;
  }

  const credentials = Buffer.from(`${TWITTER_API_KEY}:${TWITTER_API_SECRET}`).toString('base64');

  const response = await fetch('https://api.twitter.com/oauth2/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: 'grant_type=client_credentials'
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`Failed to get Bearer Token: ${err.error_description || response.statusText}`);
  }

  const data = await response.json();
  cachedBearer = data.access_token;
  cachedBearerAt = Date.now();
  return cachedBearer;
}

/**
 * fetch with 429 / 5xx backoff. X rate-limit headers honored when present.
 */
async function xFetch(url, { bearerToken, maxRetries = 3 } = {}) {
  let attempt = 0;
  let token = bearerToken;

  while (true) {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (response.status === 401 && attempt === 0) {
      token = await getBearerToken({ force: true });
      attempt += 1;
      continue;
    }

    if (response.status === 429 || response.status >= 500) {
      if (attempt >= maxRetries) return response;
      const retryAfter = Number(response.headers.get('retry-after'));
      const backoffMs = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000
        : Math.min(30_000, 1000 * 2 ** attempt);
      console.warn(`  ⏳ X API ${response.status}, retry in ${backoffMs}ms (attempt ${attempt + 1})`);
      await sleep(backoffMs);
      attempt += 1;
      continue;
    }

    return response;
  }
}

// Resolve usernames → user IDs and store them (one-time per account)
async function resolveUserIds(bearerToken, accounts) {
  const unresolved = accounts.filter((a) => !a.twitter_user_id);
  if (unresolved.length === 0) return;

  // X /users/by allows up to 100 usernames per request
  const usernames = unresolved.map((a) => a.username).join(',');
  const response = await xFetch(
    `${X_API_BASE}/users/by?usernames=${encodeURIComponent(usernames)}&user.fields=name,username,profile_image_url`,
    { bearerToken }
  );

  if (!response.ok) {
    console.error('Failed to resolve user IDs:', await response.text());
    return;
  }

  const data = await response.json();
  if (!data.data) return;

  for (const user of data.data) {
    await supabase
      .from('twitter_accounts')
      .update({
        twitter_user_id: user.id,
        display_name: user.name,
        avatar_url: user.profile_image_url?.replace('_normal.', '_400x400.')
      })
      .eq('username', user.username);

    console.log(`  ✅ Resolved @${user.username} → ID ${user.id}`);
  }
}

// Fetch new tweets for one account using since_id to minimize reads
async function fetchNewTweets(bearerToken, account) {
  const params = new URLSearchParams({
    max_results: '10',
    // Keep expansions — needed for media + quoted authors; billed only for returned resources
    'tweet.fields': 'created_at,author_id,text,attachments,public_metrics,referenced_tweets',
    expansions: 'author_id,attachments.media_keys,referenced_tweets.id,referenced_tweets.id.author_id',
    'user.fields': 'name,username,profile_image_url',
    'media.fields': 'url,preview_image_url,type'
  });

  // Only fetch tweets newer than the last one we stored (saves reads/cost)
  if (account.last_tweet_id) {
    params.set('since_id', account.last_tweet_id);
  }

  const response = await xFetch(
    `${X_API_BASE}/users/${account.twitter_user_id}/tweets?${params}`,
    { bearerToken }
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    console.error(`  ❌ API error for @${account.username}:`, err?.detail || response.statusText);
    return [];
  }

  const data = await response.json();

  if (!data.data || data.data.length === 0) return [];

  const mediaMap = {};
  if (data.includes?.media) {
    for (const media of data.includes.media) {
      mediaMap[media.media_key] = media.url || media.preview_image_url || null;
    }
  }

  const authorMap = {};
  if (data.includes?.users) {
    for (const user of data.includes.users) {
      authorMap[user.id] = {
        name: user.name,
        username: user.username,
        avatar: user.profile_image_url?.replace('_normal.', '_400x400.')
      };
    }
  }

  const quotedTweetsMap = {};
  if (data.includes?.tweets) {
    for (const qt of data.includes.tweets) {
      quotedTweetsMap[qt.id] = qt;
    }
  }

  const tweets = [];
  for (const tweet of data.data) {
    // Skip retweets
    if (tweet.text?.startsWith('RT @')) continue;

    const author = authorMap[tweet.author_id] || {};

    let imageUrl = null;
    if (tweet.attachments?.media_keys?.length > 0) {
      imageUrl = mediaMap[tweet.attachments.media_keys[0]] || null;
    }

    let quotedTweet = null;
    const quotedRef = tweet.referenced_tweets?.find((r) => r.type === 'quoted');
    if (quotedRef) {
      const qt = quotedTweetsMap[quotedRef.id];
      if (qt) {
        const qtAuthor = authorMap[qt.author_id] || {};
        let qtImageUrl = null;
        if (qt.attachments?.media_keys?.length > 0) {
          qtImageUrl = mediaMap[qt.attachments.media_keys[0]] || null;
        }
        quotedTweet = {
          twitter_id: qt.id,
          text: qt.text,
          author_username: qtAuthor.username || '',
          author_name: qtAuthor.name || '',
          author_avatar: qtAuthor.avatar || null,
          image_url: qtImageUrl,
          tweet_url: `https://x.com/${qtAuthor.username}/status/${qt.id}`
        };
      }
    }

    let tweetText = tweet.text;
    if (quotedTweet) {
      tweetText = tweetText.replace(/\s*https:\/\/t\.co\/\S+$/, '').trim();
    }

    tweets.push({
      twitter_id: tweet.id,
      account_username: account.username,
      text: tweetText,
      author_name: author.name || account.display_name || account.username,
      author_avatar: author.avatar || account.avatar_url || null,
      posted_at: tweet.created_at,
      tweet_url: `https://x.com/${account.username}/status/${tweet.id}`,
      image_url: imageUrl,
      like_count: tweet.public_metrics?.like_count || 0,
      retweet_count: tweet.public_metrics?.retweet_count || 0,
      reply_count: tweet.public_metrics?.reply_count || 0,
      quote_count: tweet.public_metrics?.quote_count || 0,
      quoted_tweet: quotedTweet
    });
  }

  return tweets;
}

// Main function
async function fetchTwitterFeeds(daysBack = 2) {
  const startTime = Date.now();
  let totalTweets = 0;
  let accountsProcessed = 0;
  let accountsFailed = 0;

  try {
    if (!TWITTER_API_KEY || !TWITTER_API_SECRET) {
      throw new Error('TWITTER_API_KEY and TWITTER_API_SECRET are required');
    }

    console.log('🐦 Starting X API fetch...');

    const bearerToken = await getBearerToken();
    console.log('✅ Bearer Token obtained');

    const { data: accounts, error: accountError } = await supabase
      .from('twitter_accounts')
      .select('*')
      .eq('is_active', true);

    if (accountError) throw accountError;
    console.log(`📊 Processing ${accounts.length} accounts...`);

    await resolveUserIds(bearerToken, accounts);

    const { data: resolvedAccounts } = await supabase
      .from('twitter_accounts')
      .select('*')
      .eq('is_active', true)
      .not('twitter_user_id', 'is', null);

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysBack);

    let allTweets = [];

    for (const account of resolvedAccounts || []) {
      try {
        console.log(`📥 @${account.username}...`);
        const tweets = await fetchNewTweets(bearerToken, account);
        accountsProcessed += 1;

        // Always touch last_fetched so we can see poll health even on empty pulls
        const update = { last_fetched: new Date().toISOString() };
        if (tweets.length > 0) {
          // API returns newest first — keep highest id as since_id cursor
          update.last_tweet_id = tweets[0].twitter_id;
          console.log(`  ✅ ${tweets.length} new tweets`);
          allTweets = allTweets.concat(tweets);
        } else {
          console.log(`  — No new tweets`);
        }

        await supabase
          .from('twitter_accounts')
          .update(update)
          .eq('username', account.username);
      } catch (err) {
        accountsFailed += 1;
        console.error(`❌ Error for @${account.username}:`, err.message);
      }
    }

    if (allTweets.length > 0) {
      const { error: insertError } = await supabase
        .from('tweets')
        .upsert(allTweets, { onConflict: 'twitter_id', ignoreDuplicates: false });

      if (insertError) {
        console.error('❌ Error inserting tweets:', insertError.message);
      } else {
        totalTweets = allTweets.length;
        console.log(`✅ Stored ${totalTweets} new tweets`);
      }
    }

    const { error: deleteError } = await supabase
      .from('tweets')
      .delete()
      .lt('posted_at', cutoffDate.toISOString());

    if (deleteError) {
      console.error('❌ Error deleting old tweets:', deleteError.message);
    }

    const duration = (Date.now() - startTime) / 1000;
    console.log(
      `\n✅ X fetch complete: ${totalTweets} new tweets, ${accountsProcessed} accounts (${accountsFailed} failed) in ${duration}s`
    );

    return {
      success: true,
      tweetsAdded: totalTweets,
      accountsProcessed,
      accountsFailed
    };
  } catch (error) {
    console.error('💥 Fatal error in X fetch:', error.message);
    return {
      success: false,
      error: error.message,
      tweetsAdded: totalTweets,
      accountsProcessed,
      accountsFailed
    };
  }
}

export { fetchTwitterFeeds };
