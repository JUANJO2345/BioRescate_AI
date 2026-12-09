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

  return {
    rolesCount: roleIdByName.size,
    usersCount: SEED_USERS.length,
  };
}
