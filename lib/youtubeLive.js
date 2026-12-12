// lib/youtubeLive.js — detect currently-live YouTube channels (Data API search.list)
// Quota: search.list costs 100 units per channel. Cache aggressively.

import { supabase } from './supabaseClient.js';

const YT_API_KEY = process.env.YOUTUBE_API_KEY;
const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

/** Cache TTL before we re-hit YouTube for a channel */
export const LIVE_CACHE_TTL_MS = 5 * 60 * 1000;

/** Hard cap per HTTP request to protect daily quota */
export const MAX_CHANNELS_PER_REQUEST = 5;

/**
 * Default watchlist (high-signal race / moto channels).
 * Override with env YOUTUBE_LIVE_WATCHLIST=UCxxx,UCyyy
 */
export const DEFAULT_WATCHLIST = [
  'UCnRtdFyCau444ZFg9jlLgLA', // FUEL TV Moto
  'UCvOh-WOBvelVw2akcAdjyMQ', // Swap Moto Live
  'UCcAjWBbd4aO4AhoovRKNbag', // SuperMotocross
  'UCkaNo2FUEWips2z4BkOHl6Q', // Monster Energy Supercross
  'UCKtQ4DDoVusEa1i_Q8OEyew', // Pro Motocross
  'UCCmGhVaQX10ok72CmJMa_oQ' // Vital MX
];

export function getWatchlist() {
  const raw = process.env.YOUTUBE_LIVE_WATCHLIST;
  if (raw && raw.trim()) {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^UC[\w-]{20,}$/.test(s));
  }
  return DEFAULT_WATCHLIST;
}

function watchUrl(videoId) {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

function embedUrl(videoId) {
  return `https://www.youtube.com/embed/${videoId}`;
}

async function callYouTubeSearchLive(channelId) {
  if (!YT_API_KEY) {
    throw new Error('YOUTUBE_API_KEY not configured');
  }

  const url = new URL(`${YT_API_BASE}/search`);
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('channelId', channelId);
  url.searchParams.set('type', 'video');
  url.searchParams.set('eventType', 'live');
  url.searchParams.set('maxResults', '1');
  url.searchParams.set('key', YT_API_KEY);

  const res = await fetch(url.toString());
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = body?.error?.message || res.statusText;
    throw new Error(`YouTube API error: ${msg}`);
  }

  const item = body.items?.[0];
  if (!item?.id?.videoId) {
    return {
      channel_id: channelId,
      is_live: false,
      live_video_id: null,
      live_title: null,
      live_thumbnail_url: null,
      watch_url: null,
      embed_url: null
    };
  }

  const videoId = item.id.videoId;
  const thumb =
    item.snippet?.thumbnails?.high?.url ||
    item.snippet?.thumbnails?.medium?.url ||
    item.snippet?.thumbnails?.default?.url ||
    null;

  return {
    channel_id: channelId,
    is_live: true,
    live_video_id: videoId,
    live_title: item.snippet?.title || null,
    live_thumbnail_url: thumb,
    watch_url: watchUrl(videoId),
    embed_url: embedUrl(videoId),
    channel_title: item.snippet?.channelTitle || null
  };
}

function rowToLive(row) {
  const videoId = row.live_video_id || null;
  return {
    id: row.id != null ? String(row.id) : undefined,
    channel_id: row.channel_id,
    channel_name: row.display_name || row.channel_title || null,
    is_live: Boolean(row.is_live),
    live_video_id: videoId,
    live_title: row.live_title || null,
    live_thumbnail_url: row.live_thumbnail_url || null,
    watch_url: videoId ? watchUrl(videoId) : null,
    embed_url: videoId ? embedUrl(videoId) : null,
    checked_at: row.live_checked_at || null,
    from_cache: true
  };
}

function isFresh(checkedAt, ttlMs = LIVE_CACHE_TTL_MS) {
  if (!checkedAt) return false;
  const t = new Date(checkedAt).getTime();
  if (Number.isNaN(t)) return false;
  return Date.now() - t < ttlMs;
}

/** Load channel rows (with optional live columns) for given YouTube channel IDs */
export async function loadChannelsByYtIds(channelIds) {
  if (!channelIds.length) return [];
  const { data, error } = await supabase
    .from('youtube_channels')
    .select(
      'id, channel_id, channel_title, display_name, is_live, live_video_id, live_title, live_thumbnail_url, live_checked_at'
    )
    .in('channel_id', channelIds)
    .eq('is_active', true);

  if (error) {
    // Columns may not exist yet — fall back to basic select
    if (/is_live|live_video|live_checked|column/i.test(error.message || '')) {
      const { data: basic, error: e2 } = await supabase
        .from('youtube_channels')
        .select('id, channel_id, channel_title, display_name')
        .in('channel_id', channelIds)
        .eq('is_active', true);
      if (e2) throw e2;
      return basic || [];
    }
    throw error;
  }
  return data || [];
}

async function persistLiveStatus(channelId, live) {
  const payload = {
    is_live: live.is_live,
    live_video_id: live.live_video_id,
    live_title: live.live_title,
    live_thumbnail_url: live.live_thumbnail_url,
    live_checked_at: new Date().toISOString()
  };

  const { error } = await supabase
    .from('youtube_channels')
    .update(payload)
    .eq('channel_id', channelId);

  if (error && !/is_live|live_video|live_checked|column/i.test(error.message || '')) {
    console.warn('[youtubeLive] persist failed:', error.message);
  }
}

