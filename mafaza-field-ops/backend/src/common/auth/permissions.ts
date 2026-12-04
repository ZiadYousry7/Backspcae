/** Granular permission catalogue. Roles are just named bundles of these permissions. */
export const PERMISSIONS = {
  'users.view': ['users', 'View users and coordinators'],
  'users.create': ['users', 'Create users'],
  'users.update': ['users', 'Update users, reset passwords, assign area / supervisor'],
  'users.disable': ['users', 'Disable / enable user accounts'],
  'roles.manage': ['users', 'Manage roles and the permission matrix'],
  'areas.view': ['areas', 'View areas'],
  'areas.manage': ['areas', 'Create / edit areas, boundaries and assignments'],
  'branches.view': ['branches', 'View branches'],
  'branches.manage': ['branches', 'Create / edit / import branches'],
  'products.view': ['products', 'View products & SKUs'],
  'products.manage': ['products', 'Manage products, categories, SKUs, units'],
  'schedules.view': ['schedules', 'View work schedules'],
  'schedules.manage': ['schedules', 'Manage individual work schedules and holidays'],
  'visits.view': ['visits', 'View visit plans and visits'],
  'visits.manage': ['visits', 'Create / reschedule visit plans and record exceptions'],
  'stock.view': ['inventory', 'View stock transactions'],
  'stock.create': ['inventory', 'Submit stock transactions (mobile)'],
  'stock.correct': ['inventory', 'Create correction records for stock / OOS'],
  'oos.view': ['inventory', 'View OOS records and photo evidence'],
  'oos.create': ['inventory', 'Submit OOS records (mobile)'],
  'reviews.manage': ['inventory', 'Flag records, review quarantined / suspicious items'],
  'comments.create': ['inventory', 'Add comments on records'],
  'tracking.view': ['tracking', 'View live coordinator locations'],
  'tracking.history': ['tracking', 'View historical location / route playback'],
  'reports.view': ['reports', 'View dashboards and reports'],
  'reports.export': ['reports', 'Export reports (Excel / CSV / PDF)'],
  'audit.view': ['audit', 'View audit logs'],
  'devices.manage': ['devices', 'Authorize / revoke devices, device change requests'],
  'settings.manage': ['settings', 'Configure system settings'],
  'alerts.view': ['alerts', 'View alerts'],
  'alerts.manage': ['alerts', 'Acknowledge / resolve alerts'],
  'scope.all': ['scope', 'Access all coordinators (otherwise limited to own team)'],
  'mobile.access': ['access', 'Use the coordinator mobile application'],
  'web.access': ['access', 'Use the management web portal'],
} as const satisfies Record<string, readonly [string, string]>;

export type PermissionCode = keyof typeof PERMISSIONS;
const ALL = Object.keys(PERMISSIONS) as PermissionCode[];

export const DEFAULT_ROLES: Record<string, { nameAr: string; nameEn: string; permissions: PermissionCode[] }> = {
  ADMIN: { nameAr: 'مدير النظام', nameEn: 'System Administrator', permissions: ALL.filter((p) => !['mobile.access', 'stock.create', 'oos.create'].includes(p)) },
  MANAGEMENT: {
    nameAr: 'الإدارة', nameEn: 'Management',
    permissions: ['web.access', 'scope.all', 'users.view', 'areas.view', 'branches.view', 'products.view', 'schedules.view', 'schedules.manage',
      'visits.view', 'visits.manage', 'stock.view', 'oos.view', 'stock.correct', 'reviews.manage', 'comments.create', 'tracking.view', 'tracking.history',
      'reports.view', 'reports.export', 'alerts.view', 'alerts.manage', 'audit.view'],
  },
  SUPERVISOR: {
    nameAr: 'مشرف', nameEn: 'Supervisor',
    permissions: ['web.access', 'users.view', 'areas.view', 'branches.view', 'products.view', 'schedules.view', 'visits.view', 'stock.view', 'oos.view',
      'reviews.manage', 'comments.create', 'tracking.view', 'reports.view', 'reports.export', 'alerts.view', 'alerts.manage'],
  },
  COORDINATOR: { nameAr: 'منسق ميداني', nameEn: 'Field Coordinator', permissions: ['mobile.access', 'stock.create', 'oos.create'] },
};
