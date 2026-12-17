import { pool as defaultPool } from '../config/db.js';
import { ROLE_CATALOG, ROLES } from '../config/roles.js';
import { hashPassword } from '../services/password.service.js';

export const SEED_USERS = [
  {
    fullName: 'Juan Jose Arias (Admin)',
    email: 'admin@biorescate.co',
    role: ROLES.ADMIN,
  },
  {
    fullName: 'Coordinador Emergencias',
    email: 'coordinador@biorescate.co',
    role: ROLES.COORDINATOR,
  },
  {
    fullName: 'Analista Ambiental',
    email: 'analista@biorescate.co',
    role: ROLES.ANALYST,
  },
  {
    fullName: 'Brigadista Paramo',
    email: 'brigadista@biorescate.co',
    role: ROLES.BRIGADIST,
  },
  {
    fullName: 'Operador de Dron',
    email: 'dron@biorescate.co',
    role: ROLES.DRONE_OPERATOR,
  },
  {
    fullName: 'Ciudadano Vigia',
    email: 'ciudadano@biorescate.co',
    role: ROLES.CITIZEN,
  },
];

export const DEFAULT_DEMO_PASSWORD = 'BioRescate2026!';

export async function seedDatabase(dbPool = defaultPool) {
  const roleIdByName = new Map();

  for (const role of ROLE_CATALOG) {
    const { rows } = await dbPool.query(
      `INSERT INTO roles (name, description, permissions)
       VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (name) DO UPDATE
         SET description = EXCLUDED.description,
             permissions = EXCLUDED.permissions
       RETURNING id, name`,
      [role.name, role.description, JSON.stringify(role.permissions)]
    );
    roleIdByName.set(rows[0].name, rows[0].id);
  }

  const passwordHash = await hashPassword(DEFAULT_DEMO_PASSWORD);

  for (const user of SEED_USERS) {
    const roleId = roleIdByName.get(user.role);
    await dbPool.query(
      `INSERT INTO users (full_name, email, password_hash, role_id, is_active)
       VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (email) DO UPDATE
         SET full_name = EXCLUDED.full_name,
             role_id = EXCLUDED.role_id`,
      [user.fullName, user.email, passwordHash, roleId]
    );
  }

  const DEFAULT_THRESHOLDS = [
    {
      zoneCode: 'PARAMO_LOS_NEVADOS',
      zoneName: 'Páramo de Los Nevados - Zona Central',
      season: 'Seca',
      tempWarningC: 20,
      tempCriticalC: 26,
      humidityMinWarningPct: 38,
      humidityMinCriticalPct: 24,
      smokeWarningPpm: 45,
      smokeCriticalPpm: 110,
      predictionIntervalMin: 15,
      alertCooldownSec: 60,
      soundAlertEnabled: true,
      visualAlertEnabled: true,
      isActive: true,
    },
    {
      zoneCode: 'ESTACION_OTUN_SUR',
      zoneName: 'Cuenca Alta Laguna del Otún',
      season: 'Transición',
      tempWarningC: 22,
      tempCriticalC: 28,
      humidityMinWarningPct: 35,
      humidityMinCriticalPct: 20,
      smokeWarningPpm: 55,
      smokeCriticalPpm: 130,
      predictionIntervalMin: 20,
      alertCooldownSec: 90,
      soundAlertEnabled: true,
      visualAlertEnabled: true,
      isActive: true,
    },
  ];

  const adminRes = await dbPool.query(
    "SELECT id FROM users WHERE email = 'admin@biorescate.co' LIMIT 1"
  );
  const adminId = adminRes.rows[0]?.id ?? null;

  const hasThresholds = await dbPool.query(
    "SELECT to_regclass('public.threshold_profiles') IS NOT NULL AS exists"
  );
  if (hasThresholds.rows[0]?.exists) {
    for (const t of DEFAULT_THRESHOLDS) {
      await dbPool.query(
        `INSERT INTO threshold_profiles (
           zone_code, zone_name, season,
           temp_warning_c, temp_critical_c,
           humidity_min_warning_pct, humidity_min_critical_pct,
           smoke_warning_ppm, smoke_critical_ppm,
           prediction_interval_min, alert_cooldown_sec,
           sound_alert_enabled, visual_alert_enabled,
           is_active, updated_by
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT (zone_code) DO NOTHING`,
        [
          t.zoneCode,
          t.zoneName,
          t.season,
          t.tempWarningC,
          t.tempCriticalC,
          t.humidityMinWarningPct,
          t.humidityMinCriticalPct,
          t.smokeWarningPpm,
          t.smokeCriticalPpm,
          t.predictionIntervalMin,
          t.alertCooldownSec,
          t.soundAlertEnabled,
          t.visualAlertEnabled,
          t.isActive,
          adminId,
        ]
      );
    }
  }

  const hasIncidents = await dbPool.query(
    "SELECT to_regclass('public.incidents') IS NOT NULL AS exists"
  );
  if (hasIncidents.rows[0]?.exists) {
    const coordRes = await dbPool.query(
      "SELECT id, full_name FROM users WHERE email = 'coordinador@biorescate.co' LIMIT 1"
    );
    const coordId = coordRes.rows[0]?.id ?? adminId;
    const coordName = coordRes.rows[0]?.full_name ?? 'Coordinador Emergencias';

    const existingInc = await dbPool.query(
      "SELECT id FROM incidents WHERE code = 'INC-2026-001' LIMIT 1"
    );

    if (existingInc.rows.length === 0) {
      const initialResources = [
        {
          id: 'RES-SEED-1',
          type: 'Brigada',
          name: 'Brigada Forestal Los Nevados Alpha',
          status: 'Asignado',
          assignedAt: new Date().toISOString(),
        },
        {
          id: 'RES-SEED-2',
          type: 'Dron',
          name: 'Dron Térmico UAV-02',
          status: 'Asignado',
          assignedAt: new Date().toISOString(),
        },
      ];

      const incInsert = await dbPool.query(
        `INSERT INTO incidents (
           code, title, zone_name, latitude, longitude,
           severity, status, escalation_level, assigned_resources,
           origin_alert_ref, opened_by
         )
         VALUES (
           'INC-2026-001',
           'Foco térmico en ladera occidental Laguna del Otún',
           'Cuenca Alta Laguna del Otún',
           4.782450,
           -75.414820,
           'Alta',
           'En atención',
           2,
           $1::jsonb,
           'ALT-2026-014',
           $2
         )
         RETURNING id`,
        [JSON.stringify(initialResources), coordId]
      );

      const incidentId = incInsert.rows[0].id;
      const seedEntries = [
        ['APERTURA', 'Expediente abierto tras confirmación de foco térmico en campo.', { originAlertRef: 'ALT-2026-014' }],
        ['ALERTA', 'Alerta automática confirmada: temperatura 28.4 °C, humedad 21 % y humo 134 ppm.', { severity: 'Alta' }],
        ['PREDICCION', 'Proyección inicial de propagación hacia sector nororiental en ventana de 15 min.', { windKmh: 18 }],
        ['RUTA', 'Ruta de acceso asignada por sendero El Cisne (tiempo estimado 22 min).', { routeCode: 'RUTA-OTUN-03' }],
        ['RECURSO', 'Asignados Brigada Forestal Los Nevados Alpha y Dron Térmico UAV-02.', { resources: 2 }],
      ];

      for (const [eventType, description, metadata] of seedEntries) {
        await dbPool.query(
          `INSERT INTO incident_logs (incident_id, event_type, description, metadata, author_id, author_name, author_role)
           VALUES ($1, $2, $3, $4::jsonb, $5, $6, 'Coordinador')`,
          [incidentId, eventType, description, JSON.stringify(metadata), coordId, coordName]
        );
      }
    }
  }

  const hasSensors = await dbPool.query(
    "SELECT to_regclass('public.sensors') IS NOT NULL AS exists"
  );
  if (hasSensors.rows[0]?.exists) {
    const DEFAULT_SENSORS = [
      {
        code: 'SEN-NEV-01',
        name: 'Estación Valle de las Tumbas',
        sensorType: 'multivariable',
        zoneCode: 'PARAMO_LOS_NEVADOS',
        latitude: 4.8925,
        longitude: -75.3412,
        elevationM: 4120,
        samplingIntervalSec: 5,
      },
      {
        code: 'SEN-OTUN-02',
        name: 'Sensor Ladera Laguna del Otún',
        sensorType: 'multivariable',
        zoneCode: 'ESTACION_OTUN_SUR',
        latitude: 4.78245,
        longitude: -75.41482,
        elevationM: 3950,
        samplingIntervalSec: 5,
      },
      {
        code: 'SEN-CISNE-03',
        name: 'Nodo Térmico Sector El Cisne',
        sensorType: 'temperatura',
        zoneCode: 'PARAMO_LOS_NEVADOS',
        latitude: 4.8412,
        longitude: -75.3671,
        elevationM: 4050,
        samplingIntervalSec: 5,
      },
      {
        code: 'SEN-RUIZ-04',
        name: 'Estación Humo y Viento Brisas',
        sensorType: 'humo',
        zoneCode: 'PARAMO_LOS_NEVADOS',
        latitude: 4.9186,
        longitude: -75.3315,
        elevationM: 4180,
        samplingIntervalSec: 5,
      },
    ];

    for (const s of DEFAULT_SENSORS) {
      await dbPool.query(
        `INSERT INTO sensors (
           code, name, sensor_type, zone_code, latitude, longitude,
           elevation_m, sampling_interval_sec, is_active, created_by
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE,$9)
         ON CONFLICT (code) DO NOTHING`,
        [
          s.code,
          s.name,
          s.sensorType,
          s.zoneCode,
          s.latitude,
          s.longitude,
          s.elevationM,
          s.samplingIntervalSec,
          adminId,
        ]
      );
    }
  }

  const hasHotspots = await dbPool.query(
    "SELECT to_regclass('public.fire_hotspots') IS NOT NULL AS exists"
  );
  if (hasHotspots.rows[0]?.exists) {
    const existingHotspots = await dbPool.query('SELECT COUNT(*)::int AS cnt FROM fire_hotspots');
    if ((existingHotspots.rows[0]?.cnt || 0) === 0) {
      const otunSensor = await dbPool.query(
        "SELECT id, zone_code, latitude, longitude FROM sensors WHERE code = 'SEN-OTUN-02' LIMIT 1"
      );
      if (otunSensor.rows.length > 0) {
        const s = otunSensor.rows[0];
        const hsRes = await dbPool.query(
          `INSERT INTO fire_hotspots (
             sensor_id, zone_code, latitude, longitude, severity,
             ignition_probability, estimated_radius_m, wind_speed_kmh, wind_direction_deg,
             detection_reason, status
           )
           VALUES ($1,$2,$3,$4,'Alta',0.865,320,18,65,'Superación simultánea de temperatura (28.4 °C), sequedad (21 %) y humo (134 ppm).','activo')
           RETURNING id`,
          [s.id, s.zone_code, s.latitude, s.longitude]
        );
        await dbPool.query(
          `INSERT INTO alerts (
             code, source, sensor_id, hotspot_id, zone_code, title, description,
             latitude, longitude, severity, status, grouped_count, reporter_name
           )
           VALUES (
             'ALT-2026-001', 'AUTOMATICA', $1, $2, $3,
             'Posible foco térmico en Cuenca Alta Laguna del Otún',
             'Detección automática inicial por superación de umbrales críticos.',
             $4, $5, 'Alta', 'pendiente', 1, 'Motor Detección IA'
           )
           ON CONFLICT (code) DO NOTHING`,
          [s.id, hsRes.rows[0].id, s.zone_code, s.latitude, s.longitude]
        );
      }
    }
  }

  return {
    rolesCount: roleIdByName.size,
    usersCount: SEED_USERS.length,
  };
}
