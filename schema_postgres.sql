-- 01: Pharmavive PostgreSQL Relational Schema Architecture
-- Converted from MongoDB Mongoose models (MainCategory, SubCategory, Product, Post, User)

CREATE TABLE IF NOT EXISTS main_categories (
  id TEXT PRIMARY KEY DEFAULT substr(md5(random()::text || clock_timestamp()::text), 1, 24),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sub_categories (
  id TEXT PRIMARY KEY DEFAULT substr(md5(random()::text || clock_timestamp()::text), 1, 24),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  main_category_id TEXT NOT NULL REFERENCES main_categories(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_sub_categories_name_main UNIQUE (name, main_category_id)
);

CREATE INDEX IF NOT EXISTS idx_sub_categories_main_category_id
  ON sub_categories (main_category_id);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY DEFAULT substr(md5(random()::text || clock_timestamp()::text), 1, 24),
  name TEXT NOT NULL,
  sub_category_id TEXT NOT NULL REFERENCES sub_categories(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  cat_number TEXT NOT NULL DEFAULT '',
  chemical_name TEXT NOT NULL DEFAULT '',
  cas_number TEXT NOT NULL DEFAULT '',
  molecular_formula TEXT NOT NULL DEFAULT '',
  molecular_weight TEXT NOT NULL DEFAULT '',
  purity TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  stock TEXT NOT NULL DEFAULT 'Instock' CHECK (stock IN ('Instock', 'Out of stock')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_sub_category_id
  ON products (sub_category_id);

CREATE INDEX IF NOT EXISTS idx_products_sub_category_name
  ON products (sub_category_id, name);

CREATE INDEX IF NOT EXISTS idx_products_cat_number
  ON products (cat_number);

CREATE INDEX IF NOT EXISTS idx_products_cas_number
  ON products (cas_number);

CREATE INDEX IF NOT EXISTS idx_products_search
  ON products USING GIN (
    to_tsvector(
      'simple',
      COALESCE(name, '') || ' ' ||
      COALESCE(cat_number, '') || ' ' ||
      COALESCE(chemical_name, '') || ' ' ||
      COALESCE(cas_number, '') || ' ' ||
      COALESCE(molecular_formula, '') || ' ' ||
      COALESCE(molecular_weight, '') || ' ' ||
      COALESCE(purity, '')
    )
  );

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY DEFAULT substr(md5(random()::text || clock_timestamp()::text), 1, 24),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_posts_category
  ON posts (category);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY DEFAULT substr(md5(random()::text || clock_timestamp()::text), 1, 24),
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL DEFAULT '',
  email_verified TIMESTAMPTZ NULL,
  image TEXT NOT NULL DEFAULT '',
  institution TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'Customer',
  phone TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_main_categories_updated_at ON main_categories;
CREATE TRIGGER trg_main_categories_updated_at
  BEFORE UPDATE ON main_categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_sub_categories_updated_at ON sub_categories;
CREATE TRIGGER trg_sub_categories_updated_at
  BEFORE UPDATE ON sub_categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_products_updated_at ON products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Enable Row-Level Security on all tables so public anon keys cannot bypass Next.js server routes.
-- Server-side Next.js API routes authenticate with ASUNA_SERVICE_KEY (service_role), which bypasses RLS.
ALTER TABLE main_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE sub_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Fast category count aggregation over PostgREST RPC without fetching all product rows
CREATE OR REPLACE FUNCTION get_main_categories_with_counts()
RETURNS TABLE (
  id TEXT,
  name TEXT,
  slug TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  sub_category_count BIGINT,
  product_count BIGINT
) AS $$
  SELECT
    mc.id,
    mc.name,
    mc.slug,
    mc.created_at,
    mc.updated_at,
    COUNT(DISTINCT sc.id) AS sub_category_count,
    COUNT(p.id) AS product_count
  FROM main_categories mc
  LEFT JOIN sub_categories sc ON sc.main_category_id = mc.id
  LEFT JOIN products p ON p.sub_category_id = sc.id
  GROUP BY mc.id, mc.name, mc.slug, mc.created_at, mc.updated_at
  ORDER BY mc.name ASC;
$$ LANGUAGE sql STABLE;
