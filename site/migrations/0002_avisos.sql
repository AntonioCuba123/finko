-- Avisos automáticos: enlace de baja por inscrito (la baja borra la fila) y marca de hasta qué cambio ya se avisó.
ALTER TABLE subscribers ADD COLUMN unsubscribe_token TEXT;
UPDATE subscribers SET unsubscribe_token = lower(hex(randomblob(16))) WHERE unsubscribe_token IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS subscribers_unsubscribe_token ON subscribers (unsubscribe_token);

CREATE TABLE IF NOT EXISTS alert_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
