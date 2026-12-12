-- Partzilla Arenacross Championship 2026–2027 schedule
-- Source: https://www.partzillaarenacross.com/schedule
-- East Coast doubles (Fri–Sat), West Coast doubles, Playoffs Casey IL May 21–23
--
-- Extends schedules CHECK to include 'arenacross'

ALTER TABLE schedules DROP CONSTRAINT IF EXISTS schedules_series_check;
ALTER TABLE schedules ADD CONSTRAINT schedules_series_check
  CHECK (series IN ('supercross', 'mxgp', 'promx', 'smx', 'canadian', 'gncc', 'arenacross'));

DELETE FROM schedules WHERE series = 'arenacross';

-- start_datetime_utc ≈ evening main (7 PM local) first night of each stop
-- East Coast = America/New_York / Chicago for Clarksville/Madison; West = MST/PST/CST

INSERT INTO schedules (series, round, name, location, start_date, end_date, start_time_akst, start_datetime_utc) VALUES
  -- East Coast
  ('arenacross', 'E1-2',  'Clarksville',      'Clarksville, TN',                         '2026-10-16', '2026-10-17', '4:00 PM AKDT', '2026-10-17T00:00:00Z'),
  ('arenacross', 'E3-4',  'Florence',         'Florence, SC',                            '2026-11-06', '2026-11-07', '3:00 PM AKST', '2026-11-07T00:00:00Z'),
  ('arenacross', 'E5-6',  'Madison',          'Madison, WI',                             '2026-12-04', '2026-12-05', '3:00 PM AKST', '2026-12-05T01:00:00Z'),
  ('arenacross', 'E7-8',  'Little Rock',      'Barton Coliseum, Little Rock, AR',        '2027-01-08', '2027-01-09', '3:00 PM AKST', '2027-01-09T01:00:00Z'),
  ('arenacross', 'E9-10', 'Toledo',           'Huntington Center, Toledo, OH',           '2027-01-15', '2027-01-16', '3:00 PM AKST', '2027-01-16T00:00:00Z'),
  ('arenacross', 'E11-12','Hampton',          'Hampton Coliseum, Hampton, VA',           '2027-01-22', '2027-01-23', '3:00 PM AKST', '2027-01-23T00:00:00Z'),
  ('arenacross', 'E13-14','Salem',            'Salem Civic Center, Salem, VA',           '2027-01-29', '2027-01-30', '3:00 PM AKST', '2027-01-30T00:00:00Z'),
  -- West Coast
  ('arenacross', 'W1-2',  'Prescott Valley',  'Findlay Toyota Center, Prescott Valley, AZ','2027-02-19', '2027-02-20', '4:00 PM AKST', '2027-02-20T02:00:00Z'),
  ('arenacross', 'W3-4',  'Las Vegas',        'Orleans Arena, Las Vegas, NV',            '2027-03-12', '2027-03-13', '4:00 PM AKDT', '2027-03-13T02:00:00Z'),
  ('arenacross', 'W5-6',  'San Bernardino',   'Glen Helen Raceway, San Bernardino, CA',  '2027-03-19', '2027-03-20', '4:00 PM AKDT', '2027-03-20T02:00:00Z'),
  ('arenacross', 'W7-8',  'Reno',             'Reno-Sparks Livestock Events Center, Reno, NV','2027-04-02', '2027-04-03', '4:00 PM AKDT', '2027-04-03T02:00:00Z'),
  ('arenacross', 'W9-10', 'Sacramento',       'Cal Expo, Sacramento, CA',                '2027-04-09', '2027-04-10', '4:00 PM AKDT', '2027-04-10T02:00:00Z'),
  ('arenacross', 'W11-12','Rochester',        'Mayo Civic Center, Rochester, MN',        '2027-04-16', '2027-04-17', '3:00 PM AKDT', '2027-04-17T00:00:00Z'),
  ('arenacross', 'W13-14','Wichita Falls',    'Kay Yeager Coliseum, Wichita Falls, TX',  '2027-04-23', '2027-04-24', '3:00 PM AKDT', '2027-04-24T00:00:00Z'),
  -- Playoffs
  ('arenacross', 'F',     'Partzilla Playoffs','Lincoln Trail, Casey, IL',               '2027-05-21', '2027-05-23', '3:00 PM AKDT', '2027-05-22T00:00:00Z');

SELECT round, name, location, start_date, end_date, start_datetime_utc
FROM schedules
WHERE series = 'arenacross'
ORDER BY start_date;
