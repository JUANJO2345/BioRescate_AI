import bcrypt from 'bcryptjs';
import { pool as defaultPool } from '../config/db.js';
import { env } from '../config/env.js';
import { ROLE_CATALOG, ROLES } from '../config/roles.js';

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

  const passwordHash = await bcrypt.hash(DEFAULT_DEMO_PASSWORD, env.bcryptRounds);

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

  return {
    rolesCount: roleIdByName.size,
    usersCount: SEED_USERS.length,
  };
}
