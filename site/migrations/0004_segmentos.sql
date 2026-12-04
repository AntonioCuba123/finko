-- Dos segmentos nuevos en el formulario de avisos: tesorería y academia o prensa.
-- SQLite no permite cambiar un CHECK: se reconstruye la tabla conservando todas las filas.
CREATE TABLE subscribers_new (
  email TEXT PRIMARY KEY,
  segment TEXT NOT NULL CHECK (segment IN ('fintech', 'consultora', 'tesoreria', 'academia', 'otro')),
  interest TEXT NOT NULL DEFAULT '',
  consent_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  unsubscribe_token TEXT
);

INSERT INTO subscribers_new (email, segment, interest, consent_at, created_at, updated_at, unsubscribe_token)
  SELECT email, segment, interest, consent_at, created_at, updated_at, unsubscribe_token FROM subscribers;

DROP TABLE subscribers;
ALTER TABLE subscribers_new RENAME TO subscribers;

CREATE INDEX IF NOT EXISTS subscribers_segment ON subscribers (segment);
CREATE UNIQUE INDEX IF NOT EXISTS subscribers_unsubscribe_token ON subscribers (unsubscribe_token);
