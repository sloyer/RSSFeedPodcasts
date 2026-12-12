-- 2027 AMA Supercross / Pro Motocross / SMX schedule tab rows
-- Does NOT truncate — only replaces supercross, promx, smx (leaves mxgp/canadian/gncc)

DELETE FROM schedules WHERE series IN ('supercross', 'promx', 'smx');

-- start_datetime_utc = gate/coverage reminder anchor (matches race_events gate_drop / evening start)
-- start_time_akst kept for older app builds; new clients should use start_datetime_utc

-- ============================================================
-- AMA SUPERCROSS 2027 (17 rounds)
-- ============================================================
INSERT INTO schedules (series, round, name, location, start_date, start_time_akst, start_datetime_utc) VALUES
  ('supercross', '1',  'Anaheim 1',       'Angel Stadium, Anaheim, CA',                    '2027-01-09', '3:00 PM AKST', '2027-01-10T00:00:00Z'),
  ('supercross', '2',  'San Diego',       'Snapdragon Stadium, San Diego, CA',              '2027-01-16', '3:00 PM AKST', '2027-01-17T00:00:00Z'),
  ('supercross', '3',  'Anaheim 2',       'Angel Stadium, Anaheim, CA',                    '2027-01-23', '3:00 PM AKST', '2027-01-24T00:00:00Z'),
  ('supercross', '4',  'San Antonio',     'Alamodome, San Antonio, TX',                    '2027-01-30', '3:00 PM AKST', '2027-01-31T00:00:00Z'),
  ('supercross', '5',  'Tampa',           'Raymond James Stadium, Tampa, FL',              '2027-02-06', '3:00 PM AKST', '2027-02-07T00:00:00Z'),
  ('supercross', '6',  'Glendale',        'State Farm Stadium, Glendale, AZ',              '2027-02-13', '3:00 PM AKST', '2027-02-14T00:00:00Z'),
  ('supercross', '7',  'Detroit',         'Ford Field, Detroit, MI',                       '2027-02-20', '3:00 PM AKST', '2027-02-21T00:00:00Z'),
  ('supercross', '8',  'Arlington',       'AT&T Stadium, Arlington, TX',                   '2027-02-27', '3:00 PM AKST', '2027-02-28T00:00:00Z'),
  ('supercross', '9',  'Daytona',         'Daytona Int''l Speedway, Daytona Beach, FL',    '2027-03-06', '3:00 PM AKST', '2027-03-07T00:00:00Z'),
  ('supercross', '10', 'Indianapolis',    'Lucas Oil Stadium, Indianapolis, IN',           '2027-03-13', '3:00 PM AKST', '2027-03-14T00:00:00Z'),
  ('supercross', '11', 'Seattle',         'Lumen Field, Seattle, WA',                      '2027-03-20', '3:00 PM AKDT', '2027-03-20T23:00:00Z'),
  ('supercross', '12', 'Foxborough',      'Gillette Stadium, Foxborough, MA',              '2027-04-03', '3:00 PM AKDT', '2027-04-03T23:00:00Z'),
  ('supercross', '13', 'Baltimore',       'M&T Bank Stadium, Baltimore, MD',               '2027-04-10', '3:00 PM AKDT', '2027-04-10T23:00:00Z'),
  ('supercross', '14', 'East Rutherford', 'MetLife Stadium, East Rutherford, NJ',          '2027-04-17', '3:00 PM AKDT', '2027-04-17T23:00:00Z'),
  ('supercross', '15', 'Pittsburgh',      'Acrisure Stadium, Pittsburgh, PA',              '2027-04-24', '3:00 PM AKDT', '2027-04-24T23:00:00Z'),
  ('supercross', '16', 'Denver',          'Empower Field at Mile High, Denver, CO',        '2027-05-08', '3:00 PM AKDT', '2027-05-08T23:00:00Z'),
  ('supercross', '17', 'Salt Lake City',  'Rice-Eccles Stadium, Salt Lake City, UT',       '2027-05-15', '3:00 PM AKDT', '2027-05-15T23:00:00Z');

-- ============================================================
-- AMA PRO MOTOCROSS 2027 (11 rounds)
-- ============================================================
INSERT INTO schedules (series, round, name, location, start_date, start_time_akst, start_datetime_utc) VALUES
  ('promx', '1',  'Fox Raceway National',    'Fox Raceway, Pala, CA',              '2027-05-29', '9:00 AM AKDT',  '2027-05-29T17:00:00Z'),
  ('promx', '2',  'Hangtown Classic',        'Prairie City SVRA, Sacramento, CA',  '2027-06-05', '9:00 AM AKDT',  '2027-06-05T17:00:00Z'),
  ('promx', '3',  'Thunder Valley National', 'Thunder Valley, Lakewood, CO',       '2027-06-12', '8:00 AM AKDT',  '2027-06-12T16:00:00Z'),
  ('promx', '4',  'High Point National',     'High Point Raceway, Mt. Morris, PA', '2027-06-19', '6:00 AM AKDT',  '2027-06-19T14:00:00Z'),
  ('promx', '5',  'RedBud National',         'RedBud MX, Buchanan, MI',            '2027-07-03', '6:00 AM AKDT',  '2027-07-03T14:00:00Z'),
  ('promx', '6',  'Southwick National',      'The Wick 338, Southwick, MA',        '2027-07-10', '6:00 AM AKDT',  '2027-07-10T14:00:00Z'),
  ('promx', '7',  'Spring Creek National',   'Spring Creek, Millville, MN',        '2027-07-17', '7:00 AM AKDT',  '2027-07-17T15:00:00Z'),
  ('promx', '8',  'Washougal National',      'Washougal MX Park, Washougal, WA',   '2027-07-24', '9:00 AM AKDT',  '2027-07-24T17:00:00Z'),
  ('promx', '9',  'Unadilla National',       'Unadilla MX, New Berlin, NY',        '2027-08-14', '6:00 AM AKDT',  '2027-08-14T14:00:00Z'),
  ('promx', '10', 'Budds Creek National',    'Budds Creek, Mechanicsville, MD',    '2027-08-21', '6:00 AM AKDT',  '2027-08-21T14:00:00Z'),
  ('promx', '11', 'Ironman National',        'Ironman Raceway, Crawfordsville, IN','2027-08-28', '6:00 AM AKDT',  '2027-08-28T14:00:00Z');

-- ============================================================
-- SMX PLAYOFFS 2027 — venues TBA
-- ============================================================
INSERT INTO schedules (series, round, name, location, start_date, start_time_akst, start_datetime_utc) VALUES
  ('smx', 'P1', 'SMX Playoff 1',               'TBA', '2027-09-11', '2:00 PM AKDT', '2027-09-11T22:00:00Z'),
  ('smx', 'P2', 'SMX Playoff 2',               'TBA', '2027-09-18', '2:00 PM AKDT', '2027-09-18T22:00:00Z'),
  ('smx', 'F',  'SMX World Championship Final','TBA', '2027-09-25', '2:00 PM AKDT', '2027-09-25T22:00:00Z');

SELECT series, round, name, start_date, start_datetime_utc
FROM schedules
WHERE series IN ('supercross', 'promx', 'smx')
ORDER BY start_date, series, round;
