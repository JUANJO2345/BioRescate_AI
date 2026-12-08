export const ROLES = Object.freeze({
  ADMIN: 'Administrador',
  COORDINATOR: 'Coordinador',
  ANALYST: 'Analista',
  BRIGADIST: 'Brigadista',
  DRONE_OPERATOR: 'Operador de dron',
  CITIZEN: 'Ciudadano',
});

export const ROLE_CATALOG = [
  {
    name: ROLES.ADMIN,
    description: 'Administración general, usuarios, roles, umbrales y consulta de auditoría.',
    permissions: [
      'users:read',
      'users:write',
      'audit:read',
      'thresholds:read',
      'thresholds:write',
      'sensors:read',
      'sensors:write',
      'incidents:read',
      'incidents:manage',
      'alerts:confirm',
      'reports:manual',
      'map:view',
      'drone:telemetry',
      'analytics:read',
    ],
  },
  {
    name: ROLES.COORDINATOR,
    description: 'Coordinación de emergencias, validación de alertas y gestión de incidentes.',
    permissions: [
      'thresholds:read',
      'sensors:read',
      'incidents:read',
      'incidents:manage',
      'alerts:confirm',
      'reports:manual',
      'map:view',
      'drone:telemetry',
      'analytics:read',
    ],
  },
  {
    name: ROLES.ANALYST,
    description: 'Análisis de métricas ambientales, mapas dinámicos e histórico de incidentes.',
    permissions: [
      'thresholds:read',
      'sensors:read',
      'incidents:read',
      'map:view',
      'analytics:read',
    ],
  },
  {
    name: ROLES.BRIGADIST,
    description: 'Atención en campo, visualización de mapa táctico y reporte manual con fotografía.',
    permissions: [
      'sensors:read',
      'incidents:read',
      'reports:manual',
      'map:view',
    ],
  },
  {
    name: ROLES.DRONE_OPERATOR,
    description: 'Operación aérea, verificación de focos en campo y telemetría de dron.',
    permissions: [
      'sensors:read',
      'incidents:read',
      'reports:manual',
      'map:view',
      'drone:telemetry',
    ],
  },
  {
    name: ROLES.CITIZEN,
    description: 'Reporte ciudadano georreferenciado de posibles incendios con fotografía opcional.',
    permissions: [
      'reports:manual',
      'map:view',
    ],
  },
];

export const ALL_ROLE_NAMES = ROLE_CATALOG.map((r) => r.name);
