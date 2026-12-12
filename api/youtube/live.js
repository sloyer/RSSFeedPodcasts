// GET /api/youtube/live
//
// Detect currently-live YouTube channels (YouTube Data API search.list).
//
// Usage:
//   GET /api/youtube/live
//     → cached snapshot: channels currently live + default watchlist status
//
//   GET /api/youtube/live?channel_id=UCnRtdFyCau444ZFg9jlLgLA
//   GET /api/youtube/live?channel_ids=UC…,UC…   (max 5)
//     → check those channels (uses 5‑min cache unless force=1)
//
//   GET /api/youtube/live?refresh=watchlist
//     → refresh default watchlist now (costs ~600 quota units)
//
// Optional: ?force=1 to bypass cache on channel_id(s) checks.

import {
  checkChannelsLive,
  getLiveSnapshot,
  getWatchlist,
  refreshWatchlist,
  LIVE_CACHE_TTL_MS,
  MAX_CHANNELS_PER_REQUEST
} from '../../lib/youtubeLive.js';

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function parseChannelIds(query) {
  const single = query.channel_id ? String(query.channel_id).trim() : '';
  const multi = query.channel_ids
    ? String(query.channel_ids)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const ids = [...(single ? [single] : []), ...multi];
  return [...new Set(ids)];
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const force =
      req.query.force === '1' ||
      req.query.force === 'true' ||
      req.query.refresh === '1' ||
      req.query.refresh === 'true';

    // Refresh default watchlist (cron-friendly; also usable manually)
    if (String(req.query.refresh || '') === 'watchlist') {
      const out = await refreshWatchlist({ force: true });
      return res.status(200).json({
        success: true,
        mode: 'refresh_watchlist',
        live: out.live,
        watchlist: out.results,
        quota_used: out.quota_used,
        errors: out.errors,
        cache_ttl_ms: LIVE_CACHE_TTL_MS,
        timestamp: new Date().toISOString()
      });
    }

    const channelIds = parseChannelIds(req.query);

    // On-demand channel check(s)
    if (channelIds.length) {
      const out = await checkChannelsLive(channelIds, { force });
      return res.status(200).json({
        success: true,
        mode: 'channels',
        live: out.results.filter((r) => r.is_live),
        channels: out.results,
        quota_used: out.quota_used,
        errors: out.errors,
        truncated: out.truncated,
        max_per_request: MAX_CHANNELS_PER_REQUEST,
        cache_ttl_ms: LIVE_CACHE_TTL_MS,
        timestamp: new Date().toISOString()
      });
    }

    // Default: cached snapshot (cheap — no YouTube call unless DB empty/stale watchlist)
    const snap = await getLiveSnapshot({ includeOfflineWatchlist: true });

    // If live columns aren't migrated yet, do a one-shot watchlist refresh so the
    // endpoint still works (costs quota once per cold path).
    if (snap.columns_ready === false) {
      const out = await refreshWatchlist({ force: true });
      return res.status(200).json({
        success: true,
        mode: 'watchlist_live',
        columns_ready: false,
        hint: 'Run scripts/add_youtube_live_columns.sql in Supabase to enable caching',
        live: out.live,
        watchlist: out.results,
        watchlist_ids: getWatchlist(),
        quota_used: out.quota_used,
        errors: out.errors,
        cache_ttl_ms: LIVE_CACHE_TTL_MS,
        timestamp: new Date().toISOString()
      });
    }

    return res.status(200).json({
      success: true,
      mode: 'snapshot',
      live: snap.live,
      watchlist: snap.watchlist_status,
      watchlist_ids: getWatchlist(),
      quota_used: 0,
      cache_ttl_ms: LIVE_CACHE_TTL_MS,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[youtube/live]', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Server error'
    });
  }
}
