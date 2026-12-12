// Shared handler for all schedule series endpoints
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

export async function seriesHandler(series, req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const today = new Date().toISOString().split('T')[0];

    // Return only upcoming events — disappear the day after they end.
    // start_datetime_utc is the source of truth for client-side timezone display.
    // start_time_akst kept for older app builds.
    const { data: events, error } = await supabase
      .from('schedules')
      .select('id, series, round, name, location, start_date, end_date, start_time_akst, start_datetime_utc')
      .eq('series', series)
      .or(`end_date.gte.${today},and(end_date.is.null,start_date.gte.${today})`)
      .order('start_date', { ascending: true });

    if (error) throw error;

    const data = (events || []).map((e) => ({
      id: e.id,
      series: e.series,
      round: e.round,
      name: e.name,
      location: e.location,
      start_date: e.start_date,
      end_date: e.end_date,
      start_datetime_utc: e.start_datetime_utc || null,
      // Deprecated display string — prefer start_datetime_utc + device TZ
      start_time_akst: e.start_time_akst || null
    }));

    return res.status(200).json({
      success: true,
      series,
      data,
      count: data.length,
      asOf: today
    });

  } catch (error) {
    console.error(`[SCHEDULES/${series.toUpperCase()}] Error:`, error);
    return res.status(500).json({ success: false, error: error.message || 'Server error' });
  }
}
