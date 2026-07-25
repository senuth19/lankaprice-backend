-- LankaPrice — PostgreSQL schema
-- Run with: psql $DATABASE_URL -f schema.sql

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE stores (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL UNIQUE,
  slug          TEXT NOT NULL UNIQUE,
  website_url   TEXT NOT NULL,
  logo_url      TEXT,
  categories    TEXT[] NOT NULL DEFAULT '{}',
  rating        NUMERIC(2,1) DEFAULT 0,
  source_type   TEXT NOT NULL CHECK (source_type IN ('api','feed','crawler')),
  source_config JSONB NOT NULL DEFAULT '{}',  -- endpoint URLs, feed URLs, crawler selectors, auth
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name   TEXT NOT NULL UNIQUE,
  slug   TEXT NOT NULL UNIQUE
);

-- Canonical, de-duplicated product: the result of the matching engine
CREATE TABLE products (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_name TEXT NOT NULL,
  brand         TEXT NOT NULL,
  model_number  TEXT,
  category_id   UUID REFERENCES categories(id),
  description   TEXT,
  spec          JSONB NOT NULL DEFAULT '{}',
  image_url     TEXT,
  slug          TEXT NOT NULL UNIQUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_products_brand_model ON products (brand, model_number);
CREATE INDEX idx_products_category ON products (category_id);

-- One row per store's raw scraped listing, matched to a canonical product
CREATE TABLE listings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id      UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  store_id        UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  store_product_name TEXT NOT NULL,  -- raw name as scraped, before matching
  price           NUMERIC(12,2) NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'LKR',
  stock_status    TEXT NOT NULL CHECK (stock_status IN ('in_stock','low_stock','out_of_stock','unknown')),
  warranty        TEXT,
  product_url     TEXT NOT NULL,
  image_url       TEXT,
  match_confidence NUMERIC(3,2),     -- 0.00–1.00, output of the matching engine
  scraped_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (store_id, product_url)
);
CREATE INDEX idx_listings_product ON listings (product_id);
CREATE INDEX idx_listings_store ON listings (store_id);

-- Append-only price history, one row per observed price change
CREATE TABLE price_history (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id  UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  price       NUMERIC(12,2) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_price_history_listing_time ON price_history (listing_id, recorded_at);

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name     TEXT,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE wishlist_items (
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  added_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE price_alerts (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id    UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  target_price  NUMERIC(12,2) NOT NULL,
  channel       TEXT NOT NULL DEFAULT 'email' CHECK (channel IN ('email','site','whatsapp')),
  is_active     BOOLEAN NOT NULL DEFAULT true,
  triggered_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE saved_comparisons (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_a_id UUID NOT NULL REFERENCES products(id),
  product_b_id UUID NOT NULL REFERENCES products(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE reviews (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id  UUID REFERENCES products(id) ON DELETE CASCADE,
  store_id    UUID REFERENCES stores(id) ON DELETE CASCADE,
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (product_id IS NOT NULL OR store_id IS NOT NULL)
);

-- Search analytics for the admin dashboard
CREATE TABLE search_events (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  query      TEXT NOT NULL,
  product_id UUID REFERENCES products(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_search_events_time ON search_events (created_at);

CREATE TABLE branding_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO branding_settings (key, value) VALUES
  ('brand_name', 'LankaPrice'),
  ('tagline', 'Find the Best Price Before You Buy'),
  ('color_primary', '#FFFFFF'),
  ('color_navy', '#0B1F3A'),
  ('color_accent', '#2563EB'),
  ('color_success', '#16A34A');
