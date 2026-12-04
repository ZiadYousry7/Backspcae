import 'package:flutter/widgets.dart';

/// Arabic is the default language (RTL); English is available from settings / login.
class S {
  final String lang;
  const S(this.lang);
  static S of(BuildContext context) => S(Localizations.localeOf(context).languageCode == 'en' ? 'en' : 'ar');
  bool get isAr => lang == 'ar';
  bool has(String k) => _en.containsKey(k);
  /// Event type (STOCK, VISIT_START, ...) as a readable name.
  String ev(Object? type) => has('ev.$type') ? t('ev.$type') : '$type';
  /// Server result / rejection code as a readable reason; falls back to the server's message (English) or the code.
  String rc(Object? code, [Object? message]) => has('rc.$code') ? t('rc.$code') : (has('$code') ? t('$code') : (message ?? code).toString());
  String t(String k, [Map<String, Object?> vars = const {}]) {
    var s = (lang == 'en' ? _en[k] : _ar[k]) ?? _en[k] ?? k;
    vars.forEach((key, v) => s = s.replaceAll('{$key}', '$v'));
    return s;
  }
  /// Picks nameAr / nameEn (or any `<base>Ar` / `<base>En` pair) from a server row.
  String n(Map? row, [String base = 'name']) {
    if (row == null) return '';
    final ar = row['${base}Ar'], en = row['${base}En'];
    return ((isAr ? (ar ?? en) : ((en == null || en == '') ? ar : en)) ?? '').toString();
  }
}

