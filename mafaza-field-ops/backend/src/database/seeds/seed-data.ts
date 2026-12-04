import { DataSource } from 'typeorm';
import { DEFAULT_ROLES, PERMISSIONS } from '../../common/auth/permissions';
import { hashPassword } from '../../modules/auth/password';
import { addDays, localDate } from '../../common/time';

const rect = (w: number, s: number, e: number, n: number) => ({ type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] });

/** Base reference data required in every environment (idempotent). */
export async function seedBase(ds: DataSource) {
  for (const [code, [module, description]] of Object.entries(PERMISSIONS)) {
    await ds.query(`INSERT INTO permissions (code, module, description) VALUES ($1,$2,$3) ON CONFLICT (code) DO UPDATE SET module = EXCLUDED.module, description = EXCLUDED.description`, [code, module, description]);
  }
  for (const [code, r] of Object.entries(DEFAULT_ROLES)) {
    const [role] = await ds.query(
      `INSERT INTO roles (code, name_ar, name_en, is_system) VALUES ($1,$2,$3,true) ON CONFLICT (code) DO UPDATE SET name_ar = EXCLUDED.name_ar RETURNING id, (xmax = 0) AS inserted`,
      [code, r.nameAr, r.nameEn]);
    if (role.inserted || code === 'ADMIN') {
      await ds.query(`INSERT INTO role_permissions (role_id, permission_id) SELECT $1, id FROM permissions WHERE code = ANY($2) ON CONFLICT DO NOTHING`, [role.id, r.permissions]);
    }
  }
  const units = [['KG', 'كيلوجرام', 'Kilogram', true], ['PCS', 'قطعة', 'Piece', false], ['PACK', 'عبوة', 'Pack', false], ['BOX', 'كرتونة', 'Box', false], ['LITER', 'لتر', 'Liter', true]];
  for (const [code, ar, en, dec] of units) {
    await ds.query(`INSERT INTO units (code, name_ar, name_en, allows_decimal, active) VALUES ($1,$2,$3,$4,true) ON CONFLICT (code) DO NOTHING`, [code, ar, en, dec]);
  }
}

/** Creates the first administrator if none exists. */
export async function seedAdmin(ds: DataSource, password: string, username = 'admin') {
  const exists = await ds.query(`SELECT 1 FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id WHERE r.code = 'ADMIN' LIMIT 1`);
  if (exists.length) return null;
  const [u] = await ds.query(
    `INSERT INTO users (employee_id, username, full_name_ar, full_name_en, password_hash, user_type, must_change_password) VALUES ('EMP-0001', $1, 'مدير النظام', 'System Administrator', $2, 'ADMIN', $3) RETURNING id`,
    [username, await hashPassword(password), process.env.NODE_ENV === 'production']);
  await ds.query(`INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = 'ADMIN'`, [u.id]);
  return u.id as string;
}

export const DEMO_PASSWORD = 'Mafaza@2026';

