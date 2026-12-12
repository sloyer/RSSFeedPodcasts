// lib/arenacrossScraper.js
// Partzilla Arenacross results via ResultsMX / Tristar Trackside Results.
// Site is protected by Anubis (PoW). We prefer Playwright when available;
// otherwise return schedule-backed metadata + source_url for in-app WebView.
//
// URL shapes discovered from resultsmx.com/tristarmx:
//   events list:  /tristarmx/default.aspx
//   event:        /tristarmx/results.aspx?e={eventId}
//   class overall:/tristarmx/results.aspx?e={eventId}&c={classId}
//   session:      /tristarmx/results.aspx?e={eventId}&c={classId}&t={type}&n={num}
//   points:       /tristarmx/points.aspx
//   live:         /tristarmx/live.aspx

import * as cheerio from 'cheerio';
import { getCached, setCache } from './raceResultsScraper.js';

export const AX_BASE = 'https://resultsmx.com/tristarmx';
export const AX_PARTZILLA_RESULTS = 'https://www.partzillaarenacross.com/results';

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function cleanText(s) {
  return String(s || '')
    .replace(/[\u200b-\u200d\ufeff\u2060\u2062\u2063]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseUsDate(mmddyyyy) {
  const m = String(mmddyyyy || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  const iso = `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return iso;
}

function classifySession(name) {
  const n = name.toLowerCase();
  if (/^overall\b/.test(n)) return 'main';
  if (/\blcq\b/.test(n)) return 'lcq';
  if (/\bheat\b/.test(n)) return 'heat';
  if (/\bsemi\b/.test(n)) return 'semi';
  if (/\bqual/.test(n)) return 'qualifying';
  if (/\bmain\b/.test(n)) return 'main';
  return 'other';
}

function classFromLabel(label) {
  const l = label.toLowerCase();
  if (/\b250\b/.test(l)) return '250';
  if (/arenacross(?!\s*250)/i.test(l) || /\bpro\b/.test(l)) return '450';
  return null;
}

// ---------------------------------------------------------------------------
// HTML fetch — try plain fetch first; fall back to Playwright for Anubis.
// On Vercel use @sparticuz/chromium + playwright-core (no full Playwright browser).
// ---------------------------------------------------------------------------

function isServerlessRuntime() {
  // Prefer Lambda/Vercel-region signals — plain VERCEL=1 can appear in vercel env pull locally
  return Boolean(
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.AWS_EXECUTION_ENV ||
      process.env.VERCEL_REGION
  );
}

async function launchBrowser() {
  const { chromium: playwright } = await import('playwright-core');

  if (isServerlessRuntime()) {
    const chromium = (await import('@sparticuz/chromium')).default;
    chromium.setGraphicsMode = false;
    return playwright.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: true
    });
  }

  // Local / non-Lambda: playwright-core needs a Chrome/Chromium on PATH or channel=
  const channel = process.env.AX_CHROME_CHANNEL || 'chrome';
  try {
    return await playwright.launch({ headless: true, channel });
  } catch {
    return playwright.launch({ headless: true });
  }
}

async function fetchWithPlaywright(url) {
  let browser;
  try {
    browser = await launchBrowser();
  } catch (err) {
    console.error('[arenacross] browser launch failed:', err.message);
    return null;
  }

  try {
    const page = await browser.newPage({ userAgent: USER_AGENT });
    page.setDefaultTimeout(45000);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    for (let i = 0; i < 20; i++) {
      const title = await page.title();
      if (!/bot|anubis|making sure|oh noes/i.test(title)) break;
      await page.waitForTimeout(1500);
    }
    await page.waitForTimeout(1000);
    const title = await page.title();
    if (/bot|anubis|making sure|oh noes/i.test(title)) {
      return null;
    }
    return await page.content();
  } catch (err) {
    console.error('[arenacross] playwright navigation failed:', err.message);
    return null;
  } finally {
    await browser?.close().catch(() => {});
  }
}

export async function fetchAxHtml(url, { timeoutMs = 20000 } = {}) {
  const cacheKey = `ax:html:${url}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  // Plain fetch (works if Anubis cookie already present / not challenged)
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9'
      },
      signal: controller.signal
    });
    clearTimeout(t);
    const html = await res.text();
    if (res.ok && !/Making sure you.?re not a bot|anubis_challenge|Oh noes!/i.test(html)) {
      setCache(cacheKey, html, 60 * 1000);
      return html;
    }
  } catch {
    // fall through to Playwright
  }

  const pwHtml = await fetchWithPlaywright(url);
  if (pwHtml) {
    setCache(cacheKey, pwHtml, 60 * 1000);
    return pwHtml;
  }

  throw new Error('Arenacross ResultsMX unavailable (bot protection). Open source_url in WebView.');
}

