-- HU-06, HU-07, HU-08, HU-09: Focos georreferenciados y alertas tempranas
CREATE TABLE IF NOT EXISTS fire_hotspots (
  id SERIAL PRIMARY KEY,
  sensor_id INTEGER REFERENCES sensors(id) ON DELETE SET NULL,
  reading_id BIGINT REFERENCES sensor_readings(id) ON DELETE SET NULL,
  zone_code VARCHAR(50) NOT NULL,
  latitude NUMERIC(9,6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude NUMERIC(9,6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  severity VARCHAR(20) NOT NULL CHECK (severity IN ('Baja', 'Media', 'Alta', 'Crítica')),
  ignition_probability NUMERIC(4,3) NOT NULL CHECK (ignition_probability BETWEEN 0 AND 1),
  estimated_radius_m INTEGER NOT NULL DEFAULT 250,
  wind_speed_kmh NUMERIC(6,2) NOT NULL DEFAULT 10,
  wind_direction_deg NUMERIC(6,2) NOT NULL DEFAULT 45,
  detection_reason TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'activo' CHECK (status IN ('activo', 'descartado', 'controlado')),
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alerts (
  id SERIAL PRIMARY KEY,
  code VARCHAR(40) UNIQUE NOT NULL,
  source VARCHAR(20) NOT NULL CHECK (source IN ('AUTOMATICA', 'MANUAL')),
  sensor_id INTEGER REFERENCES sensors(id) ON DELETE SET NULL,
  hotspot_id INTEGER REFERENCES fire_hotspots(id) ON DELETE SET NULL,
  zone_code VARCHAR(50) NOT NULL DEFAULT 'PARAMO_LOS_NEVADOS',
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  latitude NUMERIC(9,6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude NUMERIC(9,6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  severity VARCHAR(20) NOT NULL CHECK (severity IN ('Baja', 'Media', 'Alta', 'Crítica')),
  status VARCHAR(20) NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'confirmado', 'descartado')),
  grouped_count INTEGER NOT NULL DEFAULT 1,
  photo_data_url TEXT,
  client_offline_id VARCHAR(80) UNIQUE,
  reported_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reporter_name VARCHAR(120) NOT NULL DEFAULT 'Sistema BioRescate',
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  review_reason TEXT,
  reviewed_at TIMESTAMPTZ,
  first_detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fire_hotspots_status ON fire_hotspots (status, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts (status, last_detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_sensor_pending ON alerts (sensor_id, status, last_detected_at DESC);
