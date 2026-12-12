-- Race Events for 2027 AMA Supercross / Pro Motocross / SMX
-- Powers the Live tab + race-day push notifications (api/race-schedule, cron-race-notifications)
--
-- Round numbering (continuous): SX 1–17, Pro MX 18–28, SMX 29–31
-- Times are heuristics until official TV/gate times publish:
--   coverage_start = 10 AM local
--   SX gate_drop   = evening main (4–7 PM local depending on zone)
--   Pro MX gate    = ~1 PM local (Washougal ~12 PM)
-- DST 2027 starts Sunday Mar 14.

DELETE FROM race_events;

-- ============================================================================
-- 2027 SUPERCROSS (Rounds 1–17)
-- ============================================================================
INSERT INTO race_events (round, series, venue, city, state, coverage_start_utc, gate_drop_utc, timezone, is_tbd) VALUES
-- Rd 1: Jan 9 Anaheim | 10AM PST=18:00Z | 4PM PST=00:00Z Jan 10
(1,  'supercross', 'Angel Stadium',                  'Anaheim',         'CA', '2027-01-09T18:00:00Z', '2027-01-10T00:00:00Z', 'America/Los_Angeles', false),
-- Rd 2: Jan 16 San Diego
(2,  'supercross', 'Snapdragon Stadium',              'San Diego',       'CA', '2027-01-16T18:00:00Z', '2027-01-17T00:00:00Z', 'America/Los_Angeles', false),
-- Rd 3: Jan 23 Anaheim 2
(3,  'supercross', 'Angel Stadium',                  'Anaheim',         'CA', '2027-01-23T18:00:00Z', '2027-01-24T00:00:00Z', 'America/Los_Angeles', false),
-- Rd 4: Jan 30 San Antonio | 10AM CST=16:00Z | 6PM CST=00:00Z Jan 31
(4,  'supercross', 'Alamodome',                      'San Antonio',     'TX', '2027-01-30T16:00:00Z', '2027-01-31T00:00:00Z', 'America/Chicago', false),
-- Rd 5: Feb 6 Tampa | 10AM EST=15:00Z | 7PM EST=00:00Z Feb 7
(5,  'supercross', 'Raymond James Stadium',          'Tampa',           'FL', '2027-02-06T15:00:00Z', '2027-02-07T00:00:00Z', 'America/New_York', false),
-- Rd 6: Feb 13 Glendale AZ (no DST) | 10AM MST=17:00Z | 5PM MST=00:00Z Feb 14
(6,  'supercross', 'State Farm Stadium',             'Glendale',        'AZ', '2027-02-13T17:00:00Z', '2027-02-14T00:00:00Z', 'America/Phoenix', false),
-- Rd 7: Feb 20 Detroit | 10AM EST=15:00Z | 7PM EST=00:00Z Feb 21
(7,  'supercross', 'Ford Field',                     'Detroit',         'MI', '2027-02-20T15:00:00Z', '2027-02-21T00:00:00Z', 'America/New_York', false),
-- Rd 8: Feb 27 Arlington | 10AM CST=16:00Z | 6PM CST=00:00Z Feb 28
(8,  'supercross', 'AT&T Stadium',                   'Arlington',       'TX', '2027-02-27T16:00:00Z', '2027-02-28T00:00:00Z', 'America/Chicago', false),
-- Rd 9: Mar 6 Daytona (still EST) | 10AM EST=15:00Z | 7PM EST=00:00Z Mar 7
(9,  'supercross', 'Daytona International Speedway', 'Daytona Beach',   'FL', '2027-03-06T15:00:00Z', '2027-03-07T00:00:00Z', 'America/New_York', false),
-- Rd 10: Mar 13 Indianapolis (still EST; DST Mar 14) | 10AM EST=15:00Z | 7PM EST=00:00Z Mar 14
(10, 'supercross', 'Lucas Oil Stadium',              'Indianapolis',    'IN', '2027-03-13T15:00:00Z', '2027-03-14T00:00:00Z', 'America/New_York', false),
-- Rd 11: Mar 20 Seattle (PDT) | 10AM PDT=17:00Z | 4PM PDT=23:00Z
(11, 'supercross', 'Lumen Field',                    'Seattle',         'WA', '2027-03-20T17:00:00Z', '2027-03-20T23:00:00Z', 'America/Los_Angeles', false),
-- Rd 12: Apr 3 Foxborough | 10AM EDT=14:00Z | 7PM EDT=23:00Z
(12, 'supercross', 'Gillette Stadium',               'Foxborough',      'MA', '2027-04-03T14:00:00Z', '2027-04-03T23:00:00Z', 'America/New_York', false),
-- Rd 13: Apr 10 Baltimore
(13, 'supercross', 'M&T Bank Stadium',               'Baltimore',       'MD', '2027-04-10T14:00:00Z', '2027-04-10T23:00:00Z', 'America/New_York', false),
-- Rd 14: Apr 17 East Rutherford
(14, 'supercross', 'MetLife Stadium',                'East Rutherford', 'NJ', '2027-04-17T14:00:00Z', '2027-04-17T23:00:00Z', 'America/New_York', false),
-- Rd 15: Apr 24 Pittsburgh
(15, 'supercross', 'Acrisure Stadium',               'Pittsburgh',      'PA', '2027-04-24T14:00:00Z', '2027-04-24T23:00:00Z', 'America/New_York', false),
-- Rd 16: May 8 Denver | 10AM MDT=16:00Z | 5PM MDT=23:00Z
(16, 'supercross', 'Empower Field at Mile High',     'Denver',          'CO', '2027-05-08T16:00:00Z', '2027-05-08T23:00:00Z', 'America/Denver', false),
-- Rd 17: May 15 Salt Lake City
(17, 'supercross', 'Rice-Eccles Stadium',            'Salt Lake City',  'UT', '2027-05-15T16:00:00Z', '2027-05-15T23:00:00Z', 'America/Denver', false);

