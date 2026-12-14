import { createDbClient, runMigrations } from './client';
import { seedDatabase } from './seed';

async function main() {
  const db = createDbClient();
  try {
    const applied = await runMigrations(db);
    console.log(`Migrations applied (${db.mode}):`, applied.length ? applied : 'none (up to date)');
    await seedDatabase(db);
    console.log('Seed completed cleanly.');
  } finally {
    await db.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}