const _en = <String, String>{
  'netError': 'No connection to the server.', 'loc.SERVICE_DISABLED': 'Location services are off. Turn them on.', 'loc.PERMISSION_DENIED': 'Location permission was denied.',
  'loc.PERMISSION_DENIED_FOREVER': 'Location permission is blocked. Enable it in system settings.', 'loc.TIMEOUT': 'Could not get a GPS fix. Move to an open area and retry.',
  'OFFLINE_AUTH_EXPIRED': 'Offline authorization expired — connect to the internet to continue.', 'SESSION_REQUIRED': 'Start a work session first (requires connection).',
  'PENDING_OTHER_USER': 'Another user has unsynced records on this device. They must sign in and sync first.',
  'today': 'Today', 'cached': 'Data from {t}', 'lastSync': 'Last sync {t}', 'points': '{n} GPS points waiting', 'deviceId': 'Device ID', 'server': 'Server',
  'closedReason': 'Why is the branch closed?', 'notesOptional': 'Notes (optional)', 'confirmLogoutPending': '{n} records are not synced yet. They stay safely on this phone and sync after you sign in again. Sign out?',
  'confirmLogout': 'Sign out? An active work session will be ended.', 'checkLocation': 'Check my location', 'inside': 'Inside branch area', 'outside': 'Outside branch area',
  'window': '{a} – {b}', 'noSku': 'No products found.', 'retake': 'Retake', 'pwRules': 'At least 10 characters with upper and lower case letters, a number and a symbol; must not contain your username.',
  'confirmPassword': 'Confirm new password', 'pwMismatch': 'Passwords do not match', 'pwWeak': 'Password does not meet the rules', 'required': 'Required',
  'startHint': 'Start the visit at the branch to record stock and out-of-stock items.', 'visitDone': 'This visit is finished.', 'localOnly': 'Saved on phone', 'recordedLocally': 'Not yet confirmed by server',
  'privacy': 'Privacy', 'privacyText': 'Location is collected only during an active work session and when you submit a record. It is used for work verification and visible only to your supervisors and management.',
  'deviceApproval': 'Give this device ID to your supervisor for approval:', 'sessionExpires': 'Session ends {t}', 'serverRecords': 'Last 7 days', 'phoneRecords': 'On this phone',
  'tracking': 'Location tracking', 'trackingOn': 'Recording every {s} s', 'trackingOff': 'Not recording', 'mockWarn': 'Mock location detected',
  'app': 'Mafaza Field', 'login': 'Sign in', 'username': 'Username', 'password': 'Password', 'logout': 'Sign out', 'language': 'العربية',
  'gettingLocation': 'Getting your location…', 'locationRequired': 'Location permission is required to work.', 'locationOff': 'Turn on location services.',
  'online': 'Online', 'offline': 'Offline', 'pending': '{n} pending', 'syncNow': 'Sync now', 'synced': 'All data synced', 'syncing': 'Syncing…',
  'session': 'Work session', 'startSession': 'Start work session', 'endSession': 'End work session', 'sessionActive': 'Session active until {t}',
  'noSession': 'No active session. Start a session at your area to begin visits.', 'offlineUntil': 'Offline work allowed until {t}', 'offlineExpired': 'Offline authorization expired — connect to continue.',
  'todayVisits': 'Today\'s visits', 'noVisits': 'No visits scheduled today.', 'visit': 'Visit', 'startVisit': 'Start visit', 'completeVisit': 'Complete visit', 'branchClosed': 'Branch closed',
  'distance': '{m} m from branch (geofence {g} m)', 'stock': 'Stock', 'oos': 'Out of stock', 'quantity': 'Quantity', 'unit': 'Unit', 'reason': 'Reason', 'oosType': 'Type', 'notes': 'Notes',
  'photo': 'Photo', 'takePhoto': 'Take photo', 'photoRequired': 'A photo is required for out-of-stock records.', 'submit': 'Submit', 'cancel': 'Cancel', 'save': 'Save', 'search': 'Search SKU / barcode',
  'accepted': 'Accepted', 'rejected': 'Rejected', 'review': 'Under review', 'queued': 'Saved offline — will sync automatically', 'duplicate': 'Already recorded',
  'history': 'My records', 'settings': 'Settings', 'summary': 'Today', 'planned': 'Planned', 'completed': 'Completed', 'records': 'Records',
  'changePassword': 'Change password', 'currentPassword': 'Current password', 'newPassword': 'New password', 'mustChange': 'You must change your temporary password.',
  'confirmEnd': 'End the work session? Location tracking will stop.', 'yes': 'Yes', 'no': 'No', 'retry': 'Retry', 'error': 'Error', 'device': 'Device', 'version': 'Version',
  'trackingNote': 'Your location is recorded every {s} seconds only while a work session is active.', 'negative': 'Quantity cannot be negative', 'decimal': 'This unit does not allow decimals',
  'localPending': 'Waiting to sync', 'refresh': 'Refresh', 'mock': 'Mock location detected — submissions will be reviewed.', 'accuracy': 'GPS accuracy ±{m} m',
  'st.PLANNED': 'Planned', 'st.IN_PROGRESS': 'In progress', 'st.COMPLETED': 'Completed', 'st.MISSED': 'Missed', 'st.BRANCH_CLOSED': 'Branch closed',
  'st.ACCEPTED': 'Accepted', 'st.REJECTED': 'Rejected', 'st.REQUIRES_REVIEW': 'Under review', 'st.DUPLICATE': 'Duplicate', 'st.PENDING': 'Pending sync',
  'r.NOT_AVAILABLE': 'Not available', 'r.EMPTY_SHELF': 'Empty shelf', 'r.WAREHOUSE_SHORTAGE': 'Warehouse shortage', 'r.DELIVERY_DELAY': 'Delivery delay', 'r.PRODUCT_DISCONTINUED': 'Discontinued', 'r.NOT_LISTED': 'Not listed', 'r.OTHER': 'Other',
  'o.ZERO_PHYSICAL_STOCK': 'Zero physical stock', 'o.NOT_AVAILABLE_FOR_SALE': 'Not available for sale', 'o.NOT_LISTED': 'Not listed at branch',
  'ev.STOCK': 'Stock count',
  'ev.OOS': 'Out of stock',
  'ev.VISIT_START': 'Visit started',
  'ev.VISIT_COMPLETE': 'Visit completed',
  'ev.BRANCH_CLOSED': 'Branch closed',
  'rc.DUPLICATE': 'Already received',
  'rc.NOT_PROCESSED': 'Not processed yet',
  'rc.ATTACHMENT_PENDING': 'Waiting for the photo upload',
  'rc.PHOTO_REQUIRED': 'Photo is required',
  'rc.CHAIN_BROKEN': 'Offline record chain broken',
  'rc.CHAIN_GAP': 'Offline records missing in sequence',
  'rc.CHAIN_REPLAY_OR_FORK': 'Record replayed or forked',
  'rc.HASH_MISMATCH': 'Record was altered',
  'rc.SIGNATURE_INVALID': 'Invalid signature',
  'rc.OUTSIDE_OFFLINE_AUTHORIZATION': 'Outside the offline window',
  'rc.NOT_FOUND': 'Not found',
  'rc.CONFLICT': 'Conflicts with an existing record',
  'rc.VALIDATION_FAILED': 'Invalid data',
  'rc.LOCATION_REQUIRED': 'Location is required',
  'rc.SERVER_ERROR': 'Server error, will retry',
  'rc.DEVICE_NOT_AUTHORIZED': 'Device not authorized',
  'rc.CLIENT_NOT_ALLOWED': 'Not allowed from this app',
};
const _ar = <String, String>{
  'netError': 'لا يوجد اتصال بالخادم.', 'loc.SERVICE_DISABLED': 'خدمات الموقع متوقفة. قم بتشغيلها.', 'loc.PERMISSION_DENIED': 'تم رفض إذن الموقع.',
  'loc.PERMISSION_DENIED_FOREVER': 'إذن الموقع محظور. فعّله من إعدادات النظام.', 'loc.TIMEOUT': 'تعذر تحديد الموقع. انتقل إلى مكان مفتوح وأعد المحاولة.',
  'OFFLINE_AUTH_EXPIRED': 'انتهت صلاحية العمل دون اتصال — اتصل بالإنترنت للمتابعة.', 'SESSION_REQUIRED': 'ابدأ جلسة العمل أولاً (يتطلب اتصالاً).',
  'PENDING_OTHER_USER': 'يوجد مستخدم آخر لديه سجلات غير مُزامنة على هذا الجهاز. يجب أن يسجل دخوله ويُزامن أولاً.',
  'today': 'اليوم', 'cached': 'بيانات من {t}', 'lastSync': 'آخر مزامنة {t}', 'points': '{n} نقطة موقع بانتظار الإرسال', 'deviceId': 'معرّف الجهاز', 'server': 'الخادم',
  'closedReason': 'ما سبب إغلاق الفرع؟', 'notesOptional': 'ملاحظات (اختياري)', 'confirmLogoutPending': 'يوجد {n} سجل غير مُزامن. ستبقى محفوظة بأمان على الهاتف وتُزامن بعد تسجيل الدخول مجدداً. تسجيل الخروج؟',
  'confirmLogout': 'تسجيل الخروج؟ سيتم إنهاء جلسة العمل النشطة.', 'checkLocation': 'تحقق من موقعي', 'inside': 'داخل نطاق الفرع', 'outside': 'خارج نطاق الفرع',
  'window': '{a} – {b}', 'noSku': 'لا توجد منتجات.', 'retake': 'إعادة الالتقاط', 'pwRules': '10 أحرف على الأقل تشمل حرفاً كبيراً وصغيراً ورقماً ورمزاً، ولا تحتوي اسم المستخدم.',
  'confirmPassword': 'تأكيد كلمة المرور الجديدة', 'pwMismatch': 'كلمتا المرور غير متطابقتين', 'pwWeak': 'كلمة المرور لا تستوفي الشروط', 'required': 'مطلوب',
  'startHint': 'ابدأ الزيارة داخل الفرع لتسجيل المخزون وعدم التوفر.', 'visitDone': 'تم إنهاء هذه الزيارة.', 'localOnly': 'محفوظ على الهاتف', 'recordedLocally': 'لم يؤكده الخادم بعد',
  'privacy': 'الخصوصية', 'privacyText': 'يتم جمع الموقع فقط أثناء جلسة العمل النشطة وعند إرسال أي سجل، ويُستخدم للتحقق من العمل ولا يراه إلا المشرفون والإدارة.',
  'deviceApproval': 'أعطِ معرّف الجهاز هذا لمشرفك للموافقة عليه:', 'sessionExpires': 'تنتهي الجلسة {t}', 'serverRecords': 'آخر 7 أيام', 'phoneRecords': 'على هذا الهاتف',
  'tracking': 'تتبع الموقع', 'trackingOn': 'التسجيل كل {s} ثانية', 'trackingOff': 'لا يتم التسجيل', 'mockWarn': 'تم اكتشاف موقع وهمي',
  'app': 'مفازة الميدانية', 'login': 'تسجيل الدخول', 'username': 'اسم المستخدم', 'password': 'كلمة المرور', 'logout': 'تسجيل الخروج', 'language': 'English',
  'gettingLocation': 'جارٍ تحديد موقعك…', 'locationRequired': 'يجب السماح بالوصول إلى الموقع للعمل.', 'locationOff': 'قم بتشغيل خدمات الموقع.',
  'online': 'متصل', 'offline': 'غير متصل', 'pending': '{n} بانتظار المزامنة', 'syncNow': 'مزامنة الآن', 'synced': 'تمت مزامنة كل البيانات', 'syncing': 'جارٍ المزامنة…',
  'session': 'جلسة العمل', 'startSession': 'بدء جلسة العمل', 'endSession': 'إنهاء جلسة العمل', 'sessionActive': 'الجلسة نشطة حتى {t}',
  'noSession': 'لا توجد جلسة نشطة. ابدأ الجلسة داخل منطقتك لبدء الزيارات.', 'offlineUntil': 'مسموح بالعمل دون اتصال حتى {t}', 'offlineExpired': 'انتهت صلاحية العمل دون اتصال — اتصل بالإنترنت للمتابعة.',
  'todayVisits': 'زيارات اليوم', 'noVisits': 'لا توجد زيارات مجدولة اليوم.', 'visit': 'زيارة', 'startVisit': 'بدء الزيارة', 'completeVisit': 'إنهاء الزيارة', 'branchClosed': 'الفرع مغلق',
  'distance': 'على بعد {m} م من الفرع (النطاق {g} م)', 'stock': 'المخزون', 'oos': 'عدم توفر', 'quantity': 'الكمية', 'unit': 'الوحدة', 'reason': 'السبب', 'oosType': 'النوع', 'notes': 'ملاحظات',
  'photo': 'صورة', 'takePhoto': 'التقاط صورة', 'photoRequired': 'الصورة إلزامية لتسجيل عدم التوفر.', 'submit': 'إرسال', 'cancel': 'إلغاء', 'save': 'حفظ', 'search': 'ابحث بالصنف / الباركود',
  'accepted': 'تم القبول', 'rejected': 'مرفوض', 'review': 'قيد المراجعة', 'queued': 'تم الحفظ دون اتصال — ستتم المزامنة تلقائياً', 'duplicate': 'مسجل مسبقاً',
  'history': 'سجلاتي', 'settings': 'الإعدادات', 'summary': 'اليوم', 'planned': 'مخطط', 'completed': 'مكتمل', 'records': 'السجلات',
  'changePassword': 'تغيير كلمة المرور', 'currentPassword': 'كلمة المرور الحالية', 'newPassword': 'كلمة المرور الجديدة', 'mustChange': 'يجب تغيير كلمة المرور المؤقتة.',
  'confirmEnd': 'إنهاء جلسة العمل؟ سيتوقف تتبع الموقع.', 'yes': 'نعم', 'no': 'لا', 'retry': 'إعادة المحاولة', 'error': 'خطأ', 'device': 'الجهاز', 'version': 'الإصدار',
  'trackingNote': 'يتم تسجيل موقعك كل {s} ثانية فقط أثناء جلسة العمل النشطة.', 'negative': 'لا يمكن أن تكون الكمية سالبة', 'decimal': 'هذه الوحدة لا تقبل الكسور',
  'localPending': 'بانتظار المزامنة', 'refresh': 'تحديث', 'mock': 'تم اكتشاف موقع وهمي — ستخضع العمليات للمراجعة.', 'accuracy': 'دقة الموقع ±{m} م',
  'st.PLANNED': 'مخطط', 'st.IN_PROGRESS': 'جارية', 'st.COMPLETED': 'مكتملة', 'st.MISSED': 'فائتة', 'st.BRANCH_CLOSED': 'الفرع مغلق',
  'st.ACCEPTED': 'مقبول', 'st.REJECTED': 'مرفوض', 'st.REQUIRES_REVIEW': 'قيد المراجعة', 'st.DUPLICATE': 'مكرر', 'st.PENDING': 'بانتظار المزامنة',
  'r.NOT_AVAILABLE': 'غير متوفر', 'r.EMPTY_SHELF': 'رف فارغ', 'r.WAREHOUSE_SHORTAGE': 'نقص في المخزن', 'r.DELIVERY_DELAY': 'تأخر التوريد', 'r.PRODUCT_DISCONTINUED': 'منتج متوقف', 'r.NOT_LISTED': 'غير مُدرج', 'r.OTHER': 'أخرى',
  'o.ZERO_PHYSICAL_STOCK': 'رصيد فعلي صفر', 'o.NOT_AVAILABLE_FOR_SALE': 'غير متاح للبيع', 'o.NOT_LISTED': 'غير مُدرج بالفرع',
  'ev.STOCK': 'جرد مخزون',
  'ev.OOS': 'عدم توفر',
  'ev.VISIT_START': 'بدء زيارة',
  'ev.VISIT_COMPLETE': 'إنهاء زيارة',
  'ev.BRANCH_CLOSED': 'الفرع مغلق',
  'rc.DUPLICATE': 'تم استلامه مسبقاً',
  'rc.NOT_PROCESSED': 'لم تتم معالجته بعد',
  'rc.ATTACHMENT_PENDING': 'بانتظار رفع الصورة',
  'rc.PHOTO_REQUIRED': 'الصورة مطلوبة',
  'rc.CHAIN_BROKEN': 'انقطاع في سلسلة السجلات',
  'rc.CHAIN_GAP': 'سجلات مفقودة في التسلسل',
  'rc.CHAIN_REPLAY_OR_FORK': 'سجل مكرر أو متفرع',
  'rc.HASH_MISMATCH': 'تم تعديل السجل',
  'rc.SIGNATURE_INVALID': 'توقيع غير صالح',
  'rc.OUTSIDE_OFFLINE_AUTHORIZATION': 'خارج فترة العمل دون اتصال',
  'rc.NOT_FOUND': 'غير موجود',
  'rc.CONFLICT': 'يتعارض مع سجل موجود',
  'rc.VALIDATION_FAILED': 'بيانات غير صالحة',
  'rc.LOCATION_REQUIRED': 'الموقع مطلوب',
  'rc.SERVER_ERROR': 'خطأ في الخادم، ستتم إعادة المحاولة',
  'rc.DEVICE_NOT_AUTHORIZED': 'الجهاز غير معتمد',
  'rc.CLIENT_NOT_ALLOWED': 'غير مسموح من هذا التطبيق',
};