// ---------------------------------------------------------------------------
// Parsers
// ---------------------------------------------------------------------------

export function parseEventsList(html) {
  const $ = cheerio.load(html);
  const events = [];
  const seen = new Set();

  $('a[href*="results.aspx?e="]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const idMatch = href.match(/[?&]e=(\d+)/);
    if (!idMatch) return;
    const eventId = idMatch[1];
    if (seen.has(eventId)) return;

    const raw = cleanText($(el).text());
    // Prefer PRO Partzilla events for the championship feed
    if (!/partzilla|arenacross/i.test(raw)) return;
    if (/vip training|red line oil/i.test(raw)) return;

    // Text: "... MADISON, WI ... 12/05/2026"
    const dateMatch = raw.match(/(\d{1,2}\/\d{1,2}\/\d{4})(?:\s*-\s*(\d{1,2}\/\d{1,2}\/\d{4}))?/);
    const date = dateMatch ? parseUsDate(dateMatch[1]) : null;
    let name = raw;
    if (dateMatch) name = cleanText(raw.slice(0, dateMatch.index));
    // Drop trailing venue echo after last " - "
    name = name.replace(/\s+\d{1,2}\/\d{1,2}\/\d{4}.*$/, '').trim();

    seen.add(eventId);
    events.push({
      event_id: eventId,
      name,
      date,
      is_pro: /\bpro\b/i.test(raw),
      is_ama: /\bama\b/i.test(raw),
      source_url: `${AX_BASE}/results.aspx?e=${eventId}`
    });
  });

  return events;
}

export function parseSessions(html, eventId) {
  const $ = cheerio.load(html);
  const sessions = [];
  const classes = [];

  // Class picker links: results.aspx?e=102  (relative) with class labels in dropdown
  $('a[href*="results.aspx"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const text = cleanText($(el).text());
    const cMatch = href.match(/[?&]c=(\d+)/);
    const eMatch = href.match(/[?&]e=(\d+)/);
    if (!cMatch || !eMatch || eMatch[1] !== String(eventId)) return;
    if (/^\d+\.\s/.test(text) || /arenacross|all-stars|supermini|250/i.test(text)) {
      if (!classes.find((c) => c.class_id === cMatch[1])) {
        classes.push({
          class_id: cMatch[1],
          name: text.replace(/^\d+\.\s*/, ''),
          class: classFromLabel(text)
        });
      }
    }
  });

  // Session links for current class context
  $('a[href*="results.aspx"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const text = cleanText($(el).text());
    const eMatch = href.match(/[?&]e=(\d+)/);
    const cMatch = href.match(/[?&]c=(\d+)/);
    if (!eMatch || eMatch[1] !== String(eventId) || !cMatch) return;

    const tMatch = href.match(/[?&]t=(\d+)/);
    const nMatch = href.match(/[?&]n=(\d+)/);
    const isOverall = !tMatch && /overall/i.test(text);
    if (!tMatch && !isOverall && !/heat|lcq|main|semi|qual/i.test(text)) return;

    const type = classifySession(text || 'Overall');
    const id = tMatch
      ? `${eventId}:${cMatch[1]}:t${tMatch[1]}:n${nMatch?.[1] || 1}`
      : `${eventId}:${cMatch[1]}:overall`;

    if (sessions.find((s) => s.id === id)) return;
    sessions.push({
      id,
      name: text || 'Overall',
      type,
      class: classFromLabel(
        classes.find((c) => c.class_id === cMatch[1])?.name || ''
      ),
      url_type: 'race_result',
      class_id: cMatch[1],
      source_url: href.startsWith('http') ? href : `${AX_BASE}/${href.replace(/^\//, '')}`
    });
  });

  // Ensure Overall exists for each discovered class
  for (const c of classes) {
    const id = `${eventId}:${c.class_id}:overall`;
    if (!sessions.find((s) => s.id === id)) {
      sessions.push({
        id,
        name: `${c.name} Overall`,
        type: 'main',
        class: c.class,
        url_type: 'race_result',
        class_id: c.class_id,
        source_url: `${AX_BASE}/results.aspx?e=${eventId}&c=${c.class_id}`
      });
    }
  }

  return { sessions, classes };
}

