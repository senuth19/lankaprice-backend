-- LankaPrice — seed data
-- Neon SQL Editor eke methana paste karala Run karanna (schema.sql eka run kara ivara welada
-- kalin, ehema nathnam "relation does not exist" error ekak ennawa).

INSERT INTO categories (name, slug) VALUES
  ('Mobile', 'mobile'),
  ('Laptop', 'laptop'),
  ('Camera', 'camera'),
  ('Gaming', 'gaming'),
  ('TV', 'tv')
ON CONFLICT (name) DO NOTHING;

INSERT INTO stores (name, slug, website_url, categories, rating, source_type, source_config)
VALUES (
  'Nanotek',
  'nanotek',
  'https://www.nanotek.lk',
  ARRAY['Mobile','Laptop','Gaming'],
  4.6,
  'crawler',
  '{}'
)
ON CONFLICT (name) DO NOTHING;

-- Verify it worked:
SELECT * FROM categories;
SELECT * FROM stores;
