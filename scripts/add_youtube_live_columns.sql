-- Cache YouTube live status on youtube_channels (for /api/youtube/live)
-- Run once in Supabase SQL editor.

ALTER TABLE youtube_channels
  ADD COLUMN IF NOT EXISTS is_live boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS live_video_id text,
  ADD COLUMN IF NOT EXISTS live_title text,
  ADD COLUMN IF NOT EXISTS live_thumbnail_url text,
  ADD COLUMN IF NOT EXISTS live_checked_at timestamptz;

CREATE INDEX IF NOT EXISTS youtube_channels_is_live_idx
  ON youtube_channels (is_live)
  WHERE is_live = true;