export function parseRaceResults(html) {
  const $ = cheerio.load(html);
  const results = [];

  $('table').each((_, table) => {
    const rows = $(table).find('tr');
    rows.each((i, tr) => {
      const cells = $(tr)
        .children()
        .map((__, td) => cleanText($(td).text()))
        .get()
        .filter(Boolean);
      if (cells.length < 2) return;
      // "1st #110" | "KYLE PETERS GREENSBORO, NC" | "H1: 1st M: 1st"
      const posCell = cells[0];
      const posMatch = posCell.match(/^(\d+)(?:st|nd|rd|th)?\s*#?\s*([A-Za-z0-9]+)?/i);
      if (!posMatch && !/^\d+/.test(posCell)) return;
      if (/overall positions|position/i.test(posCell)) return;

      let position = null;
      let number = null;
      if (posMatch) {
        position = parseInt(posMatch[1], 10);
        number = posMatch[2] || null;
      }

      // Sometimes "#110" is separate
      if (!number && cells[0].includes('#')) {
        const n = cells[0].match(/#\s*([A-Za-z0-9]+)/);
        number = n ? n[1] : null;
      }

      const riderCell = cells[1] || '';
      // "KYLE PETERS GREENSBORO, NC" — hometown often City, ST at end
      let rider = riderCell;
      let hometown = null;
      const homeMatch = riderCell.match(/^(.+?)\s+([A-Z][A-Za-z .'-]+,\s*[A-Z]{2})$/);
      if (homeMatch) {
        rider = homeMatch[1].trim();
        hometown = homeMatch[2].trim();
      }

      const interval = cells[2] || null;

      results.push({
        position,
        number,
        rider,
        manufacturer: null,
        interval,
        bestLapDisplay: null,
        totalTime: null,
        hometown,
        team: null,
        holeshot: false,
        status: null,
        startPosition: null,
        bestLap: null,
        bestLapNum: null,
        laps: []
      });
    });
  });

  return results;
}

export function parseStandings(html) {
  const $ = cheerio.load(html);
  const standings = [];
  $('table tr').each((_, tr) => {
    const cells = $(tr)
      .children()
      .map((__, td) => cleanText($(td).text()))
      .get()
      .filter(Boolean);
    if (cells.length < 3) return;
    if (/pos|rider|points|name/i.test(cells[0]) && /point/i.test(cells.join(' '))) return;

    const position = parseInt(cells[0], 10);
    if (!Number.isFinite(position)) return;

    standings.push({
      position,
      number: cells[1]?.startsWith('#') ? cells[1].replace('#', '') : cells[1] || null,
      rider: cells[2] || cells[1] || '',
      manufacturer: null,
      totalPoints: parseInt(cells[cells.length - 1], 10) || 0,
      pointAdjustments: 0,
      roundResults: []
    });
  });
  return standings;
}

// ---------------------------------------------------------------------------
// High-level API helpers (same shapes as LiveMX race-results)
// ---------------------------------------------------------------------------

export async function listAxEvents({ season } = {}) {
  const cacheKey = `ax:events:${season || 'all'}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const html = await fetchAxHtml(`${AX_BASE}/default.aspx`);
  let events = parseEventsList(html);

  // Prefer PRO night events for the main championship list
  const pro = events.filter((e) => e.is_pro);
  if (pro.length) events = pro;

  if (season) {
    events = events.filter((e) => (e.date || '').startsWith(String(season)) ||
      // 2026-27 season spans calendar years — include Oct 2026–May 2027 for "2027"
      (season === '2027' && e.date && (e.date >= '2026-10-01' && e.date <= '2027-05-31')) ||
      (season === '2026' && e.date && e.date.startsWith('2026')));
  }

  // Chronological round numbers (oldest first)
  const sorted = [...events].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  sorted.forEach((e, i) => {
    e.round = i + 1;
  });
  // Return newest-first for UI lists
  const payload = sorted.sort((a, b) => String(b.date).localeCompare(String(a.date)));

  setCache(cacheKey, payload, 60 * 60 * 1000);
  return payload;
}

export async function listAxSessions(eventId) {
  const cacheKey = `ax:sessions:${eventId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const html = await fetchAxHtml(`${AX_BASE}/results.aspx?e=${eventId}`);
  const $ = cheerio.load(html);
  const eventName = cleanText($('h3').first().text()) || null;
  const { sessions, classes } = parseSessions(html, eventId);

  // If class picker only on this page, fetch first pro class for session links
  if (sessions.length === 0 && classes.length) {
    const primary = classes.find((c) => /arenacross/i.test(c.name) && !/250|65|super/i.test(c.name)) || classes[0];
    const classHtml = await fetchAxHtml(`${AX_BASE}/results.aspx?e=${eventId}&c=${primary.class_id}`);
    const parsed = parseSessions(classHtml, eventId);
    const payload = {
      event_id: String(eventId),
      event_name: eventName || cleanText(cheerio.load(classHtml)('h3').first().text()),
      sessions: parsed.sessions,
      classes: parsed.classes.length ? parsed.classes : classes,
      source_url: `${AX_BASE}/results.aspx?e=${eventId}`,
      webview_url: AX_PARTZILLA_RESULTS
    };
    setCache(cacheKey, payload, 60 * 1000);
    return payload;
  }

  const payload = {
    event_id: String(eventId),
    event_name: eventName,
    sessions,
    classes,
    source_url: `${AX_BASE}/results.aspx?e=${eventId}`,
    webview_url: AX_PARTZILLA_RESULTS
  };
  setCache(cacheKey, payload, 60 * 1000);
  return payload;
}

export function parseAxRaceId(id) {
  // formats: "102:1280:overall" or "102:1280:t3:n1"
  const parts = String(id).split(':');
  const eventId = parts[0];
  const classId = parts[1];
  if (!eventId || !classId) return null;
  if (parts[2] === 'overall' || !parts[2]) {
    return { eventId, classId, url: `${AX_BASE}/results.aspx?e=${eventId}&c=${classId}` };
  }
  const t = (parts[2] || '').replace(/^t/, '');
  const n = (parts[3] || '1').replace(/^n/, '');
  return {
    eventId,
    classId,
    url: `${AX_BASE}/results.aspx?e=${eventId}&c=${classId}&t=${t}&n=${n}`
  };
}

export async function fetchAxRace(raceId) {
  const parsed = parseAxRaceId(raceId);
  if (!parsed) throw new Error('Invalid arenacross race id');

  const cacheKey = `ax:race:${raceId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const html = await fetchAxHtml(parsed.url);
  const $ = cheerio.load(html);
  const name = cleanText($('h3').first().text()) || 'Arenacross';
  const results = parseRaceResults(html);

  const payload = {
    race_id: String(raceId),
    name,
    event_name: name,
    series: 'arenacross',
    url_type: 'race_result',
    results,
    fastestLap: null,
    totalLaps: null,
    totalRiders: results.length,
    source_url: parsed.url,
    webview_url: AX_PARTZILLA_RESULTS,
    timestamp: new Date().toISOString()
  };
  setCache(cacheKey, payload, 30 * 1000);
  return payload;
}

export async function fetchAxStandings() {
  const cacheKey = 'ax:standings:pro';
  const cached = getCached(cacheKey);
  if (cached) return cached;

  // Points landing — user picks series; try PRO championship page patterns
  const html = await fetchAxHtml(`${AX_BASE}/points.aspx`);
  const $ = cheerio.load(html);
  let targetHref = null;
  $('a[href]').each((_, el) => {
    const text = cleanText($(el).text());
    if (/partzilla.*pro/i.test(text) && !/amateur|am\b/i.test(text)) {
      targetHref = $(el).attr('href');
    }
  });

  let standingsHtml = html;
  let title = 'Partzilla Arenacross Pro Standings';
  if (targetHref) {
    const url = targetHref.startsWith('http') ? targetHref : `${AX_BASE}/${targetHref.replace(/^\//, '')}`;
    standingsHtml = await fetchAxHtml(url);
    title = cleanText(cheerio.load(standingsHtml)('h3').first().text()) || title;
  }

  const standings = parseStandings(standingsHtml);
  const payload = {
    title,
    series_id: 'ax-pro',
    event_id: null,
    series: 'arenacross',
    rounds: [],
    standings,
    source_url: `${AX_BASE}/points.aspx`,
    webview_url: AX_PARTZILLA_RESULTS,
    timestamp: new Date().toISOString()
  };
  setCache(cacheKey, payload, 2 * 60 * 1000);
  return payload;
}
