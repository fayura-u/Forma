CREATE EXTENSION IF NOT EXISTS vector;
CREATE SCHEMA forma;

CREATE FUNCTION forma.tag_search(tags text[]) RETURNS tsvector
LANGUAGE sql IMMUTABLE AS $$
  SELECT to_tsvector('simple', array_to_string(tags, ' '))
$$;

CREATE TABLE forma.issues (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL,
  number integer UNIQUE NOT NULL CHECK (number > 0),
  published_at timestamptz
);

CREATE TABLE forma.projects (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL,
  issue_slug text NOT NULL REFERENCES forma.issues(slug),
  featured boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  architect text NOT NULL,
  city text NOT NULL,
  country text NOT NULL,
  completion_year integer CHECK (completion_year BETWEEN 1 AND 9999),
  typology text NOT NULL,
  materials text[] NOT NULL DEFAULT '{}',
  themes text[] NOT NULL DEFAULT '{}',
  summary text NOT NULL,
  story text NOT NULL DEFAULT '',
  source_url text CHECK (source_url LIKE 'https://%'),
  -- Only enter coordinates that are safe to display publicly.
  latitude double precision CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision CHECK (longitude BETWEEN -180 AND 180),
  CHECK ((latitude IS NULL) = (longitude IS NULL)),
  search_document tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', title || ' ' || architect), 'A') ||
    setweight(to_tsvector('simple', city || ' ' || country || ' ' || typology), 'B') ||
    setweight(forma.tag_search(materials || themes), 'B') ||
    setweight(to_tsvector('simple', summary || ' ' || story), 'C')
  ) STORED
);

CREATE UNIQUE INDEX one_cover_per_issue ON forma.projects (issue_slug) WHERE featured;
CREATE INDEX projects_by_issue ON forma.projects (issue_slug, published_at DESC);
CREATE INDEX project_search ON forma.projects USING gin (search_document);
CREATE INDEX project_materials ON forma.projects USING gin (materials);
CREATE INDEX project_themes ON forma.projects USING gin (themes);

CREATE TABLE forma.media (
  project_slug text NOT NULL REFERENCES forma.projects(slug) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 0),
  kind text NOT NULL CHECK (kind IN ('photo','plan','section','drawing')),
  url text NOT NULL CHECK (url LIKE 'https://%'),
  alt text NOT NULL CHECK (btrim(alt) <> ''),
  credit text NOT NULL CHECK (btrim(credit) <> ''),
  rights_note text NOT NULL CHECK (btrim(rights_note) <> ''),
  cleared boolean NOT NULL DEFAULT false,
  PRIMARY KEY (project_slug, position)
);

-- All public reads, including recommendations and indexing, go through this view.
CREATE VIEW forma.archive AS
SELECT p.*, i.title AS issue_title, i.number AS issue_number, i.published_at AS issue_date,
       left(concat_ws(E'\n', p.title, p.architect, p.city, p.country, p.typology,
         array_to_string(p.materials, ', '), array_to_string(p.themes, ', '), p.summary), 1800)
         AS index_text
FROM forma.projects p JOIN forma.issues i ON i.slug = p.issue_slug
WHERE i.published_at <= now() AND p.published_at <= now();

CREATE VIEW forma.public_media AS
SELECT project_slug, position, kind, url, alt, credit
FROM forma.media WHERE cleared;

-- The exact input identifies stale recommendations after editorial changes.
CREATE TABLE forma.embeddings (
  project_slug text PRIMARY KEY REFERENCES forma.projects(slug) ON DELETE CASCADE,
  model text NOT NULL,
  input_text text NOT NULL,
  embedding vector(512) NOT NULL
);
