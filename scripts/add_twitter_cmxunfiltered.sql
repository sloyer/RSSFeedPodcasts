-- Add CMX Unfiltered to tracked Twitter accounts
-- https://x.com/CMXUnfiltered
-- Note: @JasonWeigandt and @kellenbrauer are already tracked.

INSERT INTO twitter_accounts (username, display_name, is_active) VALUES
  ('CMXUnfiltered', 'CMX Unfiltered', true)
ON CONFLICT (username) DO UPDATE
SET is_active = true,
    display_name = COALESCE(EXCLUDED.display_name, twitter_accounts.display_name);
