import { pool } from '../src/config/db.js';
import { runMigrations } from '../src/db/migrate.js';
import { seedDatabase } from '../src/db/seed.js';

async function main() {
  try {
    const applied = await runMigrations(pool);
    const seedResult = await seedDatabase(pool);
    console.log(
      JSON.stringify(
        {
          ok: true,
          migrationsApplied: applied,
          seed: seedResult,
        },
        null,
        2
      )
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Error inicializando base de datos:', err);
  process.exit(1);
});
