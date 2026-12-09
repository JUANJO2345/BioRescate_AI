-- HU-30 (REQ-F-030 / ST-10): Perfiles de umbrales ambientales e intervalos de predicción
CREATE TABLE IF NOT EXISTS threshold_profiles (
  id SERIAL PRIMARY KEY,
  zone_code VARCHAR(50) UNIQUE NOT NULL,
  zone_name VARCHAR(120) NOT NULL,
  season VARCHAR(30) NOT NULL DEFAULT 'Seca' CHECK (season IN ('Seca', 'Transición', 'Lluvias')),
  temp_warning_c NUMERIC(5,2) NOT NULL,
  temp_critical_c NUMERIC(5,2) NOT NULL,
  humidity_min_warning_pct NUMERIC(5,2) NOT NULL,
  humidity_min_critical_pct NUMERIC(5,2) NOT NULL,
  smoke_warning_ppm NUMERIC(7,2) NOT NULL,
  smoke_critical_ppm NUMERIC(7,2) NOT NULL,
  prediction_interval_min INTEGER NOT NULL CHECK (prediction_interval_min BETWEEN 5 AND 60),
  alert_cooldown_sec INTEGER NOT NULL DEFAULT 60 CHECK (alert_cooldown_sec BETWEEN 10 AND 600),
  sound_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  visual_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_threshold_temp_coherent CHECK (temp_warning_c < temp_critical_c),
  CONSTRAINT chk_threshold_humidity_coherent CHECK (humidity_min_critical_pct < humidity_min_warning_pct),
  CONSTRAINT chk_threshold_smoke_coherent CHECK (smoke_warning_ppm < smoke_critical_ppm)
);

CREATE INDEX IF NOT EXISTS idx_threshold_profiles_active ON threshold_profiles (is_active);
