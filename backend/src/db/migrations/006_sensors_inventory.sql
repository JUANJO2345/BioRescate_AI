-- HU-01 (REQ-F-001 / ST-16): Inventario georreferenciado de sensores ambientales
CREATE TABLE IF NOT EXISTS sensors (
  id SERIAL PRIMARY KEY,
  code VARCHAR(40) UNIQUE NOT NULL,
  name VARCHAR(120) NOT NULL,
  sensor_type VARCHAR(30) NOT NULL CHECK (sensor_type IN ('temperatura', 'humedad', 'humo', 'viento', 'multivariable')),
  zone_code VARCHAR(50) NOT NULL DEFAULT 'PARAMO_LOS_NEVADOS',
  latitude NUMERIC(9,6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude NUMERIC(9,6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  elevation_m INTEGER NOT NULL DEFAULT 3800,
  sampling_interval_sec INTEGER NOT NULL DEFAULT 5 CHECK (sampling_interval_sec BETWEEN 1 AND 3600),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  consecutive_anomalies INTEGER NOT NULL DEFAULT 0,
  last_reading_at TIMESTAMPTZ,
  last_valid_reading JSONB,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sensors_active ON sensors (is_active);
CREATE INDEX IF NOT EXISTS idx_sensors_zone ON sensors (zone_code);
