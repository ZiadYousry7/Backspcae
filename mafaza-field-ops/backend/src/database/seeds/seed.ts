import dataSource from '../data-source';
import { DEMO_PASSWORD, seedAdmin, seedBase, seedDemo } from './seed-data';

/**
 * Usage:
 *   npm run seed            -> base reference data + first admin (+ demo data outside production)
 *   SEED_DEMO=false npm run seed  -> skip demo data
 * Production: set SEED_ADMIN_PASSWORD (admin must change it at first login). Demo data is never seeded in production.
 */
async function main() {
  await dataSource.initialize();
  await seedBase(dataSource);
  const prod = process.env.NODE_ENV === 'production';
  const adminPwd = process.env.SEED_ADMIN_PASSWORD ?? (prod ? undefined : DEMO_PASSWORD);
  if (!adminPwd) throw new Error('SEED_ADMIN_PASSWORD is required in production');
  const admin = await seedAdmin(dataSource, adminPwd);
  if (admin) console.log('Created initial admin user "admin"');
  if (!prod && process.env.SEED_DEMO !== 'false') {
    await seedDemo(dataSource);
    console.log(`Demo data ready. Users: admin, manager, supervisor1, supervisor2, coord1..coord5 (password: ${DEMO_PASSWORD})`);
  }
  await dataSource.destroy();
}
main().catch((e) => { console.error(e); process.exit(1); });
