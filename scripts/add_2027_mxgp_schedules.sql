-- 2027 FIM MXGP World Championship schedule
-- Source: mxgp.com / FIM calendar (Payerne finale confirmed Nov 2027)
-- Two-day events: Sat qualifying, Sun racing — start_datetime_utc = Sat morning local approx → UTC

DELETE FROM schedules WHERE series = 'mxgp';

INSERT INTO schedules (series, round, name, location, start_date, end_date, start_time_akst, start_datetime_utc) VALUES
  ('mxgp', '1',  'MXGP of Andalucia',       'Almonte, Spain',                    '2027-02-27', '2027-02-28', '10:00 AM AKST', '2027-02-27T19:00:00Z'),
  ('mxgp', '2',  'MXGP of Argentina',       'Bariloche, Argentina',              '2027-03-13', '2027-03-14', '9:00 AM AKDT',  '2027-03-13T17:00:00Z'),
  ('mxgp', '3',  'MXGP of Italy',           'Montevarchi, Italy',                '2027-03-27', '2027-03-28', '5:10 AM AKDT',  '2027-03-27T13:10:00Z'),
  ('mxgp', '4',  'MXGP of Sardegna',        'Riola Sardo, Italy',                '2027-04-03', '2027-04-04', '5:10 AM AKDT',  '2027-04-03T13:10:00Z'),
  ('mxgp', '5',  'MXGP of Extremadura',     'Mérida, Spain',                     '2027-04-17', '2027-04-18', '5:10 AM AKDT',  '2027-04-17T13:10:00Z'),
  ('mxgp', '6',  'MXGP of Trentino',        'Pietramurata, Italy',               '2027-04-24', '2027-04-25', '5:10 AM AKDT',  '2027-04-24T13:10:00Z'),
  ('mxgp', '7',  'MXGP of China',           'Shanghai, China',                   '2027-05-01', '2027-05-02', '11:10 PM AKDT', '2027-05-02T07:10:00Z'),
  ('mxgp', '8',  'MXGP of Portugal',        'Águeda, Portugal',                  '2027-05-22', '2027-05-23', '6:10 AM AKDT',  '2027-05-22T14:10:00Z'),
  ('mxgp', '9',  'MXGP of France',          'Saint-Jean-d''Angély, France',      '2027-05-29', '2027-05-30', '5:10 AM AKDT',  '2027-05-29T13:10:00Z'),
  ('mxgp', '10', 'MXGP of Latvia',          'Kegums, Latvia',                    '2027-06-12', '2027-06-13', '4:10 AM AKDT',  '2027-06-12T12:10:00Z'),
  ('mxgp', '11', 'MXGP of Germany',         'Teutschenthal, Germany',            '2027-06-19', '2027-06-20', '5:10 AM AKDT',  '2027-06-19T13:10:00Z'),
  ('mxgp', '12', 'MXGP of Great Britain',   'Foxhills, UK',                      '2027-06-26', '2027-06-27', '5:10 AM AKDT',  '2027-06-26T13:10:00Z'),
  ('mxgp', '13', 'MXGP of Czech Republic',  'Loket, Czechia',                    '2027-07-24', '2027-07-25', '5:10 AM AKDT',  '2027-07-24T13:10:00Z'),
  ('mxgp', '14', 'MXGP of Flanders',        'Lommel, Belgium',                   '2027-07-31', '2027-08-01', '5:10 AM AKDT',  '2027-07-31T13:10:00Z'),
  ('mxgp', '15', 'MXGP of Sweden',          'Uddevalla, Sweden',                 '2027-08-14', '2027-08-15', '5:10 AM AKDT',  '2027-08-14T13:10:00Z'),
  ('mxgp', '16', 'MXGP of The Netherlands', 'Arnhem, Netherlands',               '2027-08-21', '2027-08-22', '5:10 AM AKDT',  '2027-08-21T13:10:00Z'),
  ('mxgp', '17', 'MXGP of Türkiye',         'Afyonkarahisar, Türkiye',           '2027-09-04', '2027-09-05', '4:10 AM AKDT',  '2027-09-04T12:10:00Z'),
  ('mxgp', '18', 'MXGP of Ziyang',          'Ziyang, China',                     '2027-09-11', '2027-09-12', '11:10 PM AKDT', '2027-09-12T07:10:00Z'),
  ('mxgp', '19', 'MXGP of Australia',       'Darwin, Australia',                 '2027-09-18', '2027-09-19', '9:10 PM AKDT',  '2027-09-19T05:10:00Z'),
  ('mxgp', '20', 'MXGP of Payerne',         'Combremont-le-Petit / Payerne, Switzerland', '2027-10-02', '2027-10-03', '5:10 AM AKDT', '2027-10-02T13:10:00Z');

SELECT round, name, location, start_date, end_date, start_datetime_utc
FROM schedules
WHERE series = 'mxgp'
ORDER BY start_date;
