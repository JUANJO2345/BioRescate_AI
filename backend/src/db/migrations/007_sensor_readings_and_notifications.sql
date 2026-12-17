-- HU-02 & HU-05 (ST-20, ST-27): Series de lecturas ambientales y notificaciones técnicas
CREATE TABLE IF NOT EXISTS sensor_readings (
  id BIGSERIAL PRIMARY KEY,
  sensor_id INTEGER NOT NULL REFERENCES sensors(id) ON DELETE RESTRICT,
  protocol VARCHAR(16) NOT NULL DEFAULT 'HTTPS' CHECK (protocol IN ('HTTPS', 'MQTT')),
  temperature_c NUMERIC(6,2) NOT NULL,
  humidity_pct NUMERIC(6,2) NOT NULL,
  smoke_ppm NUMERIC(8,2) NOT NULL,
  wind_speed_kmh NUMERIC(6,2) NOT NULL,
  wind_direction_deg NUMERIC(6,2) NOT NULL,
  is_valid BOOLEAN NOT NULL DEFAULT TRUE,
  anomaly_reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sensor_readings_sensor_time
  ON sensor_readings (sensor_id, recorded_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS technical_notifications (
  id SERIAL PRIMARY KEY,
  sensor_id INTEGER NOT NULL REFERENCES sensors(id) ON DELETE CASCADE,
  sensor_code VARCHAR(40) NOT NULL,
  severity VARCHAR(20) NOT NULL DEFAULT 'Media' CHECK (severity IN ('Baja', 'Media', 'Alta', 'Crítica')),
  message TEXT NOT NULL,
  consecutive_count INTEGER NOT NULL DEFAULT 3,
  is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tech_notifications_created
  ON technical_notifications (created_at DESC);
