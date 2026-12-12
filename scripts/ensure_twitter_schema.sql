-- Consolidate Twitter / X schema used by lib/fetchTwitter.js + api/tweet-replies.js
-- Safe to re-run (IF NOT EXISTS).

-- Base tables (no-op if already created via add_twitter_tables.sql)
CREATE TABLE IF NOT EXISTS twitter_accounts (
  id SERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  is_active BOOLEAN DEFAULT true,
  last_fetched TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tweets (
  id SERIAL PRIMARY KEY,
  twitter_id TEXT UNIQUE NOT NULL,
  account_username TEXT NOT NULL REFERENCES twitter_accounts(username) ON DELETE CASCADE,
  text TEXT,
  author_name TEXT,
  author_avatar TEXT,
  posted_at TIMESTAMPTZ,
  tweet_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tweets_account ON tweets(account_username);
CREATE INDEX IF NOT EXISTS idx_tweets_posted_at ON tweets(posted_at DESC);

-- Account columns for X API v2 since_id polling
ALTER TABLE twitter_accounts
  ADD COLUMN IF NOT EXISTS twitter_user_id TEXT,
  ADD COLUMN IF NOT EXISTS last_tweet_id TEXT;

-- Tweet enrichment columns
ALTER TABLE tweets
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS like_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS retweet_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reply_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS quote_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS quoted_tweet JSONB;

-- On-demand replies cache (empty arrays are stored to avoid repeat search cost)
CREATE TABLE IF NOT EXISTS tweet_replies (
  tweet_id TEXT PRIMARY KEY,
  replies JSONB NOT NULL DEFAULT '[]'::jsonb,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tweet_replies_fetched_at ON tweet_replies(fetched_at DESC);
