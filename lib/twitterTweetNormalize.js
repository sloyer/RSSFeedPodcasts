// Shared tweet shaping for timeline fetch + filtered stream → tweets table rows

export function buildLookupMaps(includes = {}) {
  const mediaMap = {};
  for (const media of includes.media || []) {
    mediaMap[media.media_key] = media.url || media.preview_image_url || null;
  }

  const authorMap = {};
  for (const user of includes.users || []) {
    authorMap[user.id] = {
      name: user.name,
      username: user.username,
      avatar: user.profile_image_url?.replace('_normal.', '_400x400.')
    };
  }

  const quotedTweetsMap = {};
  for (const qt of includes.tweets || []) {
    quotedTweetsMap[qt.id] = qt;
  }

  return { mediaMap, authorMap, quotedTweetsMap };
}

/**
 * Normalize one X API v2 tweet (+ includes) into a tweets-table row.
 * @returns {object|null} null if skipped (e.g. retweet)
 */
export function normalizeTweet(tweet, includes, { accountUsername, accountDisplayName, accountAvatar } = {}) {
  if (!tweet?.id) return null;
  if (tweet.text?.startsWith('RT @')) return null;

  const { mediaMap, authorMap, quotedTweetsMap } = buildLookupMaps(includes);
  const author = authorMap[tweet.author_id] || {};
  const username =
    accountUsername || author.username || 'unknown';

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

  let tweetText = tweet.text || '';
  if (quotedTweet) {
    tweetText = tweetText.replace(/\s*https:\/\/t\.co\/\S+$/, '').trim();
  }

  return {
    twitter_id: tweet.id,
    account_username: username,
    text: tweetText,
    author_name: author.name || accountDisplayName || username,
    author_avatar: author.avatar || accountAvatar || null,
    posted_at: tweet.created_at,
    tweet_url: `https://x.com/${username}/status/${tweet.id}`,
    image_url: imageUrl,
    like_count: tweet.public_metrics?.like_count || 0,
    retweet_count: tweet.public_metrics?.retweet_count || 0,
    reply_count: tweet.public_metrics?.reply_count || 0,
    quote_count: tweet.public_metrics?.quote_count || 0,
    quoted_tweet: quotedTweet
  };
}
