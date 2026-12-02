-- Inscripciones a los avisos de cambios. Solo lo necesario: sin IP ni user agent.
CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT PRIMARY KEY,
  segment TEXT NOT NULL CHECK (segment IN ('fintech', 'consultora', 'otro')),
  interest TEXT NOT NULL DEFAULT '',
  consent_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS subscribers_segment ON subscribers (segment);
