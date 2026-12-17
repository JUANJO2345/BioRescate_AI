import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Database,
  Flame,
  Layers,
  Map as MapIcon,
  Radio,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { saveCachedMapLayers, getCachedMapLayers } from '../utils/mapOfflineCache.js';

const NEVADOS_CENTER = [4.855, -75.365];

const SENSOR_COLORS = {
  ONLINE: '#10b981',
  DELAYED: '#f59e0b',
  INACTIVE: '#64748b',
  NO_DATA: '#64748b',
};

const PERIMETER_COLORS = {
  Crítica: '#ef4444',
  Alta: '#ef4444',
  Media: '#f97316',
  Baja: '#eab308',
};

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export default function MapPage() {
  const { hasRole } = useAuth();
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);

  const [layersData, setLayersData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const [lastWsEvent, setLastWsEvent] = useState(null);
  const [simulating, setSimulating] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);
  const [usingCache, setUsingCache] = useState(false);
  const [cachedAt, setCachedAt] = useState(null);

  const [visibleLayers, setVisibleLayers] = useState({
    sensors: true,
    perimeters: true,
    alerts: true,
    incidents: true,
  });

  const canSimulate = hasRole('Administrador', 'Coordinador', 'Operador de dron');

  const loadGeoJsonLayers = useCallback(async () => {
    setError('');
    if (offlineMode) {
      const cached = getCachedMapLayers();
      if (cached) {
        setLayersData(cached.payload);
        setUsingCache(true);
        setCachedAt(cached.cachedAt);
      } else {
        setError('No existe caché local previa en este navegador. Desactiva el modo offline primero para sincronizar.');
      }
      setLoading(false);
      return;
    }

    try {
      const data = await apiRequest('/geojson/layers');
      const saved = saveCachedMapLayers(data);
      setLayersData(data);
      setUsingCache(false);
      setCachedAt(saved?.cachedAt || null);
      setLastSyncAt(new Date().toISOString());
    } catch (err) {
      const cached = getCachedMapLayers();
      if (cached) {
        setLayersData(cached.payload);
        setUsingCache(true);
        setCachedAt(cached.cachedAt);
        setError('Sin conexión con el servidor: mostrando última caché geográfica local.');
      } else {
        setError(err.message || 'Error consultando capas geográficas GeoJSON');
      }
    } finally {
      setLoading(false);
    }
  }, [offlineMode]);

  useEffect(() => {
    loadGeoJsonLayers();
  }, [loadGeoJsonLayers, offlineMode]);

  // Inicializar mapa Leaflet con capa base OpenStreetMap
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return undefined;

    const map = L.map(mapContainerRef.current, {
      center: NEVADOS_CENTER,
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Sincronización WebSocket en tiempo real (< 10 s)
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    let ws;
    let reconnectTimer;
    let closed = false;

    function connect() {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (
            ['SENSOR_READING', 'HOTSPOT_DETECTED', 'ALERT_TRIGGERED', 'ALERT_REVIEWED'].includes(
              msg.type
            )
          ) {
            setLastWsEvent({
              type: msg.type,
              receivedAt: new Date().toISOString(),
            });
            if (!offlineMode) {
              loadGeoJsonLayers();
            }
          }
        } catch {
          // ignorar tramas no JSON
        }
      };
      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = setTimeout(connect, 4000);
        }
      };
    }

    connect();
    return () => {
      closed = true;
      clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [loadGeoJsonLayers, offlineMode]);

  // Renderizar capas GeoJSON cada vez que cambian los datos o filtros
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group || !layersData?.layers) return;

    group.clearLayers();
    const { sensors, hotspots, alerts, incidents } = layersData.layers;

    if (visibleLayers.perimeters && hotspots?.features?.length) {
      L.geoJSON(hotspots, {
        style: (feature) => {
          if (feature.geometry?.type !== 'Polygon') return undefined;
          const color = PERIMETER_COLORS[feature.properties?.severity] || '#f97316';
          return {
            color,
            weight: 2.5,
            fillColor: color,
            fillOpacity: 0.25,
          };
        },
        pointToLayer: (feature, latlng) =>
          L.circleMarker(latlng, {
            radius: 7,
            color: '#fef2f2',
            weight: 2,
            fillColor: '#dc2626',
            fillOpacity: 0.95,
          }),
        onEachFeature: (feature, layer) => {
          const p = feature.properties || {};
          const prob =
            p.ignitionProbability != null
              ? `${Math.round(Number(p.ignitionProbability) * 100)}%`
              : 'N/D';
          const title =
            p.featureKind === 'critical_zone'
              ? `Zona Crítica / Perímetro (${escapeHtml(p.zoneCode)})`
              : `Foco Activo (${escapeHtml(p.zoneCode)})`;
          layer.bindPopup(
            `<div style="min-width:190px">
              <strong>${title}</strong><br/>
              Severidad: <b>${escapeHtml(p.severity)}</b><br/>
              Radio estimado: <b>${escapeHtml(p.estimatedRadiusM)} m</b><br/>
              Prob. ignición IA: <b>${prob}</b><br/>
              <small>${escapeHtml(p.detectionReason || '')}</small>
            </div>`
          );
        },
      }).addTo(group);
    }

    if (visibleLayers.sensors && sensors?.features?.length) {
      L.geoJSON(sensors, {
        pointToLayer: (feature, latlng) => {
          const status = feature.properties?.connectivityStatus || 'NO_DATA';
          const color = SENSOR_COLORS[status] || '#64748b';
          return L.circleMarker(latlng, {
            radius: 8,
            color: '#ffffff',
            weight: 2,
            fillColor: color,
            fillOpacity: 0.95,
          });
        },
        onEachFeature: (feature, layer) => {
          const p = feature.properties || {};
          const r = p.lastValidReading;
          const readingInfo = r
            ? `Temp: <b>${r.temperatureC} °C</b> · Hum: <b>${r.humidityPct}%</b><br/>Humo: <b>${r.smokePpm} ppm</b> · Viento: <b>${r.windSpeedKmh} km/h</b>`
            : 'Sin lecturas válidas recientes';
          const delayInfo =
            p.connectivityStatus === 'DELAYED' && p.delaySeconds != null
              ? ` (retraso ${p.delaySeconds} s)`
              : '';
          layer.bindPopup(
            `<div style="min-width:200px">
              <strong>Sensor ${escapeHtml(p.code)}</strong><br/>
              ${escapeHtml(p.name)}<br/>
              Zona: ${escapeHtml(p.zoneCode)} · Estado: <b>${escapeHtml(p.connectivityStatus)}${delayInfo}</b><br/>
              ${readingInfo}
            </div>`
          );
        },
      }).addTo(group);
    }

    if (visibleLayers.alerts && alerts?.features?.length) {
      L.geoJSON(alerts, {
        pointToLayer: (_feature, latlng) =>
          L.circleMarker(latlng, {
            radius: 9,
            color: '#fda4af',
            weight: 2.5,
            fillColor: '#e11d48',
            fillOpacity: 0.9,
          }),
        onEachFeature: (feature, layer) => {
          const p = feature.properties || {};
          layer.bindPopup(
            `<div style="min-width:200px">
              <strong>Alerta ${escapeHtml(p.code)}</strong><br/>
              ${escapeHtml(p.title)}<br/>
              Origen: <b>${escapeHtml(p.source)}</b> · Estado: <b>${escapeHtml(p.status)}</b><br/>
              Severidad: <b>${escapeHtml(p.severity)}</b> · Agrupaciones: <b>${escapeHtml(p.groupedCount || 1)}</b>
            </div>`
          );
        },
      }).addTo(group);
    }

    if (visibleLayers.incidents && incidents?.features?.length) {
      L.geoJSON(incidents, {
        pointToLayer: (_feature, latlng) =>
          L.circleMarker(latlng, {
            radius: 10,
            color: '#bae6fd',
            weight: 2.5,
            fillColor: '#0284c7',
            fillOpacity: 0.9,
          }),
        onEachFeature: (feature, layer) => {
          const p = feature.properties || {};
          layer.bindPopup(
            `<div style="min-width:200px">
              <strong>Incidente ${escapeHtml(p.code)}</strong><br/>
              ${escapeHtml(p.title)}<br/>
              Zona: ${escapeHtml(p.zoneName)}<br/>
              Estado: <b>${escapeHtml(p.status)}</b> · Escalamiento N${escapeHtml(p.escalationLevel)}<br/>
              Recursos activos: <b>${escapeHtml(p.activeResourcesCount || 0)}</b>
            </div>`
          );
        },
      }).addTo(group);
    }
  }, [layersData, visibleLayers]);

  async function handleSimulateLiveHotspot() {
    setSimulating(true);
    setError('');
    try {
      await apiRequest('/readings/ingest', {
        method: 'POST',
        body: JSON.stringify({
          sensorCode: 'SEN-NEV-01',
          protocol: 'HTTPS',
          temperatureC: 36.4,
          humidityPct: 24.5,
          smokePpm: 265,
          windSpeedKmh: 22,
          windDirectionDeg: 65,
        }),
      });
      await loadGeoJsonLayers();
    } catch (err) {
      setError(err.message || 'No se pudo simular la lectura de foco');
    } finally {
      setSimulating(false);
    }
  }

  function toggleLayer(key) {
    setVisibleLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const sensorFeatures = layersData?.layers?.sensors?.features || [];
  const hotspotFeatures = layersData?.layers?.hotspots?.features || [];
  const alertFeatures = layersData?.layers?.alerts?.features || [];
  const incidentFeatures = layersData?.layers?.incidents?.features || [];
  const criticalZonesCount = hotspotFeatures.filter((f) => f.geometry?.type === 'Polygon').length;

  return (
    <div className="space-y-6">
      <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-1">
            <MapIcon className="w-4 h-4" />
            <span>HU-13 &amp; HU-45 · Cartografía GeoJSON en Tiempo Real</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Mapa Dinámico de Perímetros y Sensores</h2>
          <p className="text-sm text-slate-400">
            Visualización georreferenciada con Leaflet + OpenStreetMap y sincronización WebSocket (&lt; 10 s).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-700/50 text-xs text-emerald-300">
            <Wifi className="w-3.5 h-3.5" />
            <span>
              WSS Activo
              {lastWsEvent
                ? ` · ${lastWsEvent.type} (${new Date(lastWsEvent.receivedAt).toLocaleTimeString('es-CO')})`
                : ''}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setOfflineMode((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition ${
              offlineMode
                ? 'bg-amber-600/30 border-amber-500 text-amber-200'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
          >
            {offlineMode ? <WifiOff className="w-3.5 h-3.5" /> : <Database className="w-3.5 h-3.5" />}
            {offlineMode ? 'Modo Caché Offline: ON' : 'Modo Caché Local Offline'}
          </button>

          <button
            type="button"
            onClick={loadGeoJsonLayers}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar capas
          </button>

          {canSimulate && (
            <button
              type="button"
              onClick={handleSimulateLiveHotspot}
              disabled={simulating || offlineMode}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600/80 hover:bg-rose-500 border border-rose-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              <Flame className="w-3.5 h-3.5" />
              {simulating ? 'Enviando lectura...' : 'Simular lectura de foco en vivo'}
            </button>
          )}
        </div>
      </header>

      {usingCache && (
        <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-600/60 text-sm text-amber-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0 text-amber-300" />
            <span>
              <strong>Modo Caché Local Offline activo:</strong> renderizando capas GeoJSON guardadas localmente
              {cachedAt ? ` (respaldo del ${new Date(cachedAt).toLocaleString('es-CO')})` : ''}.
            </span>
          </div>
          {offlineMode && (
            <button
              type="button"
              onClick={() => setOfflineMode(false)}
              className="px-2.5 py-1 rounded-lg bg-amber-600/30 hover:bg-amber-600/50 text-xs font-semibold text-amber-100 cursor-pointer shrink-0"
            >
              Volver en línea
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700/60 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <p className="text-xs text-slate-400">Sensores en mapa</p>
          <p className="text-xl font-bold text-emerald-300 mt-0.5">{sensorFeatures.length}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <p className="text-xs text-slate-400">Zonas críticas / Perímetros</p>
          <p className="text-xl font-bold text-orange-300 mt-0.5">{criticalZonesCount}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <p className="text-xs text-slate-400">Alertas activas</p>
          <p className="text-xl font-bold text-rose-300 mt-0.5">{alertFeatures.length}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
          <p className="text-xs text-slate-400">Incidentes georreferenciados</p>
          <p className="text-xl font-bold text-sky-300 mt-0.5">{incidentFeatures.length}</p>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-300 font-semibold">
              <Layers className="w-4 h-4 text-emerald-400" />
              Capas visibles:
            </span>
            {[
              { key: 'sensors', label: 'Sensores IoT' },
              { key: 'perimeters', label: 'Perímetros y Zonas Críticas' },
              { key: 'alerts', label: 'Alertas' },
              { key: 'incidents', label: 'Incidentes' },
            ].map((item) => (
              <label
                key={item.key}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={visibleLayers[item.key]}
                  onChange={() => toggleLayer(item.key)}
                  className="accent-emerald-500"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          {lastSyncAt && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <Radio className="w-3.5 h-3.5 text-emerald-400" />
              Última sincronización: {new Date(lastSyncAt).toLocaleTimeString('es-CO')}
            </span>
          )}
        </div>

        <div
          ref={mapContainerRef}
          className="w-full h-[520px] rounded-xl overflow-hidden border border-slate-800 z-0"
        />

        <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
          <span className="font-semibold text-slate-400">Leyenda cartográfica:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#10b981] border border-white inline-block" />
            Sensor en línea
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#f59e0b] border border-white inline-block" />
            Sensor retrasado
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#64748b] border border-white inline-block" />
            Sensor inactivo / sin datos
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-[#ef4444]/40 border-2 border-[#ef4444] inline-block" />
            Perímetro crítico (Crítica / Alta)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-[#f97316]/40 border-2 border-[#f97316] inline-block" />
            Perímetro medio (Media)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-[#eab308]/40 border-2 border-[#eab308] inline-block" />
            Perímetro preventivo (Baja)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#e11d48] border border-rose-300 inline-block" />
            Alerta activa
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#0284c7] border border-sky-200 inline-block" />
            Incidente en bitácora
          </span>
        </div>
      </div>
    </div>
  );
}