-- ============================================================================
-- 2027 PRO MOTOCROSS (Rounds 18–28)
-- ============================================================================
INSERT INTO race_events (round, series, venue, city, state, coverage_start_utc, gate_drop_utc, timezone, is_tbd) VALUES
-- Rd 18: May 29 Fox Raceway | 10AM PDT=17:00Z | 1PM PDT=20:00Z
(18, 'motocross', 'Fox Raceway',              'Pala',           'CA', '2027-05-29T17:00:00Z', '2027-05-29T20:00:00Z', 'America/Los_Angeles', false),
(19, 'motocross', 'Prairie City SVRA',        'Sacramento',     'CA', '2027-06-05T17:00:00Z', '2027-06-05T20:00:00Z', 'America/Los_Angeles', false),
(20, 'motocross', 'Thunder Valley',           'Lakewood',       'CO', '2027-06-12T16:00:00Z', '2027-06-12T19:00:00Z', 'America/Denver', false),
(21, 'motocross', 'High Point Raceway',       'Mount Morris',   'PA', '2027-06-19T14:00:00Z', '2027-06-19T17:00:00Z', 'America/New_York', false),
(22, 'motocross', 'RedBud MX',                'Buchanan',       'MI', '2027-07-03T14:00:00Z', '2027-07-03T17:00:00Z', 'America/New_York', false),
(23, 'motocross', 'The Wick 338',             'Southwick',      'MA', '2027-07-10T14:00:00Z', '2027-07-10T17:00:00Z', 'America/New_York', false),
(24, 'motocross', 'Spring Creek MX Park',     'Millville',      'MN', '2027-07-17T15:00:00Z', '2027-07-17T18:00:00Z', 'America/Chicago', false),
(25, 'motocross', 'Washougal MX Park',        'Washougal',      'WA', '2027-07-24T17:00:00Z', '2027-07-24T19:00:00Z', 'America/Los_Angeles', false),
(26, 'motocross', 'Unadilla MX',              'New Berlin',     'NY', '2027-08-14T14:00:00Z', '2027-08-14T17:00:00Z', 'America/New_York', false),
(27, 'motocross', 'Budds Creek MX Park',      'Mechanicsville', 'MD', '2027-08-21T14:00:00Z', '2027-08-21T17:00:00Z', 'America/New_York', false),
(28, 'motocross', 'Ironman Raceway',          'Crawfordsville', 'IN', '2027-08-28T14:00:00Z', '2027-08-28T17:00:00Z', 'America/New_York', false);

-- ============================================================================
-- 2027 SMX PLAYOFFS (Rounds 29–31) — venues TBA (announced Jan 2027)
-- Placeholder Eastern evening times; is_tbd=true skips gate notifications
-- ============================================================================
INSERT INTO race_events (round, series, venue, city, state, coverage_start_utc, gate_drop_utc, timezone, is_tbd) VALUES
(29, 'smx', 'TBD', 'TBD', NULL, '2027-09-11T14:00:00Z', '2027-09-11T22:00:00Z', 'America/New_York', true),
(30, 'smx', 'TBD', 'TBD', NULL, '2027-09-18T14:00:00Z', '2027-09-18T22:00:00Z', 'America/New_York', true),
(31, 'smx', 'TBD', 'TBD', NULL, '2027-09-25T14:00:00Z', '2027-09-25T22:00:00Z', 'America/New_York', true);

SELECT round, series, venue, city, state, coverage_start_utc, gate_drop_utc, timezone, is_tbd
FROM race_events
ORDER BY round;
