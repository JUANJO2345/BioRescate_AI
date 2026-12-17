export const PHYSICAL_BOUNDS = Object.freeze({
  temperatureC: { min: -30, max: 120, label: 'Temperatura (°C)' },
  humidityPct: { min: 0, max: 100, label: 'Humedad (%)' },
  smokePpm: { min: 0, max: 10000, label: 'Humo (ppm)' },
  windSpeedKmh: { min: 0, max: 250, label: 'Velocidad del viento (km/h)' },
  windDirectionDeg: { min: 0, max: 360, label: 'Dirección del viento (°)' },
});

/**
 * Valida rangos físicos posibles para descartar lecturas anómalas o corruptas (HU-05).
 */
export function validatePhysicalReading(reading = {}) {
  const reasons = [];

  for (const [key, bounds] of Object.entries(PHYSICAL_BOUNDS)) {
    const val = Number(reading[key]);
    if (!Number.isFinite(val)) {
      reasons.push(`${bounds.label}: valor no numérico`);
      continue;
    }
    if (val < bounds.min || val > bounds.max) {
      reasons.push(
        `${bounds.label}: valor ${val} fuera de rango físico [${bounds.min}, ${bounds.max}]`
      );
    }
  }

  return {
    isValid: reasons.length === 0,
    reasons,
  };
}
