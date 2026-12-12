// Cron: refresh YouTube live watchlist (quota-safe cadence)
// Auth: Authorization: Bearer CRON_SECRET
//
// Default watchlist is 6 channels × 100 units = 600 units per run.
// Scheduled every 2 hours → ~7,200 units/day (under typical 10k quota).

import { refreshWatchlist, getWatchlist } from '../lib/youtubeLive.js';

export default async function handler(req, res) {
  const authHeader = req.headers.authorization || '';
  const expectedAuth = `Bearer ${process.env.CRON_SECRET}`;
  if (process.env.CRON_SECRET && authHeader !== expectedAuth) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  try {
    const out = await refreshWatchlist({ force: true });
    console.log(
      `[cron-youtube-live] watchlist=${out.watchlist.length} live=${out.live.length} quota=${out.quota_used} errors=${out.errors.length}`
    );

    return res.status(200).json({
      success: true,
      live_count: out.live.length,
      live: out.live,
      results: out.results,
      quota_used: out.quota_used,
      errors: out.errors,
      watchlist_ids: getWatchlist(),
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[cron-youtube-live]', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}
