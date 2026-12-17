const STORAGE_KEY = 'biorescate_cached_map_geojson';

/**
 * Persiste las capas GeoJSON más recientes para consulta offline en campo.
 */
export function saveCachedMapLayers(payload) {
  try {
    const entry = {
      cachedAt: new Date().toISOString(),
      payload,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
    return entry;
  } catch {
    return null;
  }
}

/**
 * Recupera la última fotografía GeoJSON almacenada en localStorage.
 */
export function getCachedMapLayers() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.payload?.layers) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearCachedMapLayers() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
