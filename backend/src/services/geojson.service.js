import { listSensors } from './sensors.service.js';
import { listHotspots } from './detection.service.js';
import { listAlerts } from './alerts.service.js';
import { listIncidents } from './incidents.service.js';

function buildPerimeterRing(lat, lng, radiusM, windDirDeg = 45, windSpeedKmh = 10, steps = 16) {
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);
  const windRad = (Number(windDirDeg || 0) * Math.PI) / 180;
  const windBoost = 1 + Math.min(Number(windSpeedKmh || 0) / 40, 0.75);

  const ring = [];
  for (let i = 0; i < steps; i += 1) {
    const angle = (2 * Math.PI * i) / steps;
    const align = Math.max(0, Math.cos(angle - windRad));
    const effectiveRadius = radiusM * (1 + align * (windBoost - 1));
    const dLat = (effectiveRadius * Math.cos(angle)) / metersPerDegLat;
    const dLng = (effectiveRadius * Math.sin(angle)) / metersPerDegLng;
    ring.push([Number((lng + dLng).toFixed(6)), Number((lat + dLat).toFixed(6))]);
  }
  ring.push(ring[0]);
  return [ring];
}

export async function getSensorsGeoJson() {
  const sensors = await listSensors();
  return {
    type: 'FeatureCollection',
    features: sensors.map((s) => ({
      type: 'Feature',
      id: `sensor-${s.id}`,
      geometry: {
        type: 'Point',
        coordinates: [s.longitude, s.latitude],
      },
      properties: {
        featureKind: 'sensor',
        id: s.id,
        code: s.code,
        name: s.name,
        sensorType: s.sensorType,
        zoneCode: s.zoneCode,
        elevationM: s.elevationM,
        isActive: s.isActive,
        connectivityStatus: s.connectivityStatus,
        isDelayed: s.isDelayed,
        delaySeconds: s.delaySeconds,
        lastReadingAt: s.lastReadingAt,
        lastValidReading: s.lastValidReading,
      },
    })),
  };
}

export async function getHotspotsGeoJson() {
  const hotspots = await listHotspots({ status: 'activo' });
  const features = [];

  for (const h of hotspots) {
    // Zona crítica (perímetro inicial extendido por viento)
    features.push({
      type: 'Feature',
      id: `hotspot-perimeter-${h.id}`,
      geometry: {
        type: 'Polygon',
        coordinates: buildPerimeterRing(
          h.latitude,
          h.longitude,
          h.estimatedRadiusM,
          h.windDirectionDeg,
          h.windSpeedKmh
        ),
      },
      properties: {
        featureKind: 'critical_zone',
        hotspotId: h.id,
        zoneCode: h.zoneCode,
        severity: h.severity,
        estimatedRadiusM: h.estimatedRadiusM,
        ignitionProbability: h.ignitionProbability,
        detectionReason: h.detectionReason,
      },
    });

    // Centro del foco
    features.push({
      type: 'Feature',
      id: `hotspot-point-${h.id}`,
      geometry: {
        type: 'Point',
        coordinates: [h.longitude, h.latitude],
      },
      properties: {
        featureKind: 'hotspot',
        id: h.id,
        sensorId: h.sensorId,
        zoneCode: h.zoneCode,
        severity: h.severity,
        ignitionProbability: h.ignitionProbability,
        estimatedRadiusM: h.estimatedRadiusM,
        detectionReason: h.detectionReason,
        detectedAt: h.detectedAt,
      },
    });
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}

export async function getAlertsGeoJson() {
  const alerts = await listAlerts();
  const activeAlerts = alerts.filter((a) => a.status !== 'descartado');
  return {
    type: 'FeatureCollection',
    features: activeAlerts.map((a) => ({
      type: 'Feature',
      id: `alert-${a.id}`,
      geometry: {
        type: 'Point',
        coordinates: [a.longitude, a.latitude],
      },
      properties: {
        featureKind: 'alert',
        id: a.id,
        code: a.code,
        source: a.source,
        title: a.title,
        severity: a.severity,
        status: a.status,
        groupedCount: a.groupedCount,
        lastDetectedAt: a.lastDetectedAt,
      },
    })),
  };
}

export async function getIncidentsGeoJson() {
  const incidents = await listIncidents();
  return {
    type: 'FeatureCollection',
    features: incidents.map((inc) => ({
      type: 'Feature',
      id: `incident-${inc.id}`,
      geometry: {
        type: 'Point',
        coordinates: [inc.longitude, inc.latitude],
      },
      properties: {
        featureKind: 'incident',
        id: inc.id,
        code: inc.code,
        title: inc.title,
        zoneName: inc.zoneName,
        severity: inc.severity,
        status: inc.status,
        escalationLevel: inc.escalationLevel,
        activeResourcesCount: inc.activeResourcesCount,
      },
    })),
  };
}

export async function getConsolidatedGeoJsonLayers() {
  const [sensors, hotspots, alerts, incidents] = await Promise.all([
    getSensorsGeoJson(),
    getHotspotsGeoJson(),
    getAlertsGeoJson(),
    getIncidentsGeoJson(),
  ]);

  return {
    generatedAt: new Date().toISOString(),
    format: 'GeoJSON (RFC 7946)',
    layers: {
      sensors,
      hotspots,
      alerts,
      incidents,
    },
  };
}