/** Development / demo data only. Never run in production. */
export async function seedDemo(ds: DataSource) {
  if ((await ds.query(`SELECT 1 FROM areas WHERE code = 'CAI-MAADI'`)).length) return;
  const pwd = await hashPassword(DEMO_PASSWORD);
  const user = async (emp: string, username: string, ar: string, en: string, type: string, role: string, supervisorId: string | null = null) => {
    const [u] = await ds.query(`INSERT INTO users (employee_id, username, full_name_ar, full_name_en, password_hash, user_type, supervisor_id, phone)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, [emp, username, ar, en, pwd, type, supervisorId, `+2010${emp.replace(/\D/g, '').padStart(8, '0')}`]);
    await ds.query(`INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = $2`, [u.id, role]);
    return u.id as string;
  };
  const mgmt = await user('EMP-0002', 'manager', 'منى عبد الرحمن', 'Mona Abdelrahman', 'ADMIN', 'MANAGEMENT');
  const sup1 = await user('EMP-0101', 'supervisor1', 'أحمد سامي', 'Ahmed Samy', 'SUPERVISOR', 'SUPERVISOR');
  const sup2 = await user('EMP-0102', 'supervisor2', 'ريم خالد', 'Reem Khaled', 'SUPERVISOR', 'SUPERVISOR');
  void mgmt;

  const areas: Record<string, string> = {};
  const poly = async (code: string, ar: string, en: string, g: object) => {
    const [a] = await ds.query(`INSERT INTO areas (code, name_ar, name_en, area_type, boundary_type, boundary, center) VALUES ($1,$2,$3,'DISTRICT','POLYGON', ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($4),4326)), ST_Centroid(ST_SetSRID(ST_GeomFromGeoJSON($4),4326))) RETURNING id`, [code, ar, en, JSON.stringify(g)]);
    areas[code] = a.id;
  };
  await poly('CAI-MAADI', 'المعادي', 'Maadi', rect(31.235, 29.945, 31.29, 29.985));
  await poly('CAI-NASR', 'مدينة نصر', 'Nasr City', rect(31.3, 30.04, 31.37, 30.08));
  await poly('CAI-HELIO', 'مصر الجديدة', 'Heliopolis', rect(31.31, 30.08, 31.36, 30.12));
  await poly('GIZ-DOKKI', 'الدقي والمهندسين', 'Dokki & Mohandessin', rect(31.19, 30.03, 31.22, 30.065));
  const [alex] = await ds.query(`INSERT INTO areas (code, name_ar, name_en, area_type, boundary_type, boundary, center, radius_m) VALUES ('ALX-CENTER','وسط الإسكندرية','Alexandria Center','CITY','CIRCLE',
      ST_Multi(ST_Buffer(ST_SetSRID(ST_MakePoint(29.9187, 31.2001),4326)::geography, 6000, 'quad_segs=16')::geometry), ST_SetSRID(ST_MakePoint(29.9187, 31.2001),4326), 6000) RETURNING id`);
  areas['ALX-CENTER'] = alex.id;
  await ds.query(`INSERT INTO area_versions (area_id, version, boundary, snapshot, change_reason) SELECT id, 1, boundary, jsonb_build_object('code', code), 'seed' FROM areas`);

  const assign = (userId: string, area: string, role: string) => ds.query(`INSERT INTO area_assignments (area_id, user_id, assignment_role, effective_from) VALUES ($1,$2,$3, now() - interval '30 days')`, [areas[area], userId, role]);
  await assign(sup1, 'CAI-MAADI', 'SUPERVISOR'); await assign(sup1, 'CAI-NASR', 'SUPERVISOR'); await assign(sup1, 'CAI-HELIO', 'SUPERVISOR');
  await assign(sup2, 'GIZ-DOKKI', 'SUPERVISOR'); await assign(sup2, 'ALX-CENTER', 'SUPERVISOR');

  const coords = [
    ['EMP-1001', 'coord1', 'محمد علي', 'Mohamed Ali', 'CAI-MAADI', sup1],
    ['EMP-1002', 'coord2', 'سارة حسن', 'Sara Hassan', 'CAI-NASR', sup1],
    ['EMP-1003', 'coord3', 'يوسف إبراهيم', 'Youssef Ibrahim', 'CAI-HELIO', sup1],
    ['EMP-1004', 'coord4', 'نورهان محمود', 'Nourhan Mahmoud', 'GIZ-DOKKI', sup2],
    ['EMP-1005', 'coord5', 'كريم مصطفى', 'Karim Mostafa', 'ALX-CENTER', sup2],
  ];
  const coordIds: Record<string, string> = {};
  for (const [emp, un, ar, en, area, sup] of coords) {
    const id = await user(emp, un, ar, en, 'COORDINATOR', 'COORDINATOR', sup);
    coordIds[un] = id;
    await assign(id, area, 'COORDINATOR');
    await ds.query(`INSERT INTO devices (user_id, device_uid, platform, model, os_version, app_version, status, authorized_at) VALUES ($1, $2, 'android', 'Samsung Galaxy A54', '14', '1.0.0', 'AUTHORIZED', now())`, [id, `DEMO-DEVICE-${un.toUpperCase()}`]);
    // coord1: extended demo schedule every day so the full workflow can be demonstrated at any time
    const days = un === 'coord1'
      ? [0, 1, 2, 3, 4, 5, 6].map((d) => ({ day: d, start: '00:30', end: '23:30', breaks: [{ start: '13:00', end: '13:30' }] }))
      : [0, 1, 2, 3, 4].map((d) => ({ day: d, start: un === 'coord2' ? '10:00' : '09:00', end: un === 'coord2' ? '18:00' : '17:00', breaks: [{ start: '13:00', end: '13:30' }] }));
    const [s] = await ds.query(`INSERT INTO work_schedules (coordinator_id, area_id, name, status, effective_start, days) VALUES ($1,$2,$3,'ACTIVE', CURRENT_DATE - 30, $4) RETURNING id`,
      [id, areas[area], un === 'coord1' ? 'Demo extended schedule' : 'Standard schedule', JSON.stringify(days)]);
    await ds.query(`INSERT INTO schedule_versions (schedule_id, version, days, effective_start, area_id, status, change_reason) SELECT id, 1, days, effective_start, area_id, status, 'seed' FROM work_schedules WHERE id = $1`, [s.id]);
  }

  const branches: [string, string, string, string, string, number, number][] = [
    ['BR-MAA-01', 'كارفور المعادي', 'Carrefour Maadi', 'Carrefour', 'CAI-MAADI', 29.9602, 31.2569],
    ['BR-MAA-02', 'سبينيس المعادي', 'Spinneys Maadi', 'Spinneys', 'CAI-MAADI', 29.9668, 31.2502],
    ['BR-MAA-03', 'هايبر وان دجلة', 'Hyper One Degla', 'Hyper One', 'CAI-MAADI', 29.9551, 31.2744],
    ['BR-MAA-04', 'أولاد رجب المعادي', 'Awlad Ragab Maadi', 'Awlad Ragab', 'CAI-MAADI', 29.9726, 31.2810],
    ['BR-NAS-01', 'كارفور سيتي ستارز', 'Carrefour City Stars', 'Carrefour', 'CAI-NASR', 30.0731, 31.3456],
    ['BR-NAS-02', 'خير زمان عباس العقاد', 'Kheir Zaman Abbas El Akkad', 'Kheir Zaman', 'CAI-NASR', 30.0571, 31.3402],
    ['BR-NAS-03', 'فتح الله مكرم عبيد', 'Fathalla Makram Ebeid', 'Fathalla', 'CAI-NASR', 30.0601, 31.3455],
    ['BR-HEL-01', 'سبينيس الكوربة', 'Spinneys Korba', 'Spinneys', 'CAI-HELIO', 30.0917, 31.3253],
    ['BR-HEL-02', 'متro ميريلاند', 'Metro Merryland', 'Metro', 'CAI-HELIO', 30.0981, 31.3301],
    ['BR-DOK-01', 'كارفور الدقي', 'Carrefour Dokki', 'Carrefour', 'GIZ-DOKKI', 30.0385, 31.2108],
    ['BR-DOK-02', 'سعودي المهندسين', 'Seoudi Mohandessin', 'Seoudi', 'GIZ-DOKKI', 30.0561, 31.2006],
    ['BR-ALX-01', 'كارفور سيتي سنتر الإسكندرية', 'Carrefour Alex City Center', 'Carrefour', 'ALX-CENTER', 31.1795, 29.9471],
    ['BR-ALX-02', 'كازيون سموحة', 'Kazyon Smouha', 'Kazyon', 'ALX-CENTER', 31.2153, 29.9466],
  ];
  const branchIds: Record<string, string> = {};
  for (const [code, ar, en, chain, area, lat, lng] of branches) {
    const [b] = await ds.query(`INSERT INTO branches (code, name_ar, name_en, chain, address, location, geofence_radius_m, area_id, visit_requirements)
      VALUES ($1,$2,$3,$4,$5, ST_SetSRID(ST_MakePoint($6,$7),4326), 150, $8, '{"minDurationMinutes":20,"frequencyPerWeek":2}') RETURNING id`,
      [code, ar.replace('متro', 'مترو'), en, chain, `${en}, Egypt`, lng, lat, areas[area]]);
    branchIds[code] = b.id;
  }

  const cats: Record<string, string> = {};
  for (const [code, ar, en] of [['RICE', 'أرز', 'Rice'], ['PASTA', 'مكرونة', 'Pasta'], ['OIL', 'زيوت', 'Cooking Oil'], ['SUGAR', 'سكر', 'Sugar'], ['BEANS', 'بقوليات', 'Legumes']]) {
    const [c] = await ds.query(`INSERT INTO product_categories (code, name_ar, name_en) VALUES ($1,$2,$3) RETURNING id`, [code, ar, en]);
    cats[code] = c.id;
  }
  const products: [string, string, string, string, [string, string, string, number][]][] = [
    ['P-RICE-01', 'أرز مفازة مصري', 'Mafaza Egyptian Rice', 'RICE', [['SKU-RICE-1KG', '6221000000011', 'PCS', 1], ['SKU-RICE-5KG', '6221000000012', 'PCS', 5], ['SKU-RICE-BULK', '6221000000013', 'KG', 1]]],
    ['P-RICE-02', 'أرز بسمتي مفازة', 'Mafaza Basmati Rice', 'RICE', [['SKU-BASM-1KG', '6221000000021', 'PCS', 1]]],
    ['P-PASTA-01', 'مكرونة مفازة قلم', 'Mafaza Penne Pasta', 'PASTA', [['SKU-PENNE-400', '6221000000031', 'PCS', 0.4], ['SKU-PENNE-BOX', '6221000000032', 'BOX', 20]]],
    ['P-PASTA-02', 'مكرونة مفازة اسباجتي', 'Mafaza Spaghetti', 'PASTA', [['SKU-SPAG-400', '6221000000041', 'PCS', 0.4]]],
    ['P-OIL-01', 'زيت عباد الشمس مفازة', 'Mafaza Sunflower Oil', 'OIL', [['SKU-OIL-1L', '6221000000051', 'PCS', 1], ['SKU-OIL-PACK6', '6221000000052', 'PACK', 6]]],
    ['P-OIL-02', 'زيت ذرة مفازة', 'Mafaza Corn Oil', 'OIL', [['SKU-CORN-2L', '6221000000061', 'PCS', 2]]],
    ['P-SUGAR-01', 'سكر مفازة أبيض', 'Mafaza White Sugar', 'SUGAR', [['SKU-SUGAR-1KG', '6221000000071', 'PCS', 1], ['SKU-SUGAR-BULK', '6221000000072', 'KG', 1]]],
    ['P-BEANS-01', 'عدس أصفر مفازة', 'Mafaza Yellow Lentils', 'BEANS', [['SKU-LENT-500', '6221000000081', 'PCS', 0.5]]],
    ['P-BEANS-02', 'فول مدمس مفازة', 'Mafaza Fava Beans', 'BEANS', [['SKU-FAVA-400', '6221000000091', 'PCS', 0.4]]],
  ];
  for (const [code, ar, en, cat, skus] of products) {
    const [p] = await ds.query(`INSERT INTO products (code, name_ar, name_en, category_id, brand) VALUES ($1,$2,$3,$4,'Mafaza') RETURNING id`, [code, ar, en, cats[cat]]);
    for (const [sku, bc, unit, pack] of skus) await ds.query(`INSERT INTO skus (product_id, sku_code, barcode, unit_code, pack_size) VALUES ($1,$2,$3,$4,$5)`, [p.id, sku, bc, unit, pack]);
  }

  // Visit plans: today and the next 6 days for each coordinator (branches in their area).
  const plan: Record<string, string[]> = {
    coord1: ['BR-MAA-01', 'BR-MAA-02', 'BR-MAA-03', 'BR-MAA-04'], coord2: ['BR-NAS-01', 'BR-NAS-02', 'BR-NAS-03'],
    coord3: ['BR-HEL-01', 'BR-HEL-02'], coord4: ['BR-DOK-01', 'BR-DOK-02'], coord5: ['BR-ALX-01', 'BR-ALX-02'],
  };
  const today = localDate();
  for (let d = 0; d < 7; d++) {
    const date = addDays(today, d);
    for (const [un, list] of Object.entries(plan)) {
      const [vp] = await ds.query(`INSERT INTO visit_plans (coordinator_id, plan_date, status, notes) VALUES ($1,$2,'PUBLISHED','seed') RETURNING id`, [coordIds[un], date]);
      let order = 1;
      for (const code of list) {
        const start = un === 'coord1' ? `${String(1 + (order - 1) * 5).padStart(2, '0')}:00` : `${String(9 + (order - 1) * 2).padStart(2, '0')}:00`;
        const end = un === 'coord1' ? `${String(Math.min(23, 6 + (order - 1) * 5)).padStart(2, '0')}:00` : `${String(10 + (order - 1) * 2).padStart(2, '0')}:30`;
        await ds.query(`INSERT INTO scheduled_visits (visit_plan_id, coordinator_id, branch_id, scheduled_date, scheduled_start_time, scheduled_end_time, visit_order, expected_duration_min) VALUES ($1,$2,$3,$4,$5,$6,$7,30)`,
          [vp.id, coordIds[un], branchIds[code], date, start, end, order]);
        order++;
      }
    }
  }
  // Company holiday example
  await ds.query(`INSERT INTO schedule_exceptions (coordinator_id, date, type, reason) VALUES (NULL, $1, 'HOLIDAY', 'عيد الميلاد المجيد / Coptic Christmas')`, [`${new Date().getFullYear() + 1}-01-07`]);
}