/**
 * Check one or more channels. Uses DB cache unless force=true or stale.
 * @returns {{ results: object[], quota_used: number, errors: object[] }}
 */
export async function checkChannelsLive(channelIds, { force = false } = {}) {
  const unique = [...new Set(channelIds.filter(Boolean))];
  const capped = unique.slice(0, MAX_CHANNELS_PER_REQUEST);
  const results = [];
  const errors = [];
  let quotaUsed = 0;

  const rows = await loadChannelsByYtIds(capped);
  const byId = new Map(rows.map((r) => [r.channel_id, r]));

  for (const channelId of capped) {
    const row = byId.get(channelId);

    if (!force && row && isFresh(row.live_checked_at) && row.is_live != null) {
      results.push(rowToLive(row));
      continue;
    }

    try {
      const live = await callYouTubeSearchLive(channelId);
      quotaUsed += 100;
      await persistLiveStatus(channelId, live);

      results.push({
        id: row?.id != null ? String(row.id) : undefined,
        channel_id: channelId,
        channel_name:
          row?.display_name || row?.channel_title || live.channel_title || null,
        is_live: live.is_live,
        live_video_id: live.live_video_id,
        live_title: live.live_title,
        live_thumbnail_url: live.live_thumbnail_url,
        watch_url: live.watch_url,
        embed_url: live.embed_url,
        checked_at: new Date().toISOString(),
        from_cache: false
      });
    } catch (err) {
      errors.push({ channel_id: channelId, error: err.message });
      if (row && row.is_live != null) {
        results.push({ ...rowToLive(row), stale: true });
      } else {
        results.push({
          channel_id: channelId,
          channel_name: row?.display_name || row?.channel_title || null,
          is_live: false,
          error: err.message,
          from_cache: false
        });
      }
    }
  }

  return { results, quota_used: quotaUsed, errors, truncated: unique.length > capped.length };
}

/** Cached snapshot of watchlist (and any other currently-live rows in DB) */
export async function getLiveSnapshot({ includeOfflineWatchlist = true } = {}) {
  const watchlist = getWatchlist();

  const selectCols =
    'id, channel_id, channel_title, display_name, is_live, live_video_id, live_title, live_thumbnail_url, live_checked_at';

  const [liveRes, watchRes] = await Promise.all([
    supabase
      .from('youtube_channels')
      .select(selectCols)
      .eq('is_active', true)
      .eq('is_live', true),
    watchlist.length
      ? supabase
          .from('youtube_channels')
          .select(selectCols)
          .eq('is_active', true)
          .in('channel_id', watchlist)
      : Promise.resolve({ data: [], error: null })
  ]);

  const err = liveRes.error || watchRes.error;
  if (err) {
    if (/is_live|live_video|live_checked|column/i.test(err.message || '')) {
      return { live: [], watchlist_status: [], columns_ready: false };
    }
    throw err;
  }

  const liveRows = liveRes.data || [];
  const watchRows = watchRes.data || [];
  const byId = new Map(watchRows.map((r) => [r.channel_id, r]));
  // Merge any live channels not already in watch rows
  for (const r of liveRows) byId.set(r.channel_id, r);

  const live = liveRows.map(rowToLive);
  const watchlist_status = includeOfflineWatchlist
    ? watchlist.map((id) => {
        const row = byId.get(id);
        return row
          ? rowToLive(row)
          : {
              channel_id: id,
              channel_name: null,
              is_live: false,
              checked_at: null,
              from_cache: true
            };
      })
    : [];

  return { live, watchlist_status, columns_ready: true };
}

/** Refresh entire watchlist (for cron). Ignores per-request cap. */
export async function refreshWatchlist({ force = true } = {}) {
  const watchlist = getWatchlist();
  const results = [];
  const errors = [];
  let quotaUsed = 0;

  const rows = await loadChannelsByYtIds(watchlist);
  const byId = new Map(rows.map((r) => [r.channel_id, r]));

  for (const channelId of watchlist) {
    const row = byId.get(channelId);
    if (!force && row && isFresh(row.live_checked_at)) {
      results.push(rowToLive(row));
      continue;
    }

    try {
      const live = await callYouTubeSearchLive(channelId);
      quotaUsed += 100;
      await persistLiveStatus(channelId, live);
      results.push({
        id: row?.id != null ? String(row.id) : undefined,
        channel_id: channelId,
        channel_name:
          row?.display_name || row?.channel_title || live.channel_title || null,
        is_live: live.is_live,
        live_video_id: live.live_video_id,
        live_title: live.live_title,
        live_thumbnail_url: live.live_thumbnail_url,
        watch_url: live.watch_url,
        embed_url: live.embed_url,
        checked_at: new Date().toISOString(),
        from_cache: false
      });
    } catch (err) {
      errors.push({ channel_id: channelId, error: err.message });
    }
  }

  return {
    results,
    live: results.filter((r) => r.is_live),
    quota_used: quotaUsed,
    errors,
    watchlist
  };
}
