-- HU-26 (REQ-F-026 / ST-13): Expedientes de incidentes, recursos asignados y bitácora cronológica
CREATE TABLE IF NOT EXISTS incidents (
  id SERIAL PRIMARY KEY,
  code VARCHAR(30) UNIQUE NOT NULL,
  title VARCHAR(160) NOT NULL,
  zone_name VARCHAR(120) NOT NULL,
  latitude NUMERIC(9,6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude NUMERIC(9,6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  severity VARCHAR(20) NOT NULL CHECK (severity IN ('Baja', 'Media', 'Alta', 'Crítica')),
  status VARCHAR(30) NOT NULL DEFAULT 'Abierto' CHECK (status IN ('Abierto', 'En atención', 'Escalado', 'Controlado', 'Cerrado')),
  escalation_level INTEGER NOT NULL DEFAULT 1 CHECK (escalation_level BETWEEN 1 AND 4),
  assigned_resources JSONB NOT NULL DEFAULT '[]'::jsonb,
  origin_alert_ref VARCHAR(64),
  closure_summary TEXT,
  opened_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  closed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS incident_logs (
  id BIGSERIAL PRIMARY KEY,
  incident_id INTEGER NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  event_type VARCHAR(30) NOT NULL CHECK (event_type IN ('APERTURA', 'ESTADO', 'ALERTA', 'PREDICCION', 'RUTA', 'RECURSO', 'MENSAJE', 'CIERRE')),
  description TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author_name VARCHAR(120) NOT NULL,
  author_role VARCHAR(50) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents (status);
CREATE INDEX IF NOT EXISTS idx_incident_logs_incident_chronological
  ON incident_logs (incident_id, created_at ASC, id ASC);
