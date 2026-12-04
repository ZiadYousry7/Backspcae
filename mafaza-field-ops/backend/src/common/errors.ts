import { HttpException, HttpStatus } from '@nestjs/common';

/** Stable machine-readable error codes with bilingual messages. */
export const ERRORS = {
  VALIDATION_FAILED: [400, 'Validation failed', 'البيانات المدخلة غير صحيحة'],
  INVALID_CREDENTIALS: [401, 'Invalid username or password', 'اسم المستخدم أو كلمة المرور غير صحيحة'],
  ACCOUNT_LOCKED: [423, 'Account temporarily locked due to failed attempts', 'الحساب مقفل مؤقتاً بسبب محاولات دخول فاشلة'],
  ACCOUNT_DISABLED: [403, 'Account is disabled', 'الحساب موقوف'],
  UNAUTHENTICATED: [401, 'Authentication required', 'يجب تسجيل الدخول'],
  TOKEN_INVALID: [401, 'Invalid or expired token', 'رمز الدخول غير صالح أو منتهي'],
  TOKEN_REUSED: [401, 'Refresh token reuse detected; all sessions revoked', 'تم اكتشاف إعادة استخدام رمز التجديد وتم إلغاء الجلسات'],
  PASSWORD_CHANGE_REQUIRED: [403, 'You must change your temporary password first', 'يجب تغيير كلمة المرور المؤقتة أولاً'],
  FORBIDDEN: [403, 'You do not have permission for this action', 'ليس لديك صلاحية لتنفيذ هذا الإجراء'],
  CLIENT_NOT_ALLOWED: [403, 'This account cannot use this application', 'هذا الحساب غير مسموح له باستخدام هذا التطبيق'],
  DEVICE_REQUIRED: [400, 'Device information is required', 'بيانات الجهاز مطلوبة'],
  DEVICE_PENDING_APPROVAL: [403, 'Device registration is pending administrator approval', 'تسجيل الجهاز بانتظار موافقة الإدارة'],
  DEVICE_NOT_AUTHORIZED: [403, 'This device is not authorized for your account', 'هذا الجهاز غير مصرح له بحسابك'],
  DEVICE_REVOKED: [403, 'This device has been revoked', 'تم إلغاء تصريح هذا الجهاز'],
  LOCATION_REQUIRED: [400, 'Current GPS location is required', 'الموقع الحالي مطلوب'],
  LOCATION_ACCURACY_TOO_LOW: [422, 'GPS accuracy is too low; move to an open area and retry', 'دقة الموقع ضعيفة، حاول في مكان مفتوح'],
  OUTSIDE_ASSIGNED_AREA: [403, 'You are outside your assigned area', 'أنت خارج المنطقة المخصصة لك'],
  NO_AREA_ASSIGNED: [403, 'No area is assigned to your account', 'لا توجد منطقة مخصصة لحسابك'],
  LOCATION_RISK_RESTRICTED: [403, 'Location could not be trusted (security check failed)', 'تعذر التحقق من الموقع (فشل الفحص الأمني)'],
  OUTSIDE_WORKING_HOURS: [403, 'Outside your scheduled working hours', 'خارج مواعيد العمل المحددة لك'],
  NO_ACTIVE_SCHEDULE: [403, 'No active work schedule', 'لا يوجد جدول عمل فعال'],
  SESSION_REQUIRED: [403, 'An active work session is required', 'يجب بدء جلسة عمل'],
  SESSION_ALREADY_ACTIVE: [409, 'A work session is already active', 'توجد جلسة عمل نشطة بالفعل'],
  SESSION_NOT_ACTIVE: [409, 'Work session is not active', 'جلسة العمل غير نشطة'],
  VISIT_NOT_FOUND: [404, 'Scheduled visit not found', 'الزيارة غير موجودة'],
  VISIT_NOT_SCHEDULED_TODAY: [403, 'This visit is not scheduled for today', 'هذه الزيارة غير مجدولة اليوم'],
  VISIT_NOT_STARTABLE: [409, 'Visit cannot be started in its current status', 'لا يمكن بدء الزيارة في حالتها الحالية'],
  VISIT_ORDER_ENFORCED: [409, 'Complete previous visits first', 'يجب إكمال الزيارات السابقة أولاً'],
  ANOTHER_VISIT_IN_PROGRESS: [409, 'Another visit is in progress', 'توجد زيارة أخرى قيد التنفيذ'],
  VISIT_NOT_IN_PROGRESS: [409, 'Visit is not in progress', 'الزيارة ليست قيد التنفيذ'],
  OUTSIDE_BRANCH_GEOFENCE: [403, 'You are not at the branch location', 'أنت لست في موقع الفرع'],
  BRANCH_NOT_AUTHORIZED: [403, 'Branch is not authorized for you', 'الفرع غير مصرح لك'],
  SKU_INACTIVE: [422, 'SKU is not active', 'الصنف غير فعال'],
  UNIT_MISMATCH: [422, 'Unit does not match the product configuration', 'الوحدة لا تطابق إعدادات المنتج'],
  NEGATIVE_QUANTITY: [422, 'Quantity cannot be negative', 'الكمية لا يمكن أن تكون سالبة'],
  DECIMAL_NOT_ALLOWED: [422, 'This unit does not accept decimal quantities', 'هذه الوحدة لا تقبل كسور'],
  PHOTO_REQUIRED: [422, 'A photo is mandatory for Out-of-Stock', 'الصورة إلزامية لتسجيل عدم التوفر'],
  ATTACHMENT_INVALID: [422, 'Attachment is missing or invalid', 'المرفق غير موجود أو غير صالح'],
  CHECKSUM_MISMATCH: [422, 'File checksum mismatch', 'بصمة الملف غير مطابقة'],
  FILE_TYPE_NOT_ALLOWED: [415, 'File type not allowed', 'نوع الملف غير مسموح'],
  FILE_TOO_LARGE: [413, 'File too large', 'حجم الملف كبير'],
  OOS_TYPE_MISMATCH: [422, 'OOS type does not match the reason', 'نوع عدم التوفر لا يطابق السبب'],
  NOT_FOUND: [404, 'Resource not found', 'العنصر غير موجود'],
  CONFLICT: [409, 'Conflict with existing data', 'تعارض مع بيانات موجودة'],
  SCHEDULE_CONFLICT: [409, 'Schedule conflicts with an existing schedule', 'الجدول يتعارض مع جدول موجود'],
  DUPLICATE_ASSIGNMENT: [409, 'Duplicate assignment', 'تعيين مكرر'],
  IMMUTABLE_RECORD: [409, 'Accepted records cannot be modified; create a correction', 'لا يمكن تعديل السجلات المقبولة، استخدم التصحيح'],
  OFFLINE_AUTH_EXPIRED: [403, 'Offline authorization expired', 'انتهت صلاحية العمل دون اتصال'],
  RATE_LIMITED: [429, 'Too many requests', 'طلبات كثيرة، حاول لاحقاً'],
  INTERNAL: [500, 'Unexpected server error', 'خطأ غير متوقع في الخادم'],
} as const satisfies Record<string, readonly [number, string, string]>;

export type ErrorCode = keyof typeof ERRORS;

export class AppException extends HttpException {
  constructor(public readonly code: ErrorCode, public readonly details?: unknown, messageOverride?: string) {
    const [status, en, ar] = ERRORS[code];
    super({ code, message: messageOverride ?? en, messageAr: ar, details }, status as HttpStatus);
  }
}
