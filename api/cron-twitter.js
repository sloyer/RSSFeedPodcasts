// api/cron-twitter.js — adaptive X ingest
// Cron fires every 5 minutes, but we only call X when:
//   - a race_events live window is active (coverage → gate+4h), OR
//   - top of the hour (quiet days / off-season baseline)
// Never poll X every minute.

import { supabase } from '../lib/supabaseClient.js';
import { fetchTwitterFeeds } from '../lib/fetchTwitter.js';

function isEventLive(coverageStartUTC, gateDropUTC, now = new Date()) {
  if (!coverageStartUTC || !gateDropUTC) return false;
  const coverageStart = new Date(coverageStartUTC);
  const gateDrop = new Date(gateDropUTC);
  const windowEnd = new Date(gateDrop.getTime() + 4 * 60 * 60 * 1000);
  return now >= coverageStart && now <= windowEnd;
}

async function getLiveRaceContext() {
  const { data, error } = await supabase
    .from('race_events')
    .select('id, series, venue, city, coverage_start_utc, gate_drop_utc');

  if (error) throw error;

  const now = new Date();
  const live = (data || []).filter((e) =>
    isEventLive(e.coverage_start_utc, e.gate_drop_utc, now)
  );

  return {
    isAnyLive: live.length > 0,
    liveEvents: live.map((e) => ({
      id: e.id,
      series: e.series,
      venue: e.venue,
      city: e.city
    }))
  };
}

/** Off race days: only pull near :00 so cadence ≈ hourly */
function isHourlySlot(now = new Date()) {
  return now.getUTCMinutes() < 5;
}

export default async function handler(req, res) {
  const authHeader = req.headers.authorization;
  const expectedAuth = `Bearer ${process.env.CRON_SECRET}`;

  if (process.env.CRON_SECRET && authHeader !== expectedAuth) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const startTime = Date.now();
    const force =
      req.query?.force === '1' ||
      req.query?.force === 'true';

    const race = await getLiveRaceContext();
    const hourly = isHourlySlot();
    const shouldFetch = force || race.isAnyLive || hourly;

    if (!shouldFetch) {
      console.log('🐦 Twitter cron skip (no live race, not hourly slot)');
      return res.status(200).json({
        message: 'Skipped — no live race window; next baseline pull at :00 UTC',
        skipped: true,
        reason: 'idle',
        isAnyRaceLive: false,
        timestamp: new Date().toISOString()
      });
    }

    const mode = force ? 'force' : race.isAnyLive ? 'race_live' : 'hourly';
    console.log(
      `🐦 Twitter cron fetch mode=${mode} live=${race.isAnyLive} events=${race.liveEvents.length}`
    );

    const twitterResults = await fetchTwitterFeeds(2);
    const duration = (Date.now() - startTime) / 1000;

    res.status(200).json({
      message: `Twitter cron completed in ${duration}s (${mode})`,
      skipped: false,
      mode,
      isAnyRaceLive: race.isAnyLive,
      liveEvents: race.liveEvents,
      result: twitterResults.success
        ? `success: ${twitterResults.tweetsAdded} tweets from ${twitterResults.accountsProcessed} accounts (${twitterResults.accountsFailed || 0} failed)`
        : `error: ${twitterResults.error}`,
      tweetsAdded: twitterResults.tweetsAdded,
      accountsProcessed: twitterResults.accountsProcessed,
      accountsFailed: twitterResults.accountsFailed,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('💥 Twitter cron error:', error);
    res.status(500).json({
      error: 'Failed to fetch Twitter feeds',
      message: error.message
    });
  }
}
