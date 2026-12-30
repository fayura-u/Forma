-- Fictional journal entries, deliberately without licensed media.
INSERT INTO forma.issues (slug, number, title, published_at) VALUES
  ('thresholds', 1, 'Thresholds', '2025-03-01T00:00Z'),
  ('among-trees', 2, 'Among Trees', '2025-06-01T00:00Z');

INSERT INTO forma.projects
  (slug, title, issue_slug, featured, published_at, architect, city, country,
   completion_year, typology, materials, themes, summary, story)
VALUES
  ('house-among-pines', 'House Among Pines', 'among-trees', true, '2025-06-01T00:00Z',
   'Studio Northline', 'Nagano', 'Japan', 2024, 'residential',
   '{timber,glass}', '{forest,daylight}',
   'A timber house follows a clearing between two rows of pines.',
   'At the entrance, a low roof cuts the trunks off at eye level. One step down into the living room brings the canopy back into view.'),
  ('canopy-room', 'Canopy Room', 'among-trees', false, '2025-06-01T00:00Z',
   'Field Office 08', 'Bandung', 'Indonesia', 2023, 'cultural',
   '{timber,brick}', '{forest,reading}',
   'A small forest library opens its reading room to the shade of the trees.',
   'Readers sit along a continuous wooden sill, facing the forest.'),
  ('rain-court', 'Rain Court', 'thresholds', true, '2025-03-01T00:00Z',
   'Field Office 08', 'Bogor', 'Indonesia', 2022, 'residential',
   '{concrete,brick}', '{courtyard,rain}',
   'A concrete courtyard house gathers rain in a shallow garden basin.',
   'A covered passage connects the bedrooms during afternoon storms.'),
  ('narrow-atrium', 'Narrow Atrium', 'thresholds', false, '2025-03-01T00:00Z',
   'Studio Northline', 'Kyoto', 'Japan', 2021, 'residential',
   '{glass,concrete}', '{courtyard,daylight}',
   'A glazed courtyard brings daylight to a narrow urban plot.',
   'The stair turns around the opening, changing the view of the sky at each landing.');
