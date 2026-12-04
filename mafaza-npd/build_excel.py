# -*- coding: utf-8 -*-
"""
مولّد نظام متابعة المنتجات الجديدة — مفازا للأغذية
ملف واحد فيه:
  1) "المتابعة": جدول واحد، صف لكل منتج، فيه كل التفاصيل (إدخال + معادلات).
  2) "الإدارة العليا": المنتج + 7 مراحل، كل مرحلة: تم بتاريخ إيه، أو متوقع/متأخر بتاريخ إيه.
  3) 7 تابات مراحل: المنتج بيظهر في تاب مرحلته الحالية ويتنقل لوحده للي بعدها لما تخلص، ومعاه كل بيانات المرحلة.
  4) "الإعدادات": الربع، الطاقة X، المدد، الأوزان، القوائم.
تشغيل:  python3 build_excel.py
"""
import datetime as dt, json
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, Protection
from openpyxl.utils import get_column_letter, column_index_from_string
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from openpyxl.workbook.defined_name import DefinedName

OUT = "مفازا_المنتجات_الجديدة_تفصيلي.xlsx"
PASSWORD = None  # الحماية من غير باسورد: Review > Unprotect Sheet
FIRST, LAST = 5, 104          # 100 منتج

# ---------------------------------------------------------------- styles
F_HEAD = PatternFill("solid", fgColor="1F4E3D")
F_SEC = PatternFill("solid", fgColor="B7D3C6")
F_IN = PatternFill("solid", fgColor="DDEBF7")      # إدخال
F_FX = PatternFill("solid", fgColor="F2F2F2")      # معادلات
F_TITLE = PatternFill("solid", fgColor="0F2E24")
WHITE_B = Font(name="Arial", bold=True, color="FFFFFF", size=10)
BOLD = Font(name="Arial", bold=True, size=10)
NORM = Font(name="Arial", size=10)
thin = Side(style="thin", color="BFBFBF")
BORDER = Border(left=thin, right=thin, top=thin, bottom=thin)
CENTER = Alignment(horizontal="center", vertical="center", wrap_text=True)
RIGHT = Alignment(horizontal="right", vertical="center", wrap_text=True)
RED = dict(fill=PatternFill("solid", fgColor="FFC7CE"), font=Font(color="9C0006", bold=True))
YEL = dict(fill=PatternFill("solid", fgColor="FFEB9C"), font=Font(color="9C5700", bold=True))
GRN = dict(fill=PatternFill("solid", fgColor="C6EFCE"), font=Font(color="006100", bold=True))
ORG = dict(fill=PatternFill("solid", fgColor="FCE4D6"), font=Font(color="833C0B", bold=True))
PUR = dict(fill=PatternFill("solid", fgColor="E4DFEC"), font=Font(color="5B2C83", bold=True))
FMT = {"date": "dd/mm/yyyy", "pct": "0%", "money": "#,##0.00", "num": "#,##0", "dec": "0.00", "text": "@", None: "General"}

# ---------------------------------------------------------------- lists
T_PLAN, T_CUST, T_CEO, T_CUSTX = "مخطط", "طلب عميل F02 (ضمن الطاقة)", "غير مخطط - طلب الرئيس التنفيذي", "طلب عميل F02 - مكان غير مخطط"
LISTS = {
    "L_TYPES": [T_PLAN, T_CUST, T_CEO, T_CUSTX],
    "L_CATS": ["ألبان", "لحوم مصنعة", "دواجن", "زيتون"],
    "L_YESNO": ["نعم", "لا"],
    "L_APPR": ["موافق", "مرفوض", "معلق"],
    "L_STAGES": ["لم يبدأ", "Research", "Prototype", "Test (Analysis)", "Trial", "Approved", "Launch", "فشل", "متوقف"],
    "L_NEWEX": ["جديد", "موجود"],
    "L_CHECK": ["تم", "لم يتم", "لا ينطبق"],
    "L_CHANNELS": ["تجزئة حديثة", "تجارة تقليدية", "HoReCa", "عميل خاص B2B", "تصدير", "أونلاين"],
    "L_DECISION": ["استمرار", "تعديل", "إيقاف"],
    "L_OPEN": ["مفتوح", "مغلق"],
    "L_MONTHS": ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
    "L_QNUM": [1, 2, 3, 4],
}
ELEMENTS = [("st", "استيكر", 30), ("bd", "باند / شرنك", 30), ("cp", "كوبايات", 90), ("ct", "كرتونة خارجية", 20),
            ("vc", "فاكيوم", 0), ("jr", "برطمانات", 0), ("ot", "عنصر آخر", 0)]
CHECKLIST = ["Approved BOM", "التكلفة النهائية", "التسعير النهائي", "التصميم", "خطة التسويق", "خطة المشتريات والإنتاج",
             "Batch Card و SOPs", "مواصفات الخامات والمنتج", "التراخيص والبيانات القانونية", "خطة البيع والتوزيع"]
MAIN, MGMT, SET = "المتابعة", "الإدارة العليا", "الإعدادات"
PM, PS = "'%s'!" % MAIN, "'%s'!" % SET


def C(key, head, sec, kind="in", w=12, fmt=None, dv=None, f=None):
    return dict(key=key, head=head, sec=sec, kind=kind, w=w, fmt=fmt, dv=dv, f=f)


# ================================================================ الجدول الواحد
S_BAS, S_BRF, S_F02, S_ECO, S_MR = "1) بيانات أساسية", "2) البريف", "3) بيانات العميل (F02)", "4) الاقتصاديات", "5) الماركت ريسيرش"
S_APP, S_RND, S_TST, S_CST, S_CHK = "6) تسليم واعتماد البريف", "7) R&D والتجارب", "8) التذوق", "9) التكلفة", "10) تشيك ليست الاعتماد"
S_DES, S_PKG, S_LAU, S_EVA, S_WK = "11) التصميم", "12) سلسلة التغليف", "13) الإطلاق", "14) تقييم ما بعد الإطلاق", "15) آخر تحديث أسبوعي"
S_MS, S_HLP = "16) ملخص المراحل (بيغذي شيت الإدارة العليا)", "مساعدات (لا تعدّل)"
ap4 = [("s_sales", "المبيعات"), ("s_mkt", "التسويق"), ("s_ops", "التشغيل (م/محمد نوفل)"), ("s_mgmt", "الإدارة العليا (عمر حجازي)")]
QL = lambda rng: 'IFERROR(INDEX(%s,MATCH({quarter}{r},Q_LABELS,0)),"")' % rng

COLS = [
    C("code", "كود البريف", S_BAS, w=15), C("name", "اسم المنتج", S_BAS, w=28),
    C("test", "صف اختبار؟", S_BAS, w=8, dv="L_YESNO"), C("quarter", "الربع", S_BAS, w=10, dv="Q_LABELS"),
    C("type", "نوع الإدراج", S_BAS, w=22, dv="L_TYPES"), C("ceo", "اعتماد الرئيس التنفيذي (لغير المخطط)", S_BAS, w=12, dv="L_YESNO"),
    C("added", "تاريخ الإدراج في الخطة", S_BAS, fmt="date", dv="date"), C("cat", "الفئة", S_BAS, w=11, dv="L_CATS"),
    C("owner", "المسؤول", S_BAS, w=13),
    C("plan_alert", "تنبيه الخطة", S_BAS, "f", 26,
      f='=IF({code}{r}="","",IF(AND({unpl}{r}=1,COUNTIFS({quarter}$%d:{quarter}{r},{quarter}{r},{unpl}$%d:{unpl}{r},1)>UNPL_MAX),"تجاوز حد غير المخطط (منتج ثالث)",IF(AND({cap}{r}=1,COUNTIFS({quarter}$%d:{quarter}{r},{quarter}{r},{cap}$%d:{cap}{r},1)>IFERROR(INDEX(Q_X,MATCH({quarter}{r},Q_LABELS,0)),0)),"تجاوز طاقة الربع X",IF(AND({cap}{r}=1,{added}{r}<>"",ISNUMBER(%s),{added}{r}>%s),"اتضاف بعد قفل الخطة: يدخل الربع التالي",IF(AND({unpl}{r}=1,{ceo}{r}<>"نعم"),"ناقص اعتماد الرئيس التنفيذي","")))))'
        % (FIRST, FIRST, FIRST, FIRST, QL("Q_LOCK"), QL("Q_LOCK"))),
    # البريف
    C("goal", "الهدف من المنتج / الفرصة", S_BRF, w=24), C("target", "الشريحة المستهدفة", S_BRF, w=18),
    C("channel", "القناة", S_BRF, dv="L_CHANNELS"), C("competitor", "المنافس الرئيسي", S_BRF, w=15),
    C("comp_price", "سعر المنافس للمستهلك (جنيه)", S_BRF, fmt="money"), C("desc", "وصف المنتج (الطعم / القوام / المكونات)", S_BRF, w=28),
    C("size", "الحجم / الوزن", S_BRF, w=10), C("pack", "نوع العبوة", S_BRF, w=11), C("shelf", "الصلاحية المطلوبة (يوم)", S_BRF, w=9, fmt="num"),
    C("usp", "الميزة التنافسية", S_BRF, w=20),
    # F02
    C("cust", "اسم العميل", S_F02, w=16), C("cust_code", "كود العميل", S_F02, w=10), C("requester", "مقدم الطلب / المندوب", S_F02, w=14),
    C("req_date", "تاريخ طلب العينة", S_F02, fmt="date", dv="date"), C("cust_spec", "مواصفات العميل الخاصة", S_F02, w=22),
    C("sample_qty", "كمية العينة", S_F02, w=9), C("cust_due", "التاريخ المطلوب للعميل", S_F02, fmt="date", dv="date"),
    # الاقتصاديات
    C("cons_price", "سعر المستهلك المستهدف (جنيه)", S_ECO, fmt="money"), C("trade_price", "سعر البيع للتاجر (جنيه)", S_ECO, fmt="money"),
    C("max_cost", "أقصى تكلفة مسموحة (جنيه)", S_ECO, fmt="money"),
    C("tgt_margin", "الهامش المستهدف %", S_ECO, "f", 9, "pct",
      f='=IF(OR({trade_price}{r}="",{max_cost}{r}=""),"",({trade_price}{r}-{max_cost}{r})/{trade_price}{r})'),
    C("fc_qty", "الكمية المتوقعة شهرياً (للتخطيط فقط)", S_ECO, fmt="num"),
    # الماركت ريسيرش
    C("brief_plan", "تسليم الريسيرش والبريف المستهدف (يوم 15)", S_MR, "f", 12, "date", f='=IF({code}{r}="","",%s)' % QL("Q_D15")),
    C("mr_topic", "موضوع الريسيرش", S_MR, w=20), C("mr_act", "تسليم الريسيرش الفعلي", S_MR, fmt="date", dv="date"),
    C("mr_st", "حالة الريسيرش", S_MR, "f", 16,
      f='=IF(OR({code}{r}="",{brief_plan}{r}=""),"",IF({mr_act}{r}<>"",IF({mr_act}{r}>{brief_plan}{r},"اتسلم متأخر","اتسلم في الميعاد"),IF(TODAY_D>{brief_plan}{r},"متأخر",IF({brief_plan}{r}-TODAY_D<D_WARN,"باقي أقل من 7 أيام","قيد التنفيذ"))))'),
    # البريف: تسليم واعتماد
    C("brief_act", "تسليم البريف الفعلي", S_APP, fmt="date", dv="date"),
    C("deadline", "مهلة الاعتماد (التسليم + 48 ساعة)", S_APP, "f", 12, "date",
      f='=IF(OR({code}{r}="",AND({brief_act}{r}="",{brief_plan}{r}="")),"",IF({brief_act}{r}<>"",{brief_act}{r},{brief_plan}{r})+D_APPR)'),
]
for k, h in ap4:
    COLS += [C(k, "موافقة " + h, S_APP, w=11, dv="L_APPR"), C(k + "_d", "تاريخ موافقة " + h, S_APP, fmt="date", dv="date")]
COLS += [
    C("hashem", "م/هاشم: استلام وجدوى فنية (مش من الأربعة)", S_APP, w=11, dv="L_YESNO"),
    C("hashem_d", "تاريخ توقيع م/هاشم", S_APP, fmt="date", dv="date"),
    C("appr_n", "عدد الموافقات (من 4)", S_APP, "f", 8, "num",
      f='=IF({code}{r}="","",({s_sales}{r}="موافق")+({s_mkt}{r}="موافق")+({s_ops}{r}="موافق")+({s_mgmt}{r}="موافق"))'),
    C("appr_date", "تاريخ اعتماد البريف", S_APP, "f", 12, "date",
      f='=IF({code}{r}="","",IF({appr_n}{r}=4,MAX({s_sales_d}{r},{s_mkt_d}{r},{s_ops_d}{r},{s_mgmt_d}{r}),""))'),
    C("status", "حالة البريف", S_APP, "f", 17,
      f='=IF({code}{r}="","",IF({brief_act}{r}="","مسودة / لم يُسلّم",IF(OR({s_sales}{r}="مرفوض",{s_mkt}{r}="مرفوض",{s_ops}{r}="مرفوض",{s_mgmt}{r}="مرفوض"),"مرفوض",IF({appr_n}{r}=4,IF({appr_date}{r}>{deadline}{r},"معتمد (بعد المهلة)","معتمد"),IF(TODAY_D>{deadline}{r},"متأخر عن 48 ساعة","قيد الاعتماد")))))'),
    C("to_rnd", "يدخل R&D؟", S_APP, "f", 8, f='=IF({code}{r}="","",IF(LEFT({status}{r},5)="معتمد","نعم","لا"))'),
    # R&D
    C("stage", "المرحلة الحالية (SOP)", S_RND, w=14, dv="L_STAGES"),
    C("d_research", "بداية Research", S_RND, fmt="date", dv="date"), C("d_proto", "بداية Prototype", S_RND, fmt="date", dv="date"),
    C("d_test", "بداية Test (Analysis)", S_RND, fmt="date", dv="date"), C("d_trial", "بداية Trial", S_RND, fmt="date", dv="date"),
    C("limit", "حد التجارب (آخر يوم في الربع)", S_RND, "f", 12, "date", f='=IF({code}{r}="","",%s)' % QL("Q_END")),
    C("trial_appr", "تاريخ اعتماد التجارب الفعلي", S_RND, fmt="date", dv="date"),
    C("i_mkt", "عينة مبدئية: التسويق", S_RND, w=10, dv="L_APPR"), C("i_qa", "عينة مبدئية: الجودة", S_RND, w=10, dv="L_APPR"),
    C("i_prod", "عينة مبدئية: الإنتاج", S_RND, w=10, dv="L_APPR"), C("f_mkt", "عينة نهائية: التسويق", S_RND, w=10, dv="L_APPR"),
    C("f_qa", "عينة نهائية: الجودة", S_RND, w=10, dv="L_APPR"), C("f_prod", "عينة نهائية: الإنتاج", S_RND, w=10, dv="L_APPR"),
    # التذوق (مجمّع)
    C("t_date", "تاريخ التذوق (مقر القاهرة)", S_TST, fmt="date", dv="date"),
    C("t_n", "عدد المتذوقين", S_TST, w=8, fmt="num", dv="int"),
    C("t_rnd", "حضور R&D", S_TST, w=8, dv="L_YESNO"), C("t_com", "حضور القطاع التجاري", S_TST, w=9, dv="L_YESNO"),
    C("t_taste", "متوسط الطعم (30%)", S_TST, w=9, fmt="dec", dv="score"), C("t_comp", "متوسط المقارنة بالمنافس (25%)", S_TST, w=9, fmt="dec", dv="score"),
    C("t_texture", "متوسط القوام (20%)", S_TST, w=9, fmt="dec", dv="score"), C("t_look", "متوسط الشكل (15%)", S_TST, w=9, fmt="dec", dv="score"),
    C("t_smell", "متوسط الرائحة (10%)", S_TST, w=9, fmt="dec", dv="score"),
    C("t_wavg", "المتوسط المرجح", S_TST, "f", 9, "dec",
      f='=IF(COUNT({t_taste}{r},{t_comp}{r},{t_texture}{r},{t_look}{r},{t_smell}{r})<5,"",{t_taste}{r}*W_TASTE+{t_comp}{r}*W_COMP+{t_texture}{r}*W_TEXTURE+{t_look}{r}*W_LOOK+{t_smell}{r}*W_SMELL)'),
    C("t_res", "نتيجة التذوق", S_TST, "f", 16,
      f='=IF(OR({code}{r}="",{t_n}{r}=""),"",IF({t_n}{r}<MIN_TASTERS,"ناقص متذوقين (أقل من 5)",IF(OR({t_rnd}{r}<>"نعم",{t_com}{r}<>"نعم"),"ناقص حضور R&D أو التجاري",IF({t_wavg}{r}="","ناقص تقييم",IF(AND({t_wavg}{r}>=PASS_AVG,MIN({t_taste}{r},{t_comp}{r},{t_texture}{r},{t_look}{r},{t_smell}{r})>=PASS_MIN),"مقبول","مرفوض")))))'),
    # التجارب: الحالة
    C("trial_st", "حالة التجارب", S_RND, "f", 18,
      f='=IF({code}{r}="","",IF(OR({stage}{r}="فشل",{t_res}{r}="مرفوض"),"فشل (يُحتسب من الطاقة)",IF({trial_appr}{r}<>"","معتمدة",IF(AND(ISNUMBER({limit}{r}),TODAY_D>{limit}{r}),"متأخر — الربع خلص",IF({to_rnd}{r}<>"نعم","في انتظار اعتماد البريف","في التجارب")))))'),
    C("days_left", "أيام متبقية على حد التجارب", S_RND, "f", 9, "num",
      f='=IF(OR({code}{r}="",{trial_appr}{r}<>"",NOT(ISNUMBER({limit}{r}))),"",{limit}{r}-TODAY_D)'),
    # التكلفة
    C("act_cost", "التكلفة الفعلية (جنيه)", S_CST, fmt="money"),
    C("cost_var", "الفرق عن أقصى تكلفة (جنيه)", S_CST, "f", 10, "money", f='=IF(OR({act_cost}{r}="",{max_cost}{r}=""),"",{act_cost}{r}-{max_cost}{r})'),
    C("cost_st", "حالة التكلفة", S_CST, "f", 14, f='=IF({cost_var}{r}="","",IF({cost_var}{r}<=0,"ضمن الحد","تجاوز أقصى تكلفة"))'),
]
COLS += [C("ck%d" % i, h, S_CHK, w=10, dv="L_CHECK") for i, h in enumerate(CHECKLIST)]
COLS += [
    C("ck_pct", "اكتمال التشيك ليست %", S_CHK, "f", 9, "pct",
      f='=IF({code}{r}="","",IFERROR(COUNTIF({ck0}{r}:{ck9}{r},"تم")/(10-COUNTIF({ck0}{r}:{ck9}{r},"لا ينطبق")),""))'),
    C("ready", "جاهز للإطلاق؟ (تجارب + تذوق + تشيك ليست)", S_CHK, "f", 11,
      f='=IF({code}{r}="","",IF(AND({trial_appr}{r}<>"",{t_res}{r}="مقبول",{ck_pct}{r}=1),"نعم","لا"))'),
    # التصميم
    C("d_deadline", "آخر ميعاد للتصميم (يوم 45)", S_DES, "f", 12, "date", f='=IF({code}{r}="","",%s)' % QL("Q_D45")),
    C("d_act", "تنفيذ التصميم الفعلي", S_DES, fmt="date", dv="date"),
    C("d_mgmt", "اعتماد الإدارة للتصميم", S_DES, fmt="date", dv="date"),
    C("d_st", "حالة التصميم", S_DES, "f", 18,
      f='=IF({code}{r}="","",IF({d_mgmt}{r}<>"",IF({d_mgmt}{r}>{d_deadline}{r},"اتعتمد بعد يوم 45","معتمد في الميعاد"),IF(AND(ISNUMBER({d_deadline}{r}),TODAY_D>{d_deadline}{r}),"متأخر — عدّى يوم 45",IF({d_act}{r}<>"","منفذ — مستني اعتماد الإدارة","قيد التنفيذ"))))'),
    # التغليف
    C("base", "أساس السلسلة (التصميم الفعلي أو آخر ميعاد)", S_PKG, "f", 12, "date",
      f='=IF({code}{r}="","",IF({d_act}{r}<>"",{d_act}{r},{d_deadline}{r}))'),
    C("crom", "الكرومالين (+10)", S_PKG, "f", 11, "date", f='=IF({base}{r}="","",{base}{r}+D_CROM)'),
    C("label", "تسجيل الليبل (+7 بالتوازي)", S_PKG, "f", 11, "date", f='=IF({base}{r}="","",{base}{r}+D_LABEL)'),
    C("crom_app", "اعتماد الكرومالين (+3)", S_PKG, "f", 11, "date", f='=IF({crom}{r}="","",{crom}{r}+D_CROMAPP)'),
    C("crom_app_act", "اعتماد الكرومالين الفعلي (للمتابعة)", S_PKG, fmt="date", dv="date"),
    C("mat_from", "طلب الخامات من", S_PKG, "f", 11, "date", f='=IF({code}{r}="","",IF({d_mgmt}{r}<>"",{d_mgmt}{r},{d_deadline}{r}))'),
]
for i, (k, h, d) in enumerate(ELEMENTS):
    COLS += [C(k + "_req", h + ": مطلوب؟", S_PKG, w=8, dv="L_YESNO"), C(k + "_new", h + ": جديد / موجود", S_PKG, w=8, dv="L_NEWEX"),
             C(k + "_rd", h + ": جاهز في", S_PKG, "f", 11, "date",
               f='=IF(OR({crom_app}{r}="",{%s_req}{r}<>"نعم"),"",{crom_app}{r}+IF({%s_new}{r}="موجود",0,INDEX(EL_DUR,%d)))' % (k, k, i + 1))]
rd = ",".join("{%s_rd}{r}" % k for k, _, _ in ELEMENTS)
crit = '""'
for i, (k, h, d) in reversed(list(enumerate(ELEMENTS))):
    crit = 'IF({%s_rd}{r}={pack_rd}{r},INDEX(EL_NAMES,%d),%s)' % (k, i + 1, crit)
COLS += [
    C("pack_rd", "جاهزية التغليف والخامات (أبعد عنصر)", S_PKG, "f", 12, "date",
      f='=IF({code}{r}="","",IF(COUNT(%s)=0,"لم تُحدد العناصر",MAX(%s)))' % (rd, rd)),
    C("crit", "العنصر الحاكم", S_PKG, "f", 12, f='=IF(NOT(ISNUMBER({pack_rd}{r})),"",%s)' % crit),
    C("pack_act", "التغليف جاهز فعلياً (للمتابعة)", S_PKG, fmt="date", dv="date"),
    # الإطلاق
    C("calc", "ميعاد النزول المحسوب (أول إنتاج = أول فاتورة)", S_LAU, "f", 14, "date",
      f='=IF({code}{r}="","",IF({trial_appr}{r}="",IF(LEFT({trial_st}{r},3)="فشل","فشل",IF(LEFT({trial_st}{r},5)="متأخر","متأخر",IF({trial_st}{r}="في انتظار اعتماد البريف","في انتظار البريف","في التجارب"))),MAX({trial_appr}{r},{pack_rd}{r})))'),
    C("nextq", "تنبيه الربع", S_LAU, "f", 17,
      f='=IF(ISNUMBER({calc}{r}),IF({calc}{r}>IFERROR(INDEX(Q_END,MATCH({quarter}{r},Q_LABELS,0)),{calc}{r}),"هينزل في الربع التالي",""),"")'),
    C("month", "شهر النزول المتوقع", S_LAU, "f", 13,
      f='=IF({code}{r}="","",IF(ISNUMBER({calc}{r}),INDEX(L_MONTHS,MONTH({calc}{r}))&" "&YEAR({calc}{r}),{calc}{r}))'),
    C("launch_act", "النزول الفعلي (أول فاتورة)", S_LAU, fmt="date", dv="date"),
    C("diff", "الفرق بالأيام (فعلي - محسوب)", S_LAU, "f", 9, "num",
      f='=IF(AND(ISNUMBER({calc}{r}),{launch_act}{r}<>""),{launch_act}{r}-{calc}{r},"")'),
    C("days_to", "أيام متبقية على النزول", S_LAU, "f", 9, "num", f='=IF(AND(ISNUMBER({calc}{r}),{launch_act}{r}=""),{calc}{r}-TODAY_D,"")'),
    C("late", "متأخر؟", S_LAU, "f", 7,
      f='=IF({code}{r}="","",IF(OR({calc}{r}="متأخر",AND(ISNUMBER({diff}{r}),{diff}{r}>0),AND(ISNUMBER({days_to}{r}),{days_to}{r}<0),LEFT({d_st}{r},5)="متأخر",{status}{r}="متأخر عن 48 ساعة"),"نعم","لا"))'),
    C("stage_all", "المرحلة الحالية (مجمّعة)", S_LAU, "f", 20,
      f='=IF({code}{r}="","",IF({launch_act}{r}<>"","نزل السوق",IF({to_rnd}{r}<>"نعم","البريف: "&{status}{r},IF(LEFT({trial_st}{r},3)="فشل","فشل في التجارب/التذوق",IF({trial_appr}{r}<>"","تجهيز الإطلاق (تغليف)","R&D: "&IF({stage}{r}="","لم يبدأ",{stage}{r}))))))'),
    # التقييم
    C("eval_date", "ميعاد التقييم (بعد 3 شهور)", S_EVA, "f", 11, "date", f='=IF({launch_act}{r}="","",EDATE({launch_act}{r},3))'),
    C("th_repeat", "حد تكرار الطلب %", S_EVA, w=9, fmt="pct"), C("th_reach", "حد الانتشار (عملاء / منافذ)", S_EVA, w=9, fmt="num"),
    C("th_vel", "حد سرعة البيع (× متوسط الفئة)", S_EVA, w=9, fmt="dec"), C("th_margin", "حد الهامش % (فاضي = المستهدف)", S_EVA, w=9, fmt="pct"),
    C("th_returns", "أقصى مرتجعات وهالك %", S_EVA, w=9, fmt="pct"),
    C("first", "عملاء اشتروا أول مرة", S_EVA, w=9, fmt="num"), C("repeat", "عملاء طلبوا تاني", S_EVA, w=9, fmt="num"),
    C("rep_pct", "تكرار الطلب % (فعلي)", S_EVA, "f", 9, "pct", f='=IF(OR({first}{r}="",{repeat}{r}=""),"",IFERROR({repeat}{r}/{first}{r},""))'),
    C("p1", "1) تكرار الطلب: عدّى؟", S_EVA, "f", 9, f='=IF(OR({rep_pct}{r}="",{th_repeat}{r}=""),"",IF({rep_pct}{r}>={th_repeat}{r},"عدّى","لم يعدّ"))'),
    C("reach", "الانتشار: عملاء / منافذ اشترت (فعلي)", S_EVA, w=10, fmt="num"),
    C("p2", "2) الانتشار: عدّى؟", S_EVA, "f", 9, f='=IF(OR({reach}{r}="",{th_reach}{r}=""),"",IF({reach}{r}>={th_reach}{r},"عدّى","لم يعدّ"))'),
    C("sales3", "مبيعات أول 3 شهور (جنيه - فواتير)", S_EVA, w=12, fmt="money"),
    C("catavg", "متوسط أول 3 شهور للفئة تاريخياً (جنيه)", S_EVA, w=12, fmt="money"),
    C("vel", "سرعة البيع (فعلي ×)", S_EVA, "f", 9, "dec", f='=IF(OR({sales3}{r}="",{catavg}{r}=""),"",IFERROR({sales3}{r}/{catavg}{r},""))'),
    C("p3", "3) سرعة البيع: عدّى؟", S_EVA, "f", 9, f='=IF(OR({vel}{r}="",{th_vel}{r}=""),"",IF({vel}{r}>={th_vel}{r},"عدّى","لم يعدّ"))'),
    C("margin", "الهامش الفعلي % (السيستم)", S_EVA, w=9, fmt="pct"),
    C("th4", "حد الهامش المستخدم", S_EVA, "f", 9, "pct", f='=IF({code}{r}="","",IF({th_margin}{r}<>"",{th_margin}{r},{tgt_margin}{r}))'),
    C("p4", "4) الهامش: عدّى؟", S_EVA, "f", 9, f='=IF(OR({margin}{r}="",{th4}{r}=""),"",IF({margin}{r}>={th4}{r},"عدّى","لم يعدّ"))'),
    C("returns", "المرتجعات والهالك % (فعلي)", S_EVA, w=9, fmt="pct"),
    C("p5", "5) المرتجعات: عدّى؟", S_EVA, "f", 9, f='=IF(OR({returns}{r}="",{th_returns}{r}=""),"",IF({returns}{r}<={th_returns}{r},"عدّى","لم يعدّ"))'),
    C("measured", "مؤشرات متقاسة (من 5)", S_EVA, "f", 8, "num",
      f='=IF({code}{r}="","",({p1}{r}<>"")+({p2}{r}<>"")+({p3}{r}<>"")+({p4}{r}<>"")+({p5}{r}<>""))'),
    C("passed", "مؤشرات عدّت (من 5)", S_EVA, "f", 8, "num",
      f='=IF({code}{r}="","",({p1}{r}="عدّى")+({p2}{r}="عدّى")+({p3}{r}="عدّى")+({p4}{r}="عدّى")+({p5}{r}="عدّى"))'),
    C("sug", "القرار المقترح", S_EVA, "f", 13,
      f='=IF({code}{r}="","",IF({launch_act}{r}="","",IF({measured}{r}<5,"ناقص بيانات ("&{measured}{r}&"/5)",IF({passed}{r}>=EV_CONT,"استمرار",IF({passed}{r}>=EV_MOD,"تعديل","إيقاف")))))'),
    C("zd", "قرار زياد", S_EVA, w=10, dv="L_DECISION"), C("zd_date", "تاريخ القرار", S_EVA, fmt="date", dv="date"),
    C("est", "حالة التقييم", S_EVA, "f", 13,
      f='=IF({code}{r}="","",IF({launch_act}{r}="","لم ينزل بعد",IF({zd}{r}<>"","تم التقييم",IF(TODAY_D<{eval_date}{r},"لم يحن بعد","مستحق التقييم"))))'),
    # آخر تحديث أسبوعي
    C("w_date", "تاريخ التحديث", S_WK, fmt="date", dv="date"), C("w_done", "اللي اتعمل", S_WK, w=24), C("w_block", "المعوقات", S_WK, w=22),
    C("w_dec", "القرار المطلوب", S_WK, w=22), C("w_from", "من مين", S_WK, w=13), C("w_due", "الميعاد", S_WK, fmt="date", dv="date"),
    C("w_status", "مفتوح / مغلق", S_WK, w=9, dv="L_OPEN"),
    C("w_alert", "تنبيه القرار", S_WK, "f", 12,
      f='=IF(OR({w_due}{r}="",{w_status}{r}="مغلق"),"",IF(TODAY_D>{w_due}{r},"متأخر",IF({w_due}{r}-TODAY_D<D_WARN,"قرب الميعاد","")))'),
    C("notes", "ملاحظات عامة", S_WK, w=24),
]
# ملخص المراحل السبعة: (الحالة، التاريخ)
MS = [
    ("m1", "الريسيرش والبريف",
     '=IF({code}{r}="","",IF({brief_act}{r}<>"","تم",IF(AND(ISNUMBER({brief_plan}{r}),TODAY_D>{brief_plan}{r}),"متأخر","متوقع")))',
     '=IF({code}{r}="","",IF({brief_act}{r}<>"",{brief_act}{r},{brief_plan}{r}))'),
    ("m2", "اعتماد البريف (الأربعة)",
     '=IF({code}{r}="","",IF({appr_date}{r}<>"","تم",IF({status}{r}="مرفوض","مرفوض",IF(AND(ISNUMBER({deadline}{r}),TODAY_D>{deadline}{r}),"متأخر","متوقع"))))',
     '=IF({code}{r}="","",IF({appr_date}{r}<>"",{appr_date}{r},{deadline}{r}))'),
    ("m3", "التصميم (اعتماد الإدارة)",
     '=IF({code}{r}="","",IF({d_mgmt}{r}<>"","تم",IF(AND(ISNUMBER({d_deadline}{r}),TODAY_D>{d_deadline}{r}),"متأخر","متوقع")))',
     '=IF({code}{r}="","",IF({d_mgmt}{r}<>"",{d_mgmt}{r},{d_deadline}{r}))'),
    ("m4", "اعتماد التجارب",
     '=IF({code}{r}="","",IF({trial_appr}{r}<>"","تم",IF(LEFT({trial_st}{r},3)="فشل","فشل",IF(LEFT({trial_st}{r},5)="متأخر","متأخر","في التجارب — الحد"))))',
     '=IF({code}{r}="","",IF({trial_appr}{r}<>"",{trial_appr}{r},IF(LEFT({trial_st}{r},3)="فشل","",{limit}{r})))'),
    ("m5", "جاهزية التغليف",
     '=IF({code}{r}="","",IF(OR({pack_act}{r}<>"",{launch_act}{r}<>""),"تم",IF(LEFT({trial_st}{r},3)="فشل","متوقف (فشل)",IF(NOT(ISNUMBER({pack_rd}{r})),"لم تُحدد العناصر",IF(TODAY_D>{pack_rd}{r},"متأخر","متوقع")))))',
     '=IF({code}{r}="","",IF({pack_act}{r}<>"",{pack_act}{r},IF(LEFT({trial_st}{r},3)="فشل","",IF(ISNUMBER({pack_rd}{r}),{pack_rd}{r},IF({launch_act}{r}<>"",{launch_act}{r},"")))))'),
    ("m6", "النزول (أول فاتورة)",
     '=IF({code}{r}="","",IF({launch_act}{r}<>"","تم",IF(ISNUMBER({calc}{r}),IF(TODAY_D>{calc}{r},"متأخر",IF({nextq}{r}<>"","متوقع — الربع التالي","متوقع")),{calc}{r})))',
     '=IF({code}{r}="","",IF({launch_act}{r}<>"",{launch_act}{r},IF(ISNUMBER({calc}{r}),{calc}{r},"")))'),
    ("m7", "تقييم ما بعد الإطلاق",
     '=IF({code}{r}="","",IF({zd}{r}<>"","تم: "&{zd}{r},IF({launch_act}{r}="","بعد النزول",IF(TODAY_D>={eval_date}{r},"مستحق","متوقع"))))',
     '=IF({code}{r}="","",IF({zd}{r}<>"",IF({zd_date}{r}<>"",{zd_date}{r},{eval_date}{r}),IF({launch_act}{r}="","",{eval_date}{r})))'),
]
for k, h, fs, fd in MS:
    COLS += [C(k + "s", h + ": الحالة", S_MS, "f", 13, f=fs), C(k + "d", h + ": التاريخ", S_MS, "f", 11, "date", f=fd)]
# تابات المراحل: المنتج بيتنقل لوحده للتاب اللي بعدها لما المرحلة تخلص
PHASES = ["1- البريف والريسيرش", "2- اعتماد البريف", "3- التطوير والتجارب", "4- التجهيز للنزول", "5- في السوق", "6- تم التقييم", "7- متوقف وفشل"]
COLS += [
    C("ph", "التاب الحالي (المرحلة)", S_MS, "f", 18, f='=IF({ph_n}{r}="","",CHOOSE({ph_n}{r},%s))' % ",".join('"%s"' % x for x in PHASES)),
]
COLS += [
    C("cnt", "يُحتسب", S_HLP, "f", 6, "num", f='=IF({code}{r}="",0,IF(AND({test}{r}="نعم",SHOW_TEST<>"نعم"),0,1))'),
    C("cap", "من X", S_HLP, "f", 6, "num", f='=IF(AND({cnt}{r}=1,OR({type}{r}="%s",{type}{r}="%s")),1,0)' % (T_PLAN, T_CUST)),
    C("unpl", "غير مخطط", S_HLP, "f", 6, "num", f='=IF(AND({cnt}{r}=1,OR({type}{r}="%s",{type}{r}="%s")),1,0)' % (T_CEO, T_CUSTX)),
    C("qidx", "ترتيب الربع", S_HLP, "f", 7, "num", f='=IF({code}{r}="","",%s)' % QL("Q_IDX")),
    C("mgmt_in", "يظهر للإدارة", S_HLP, "f", 6, "num",
      f='=IF(OR({cnt}{r}=0,{qidx}{r}=""),0,IF({qidx}{r}=CUR_IDX,1,IF(AND({qidx}{r}<CUR_IDX,OR({launch_act}{r}="",{zd}{r}=""),LEFT({trial_st}{r},3)<>"فشل",{stage}{r}<>"متوقف"),1,0)))'),
    C("ph_n", "رقم التاب", S_HLP, "f", 6, "num",
      f='=IF(OR({code}{r}="",{cnt}{r}=0),"",IF(OR({status}{r}="مرفوض",LEFT({trial_st}{r},3)="فشل",{stage}{r}="متوقف",{stage}{r}="فشل"),7,IF({zd}{r}<>"",6,IF({launch_act}{r}<>"",5,IF({trial_appr}{r}<>"",4,IF({to_rnd}{r}="نعم",3,IF({brief_act}{r}<>"",2,1)))))))'),
    C("ph_key", "مفتاح التاب", S_HLP, "f", 7, "num", f='=IF({ph_n}{r}="","",{ph_n}{r}*1000+COUNTIF({ph_n}$%d:{ph_n}{r},{ph_n}{r}))' % FIRST),
    C("mgmt_ord", "ترتيب الإدارة", S_HLP, "f", 6, "num", f='=IF({mgmt_in}{r}=1,SUM({mgmt_in}$%d:{mgmt_in}{r}),"")' % FIRST),
]
L = {}
for i, c in enumerate(COLS):
    c["col"] = get_column_letter(i + 1)
    assert c["key"] not in L, c["key"]
    L[c["key"]] = c["col"]
fx = lambda t, r: t.format(r=r, **L)
rng = lambda k: "%s$%s$%d:$%s$%d" % (PM, L[k], FIRST, L[k], LAST)

# ================================================================ workbook helpers
wb = Workbook()
wb.remove(wb.active)
def dn(name, ref): wb.defined_names[name] = DefinedName(name, attr_text=ref)
def style(cell, kind, fmt=None, bold=False):
    cell.fill = F_IN if kind == "in" else F_FX
    cell.font = BOLD if bold else NORM
    cell.border = BORDER
    cell.alignment = CENTER
    cell.number_format = FMT.get(fmt, "General")
    cell.protection = Protection(locked=(kind != "in"))
def protect(ws):
    ws.protection.sheet = True
    if PASSWORD: ws.protection.password = PASSWORD
    ws.protection.formatColumns = False; ws.protection.formatRows = False; ws.protection.autoFilter = False; ws.protection.sort = False
def title(ws, text, sub, span=14):
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=span)
    c = ws.cell(1, 1, text); c.font = Font(name="Arial", bold=True, size=14, color="FFFFFF"); c.fill = F_TITLE; c.alignment = RIGHT
    ws.row_dimensions[1].height = 26
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=span)
    c = ws.cell(2, 1, sub); c.font = Font(name="Arial", italic=True, size=9, color="595959"); c.alignment = RIGHT
DVS = {}
def add_dv(ws, ref, kind):
    key = (ws.title, kind)
    if key not in DVS:
        if kind == "date":
            dv = DataValidation(type="date", operator="between", formula1="DATE(2025,1,1)", formula2="DATE(2035,12,31)",
                                showErrorMessage=True, errorTitle="تاريخ غير صحيح", error="اكتب تاريخ بصيغة dd/mm/yyyy")
        elif kind == "score":
            dv = DataValidation(type="decimal", operator="between", formula1="1", formula2="5",
                                showErrorMessage=True, errorTitle="تقييم غير صحيح", error="المتوسط من 1 لـ 5")
        elif kind == "int":
            dv = DataValidation(type="whole", operator="between", formula1="0", formula2="100", showErrorMessage=True, error="رقم صحيح")
        else:
            dv = DataValidation(type="list", formula1="=" + kind, allow_blank=True, showErrorMessage=True,
                                errorTitle="قيمة غير مسموحة", error="اختار من القائمة")
        ws.add_data_validation(dv); DVS[key] = dv
    DVS[key].add(ref)
REDW = ["متأخر", "تجاوز", "مرفوض", "فشل", "بعد يوم 45", "بعد المهلة", "ناقص", "لم يعدّ", "إيقاف", "اتضاف بعد قفل"]
GRNW = ["معتمد", "مقبول", "عدّى", "نزل السوق", "استمرار", "في الميعاد", "ضمن الحد", "تم"]
def cf_text(ws, ref, first):
    fr = "OR(" + ",".join('ISNUMBER(SEARCH("%s",%s))' % (w, first) for w in REDW) + ")"
    fg = "OR(" + ",".join('ISNUMBER(SEARCH("%s",%s))' % (w, first) for w in GRNW) + ")"
    ws.conditional_formatting.add(ref, FormulaRule(formula=[fr], stopIfTrue=True, **RED))
    ws.conditional_formatting.add(ref, FormulaRule(formula=['OR(ISNUMBER(SEARCH("الربع التالي",%s)),ISNUMBER(SEARCH("مستحق",%s)),ISNUMBER(SEARCH("قرب",%s)),ISNUMBER(SEARCH("أقل من 7",%s)))' % (first, first, first, first)], stopIfTrue=True, **YEL))
    ws.conditional_formatting.add(ref, FormulaRule(formula=[fg], stopIfTrue=True, **GRN))
def cf_due(ws, ref, first, pending):
    ws.conditional_formatting.add(ref, FormulaRule(formula=['AND(ISNUMBER(%s),%s,%s<TODAY_D)' % (first, pending, first)], stopIfTrue=True, **RED))
    ws.conditional_formatting.add(ref, FormulaRule(formula=['AND(ISNUMBER(%s),%s,%s>=TODAY_D,%s-TODAY_D<D_WARN)' % (first, pending, first, first)], stopIfTrue=True, **YEL))

# ================================================================ المتابعة (الجدول الواحد)
ws = wb.create_sheet(MAIN)
ws.sheet_view.rightToLeft = True; ws.sheet_view.zoomScale = 85
title(ws, "متابعة المنتجات الجديدة — جدول واحد، صف لكل منتج | مفازا للأغذية",
      "الأزرق (✎) إدخال، والرمادي معادلات محمية. كل الأيام تقويمية. الأقسام من 1 لـ 16 — تقدر تقفل/تفتح أي قسم من علامات (−/+) فوق الأعمدة. متعملش Sort.", 20)
i = 0
while i < len(COLS):
    j = i
    while j + 1 < len(COLS) and COLS[j + 1]["sec"] == COLS[i]["sec"]:
        j += 1
    if j > i:
        ws.merge_cells(start_row=3, start_column=i + 1, end_row=3, end_column=j + 1)
    c = ws.cell(3, i + 1, COLS[i]["sec"]); c.fill = F_SEC; c.font = BOLD; c.alignment = CENTER
    for k in range(i, j + 1):
        ws.cell(3, k + 1).border = BORDER
    if COLS[i]["sec"] not in (S_BAS,):
        ws.column_dimensions.group(COLS[i]["col"], COLS[j]["col"], outline_level=1, hidden=COLS[i]["sec"] == S_HLP)
    i = j + 1
ws.sheet_properties.outlinePr.summaryRight = False
for c in COLS:
    h = ws.cell(4, column_index_from_string(c["col"]), c["head"] + (" ✎" if c["kind"] == "in" else ""))
    h.fill = F_HEAD; h.font = WHITE_B; h.alignment = CENTER; h.border = BORDER
    ws.column_dimensions[c["col"]].width = c["w"]
ws.row_dimensions[4].height = 62
for r in range(FIRST, LAST + 1):
    for c in COLS:
        cell = ws["%s%d" % (c["col"], r)]
        if c["kind"] == "f":
            cell.value = fx(c["f"], r)
        style(cell, c["kind"], c["fmt"])
for c in COLS:
    if c["dv"]:
        add_dv(ws, "%s%d:%s%d" % (c["col"], FIRST, c["col"], LAST), c["dv"])
ws.freeze_panes = "C5"
ws.auto_filter.ref = "A4:%s%d" % (COLS[-1]["col"], LAST)
col = lambda k: "%s%d:%s%d" % (L[k], FIRST, L[k], LAST)
first = lambda k: "%s%d" % (L[k], FIRST)
abs1 = lambda k: "$%s%d" % (L[k], FIRST)
TXT_CF = ["plan_alert", "mr_st", "status", "trial_st", "t_res", "cost_st", "ready", "d_st", "nextq", "stage_all", "month", "calc",
          "p1", "p2", "p3", "p4", "p5", "sug", "est", "w_alert", "zd"] + [m[0] + "s" for m in MS]
APPR_CF = [a for a, _ in ap4] + ["i_mkt", "i_qa", "i_prod", "f_mkt", "f_qa", "f_prod"]
for k in TXT_CF:
    cf_text(ws, col(k), first(k))
cf_due(ws, col("brief_plan"), first("brief_plan"), '%s=""' % abs1("brief_act"))
cf_due(ws, col("deadline"), first("deadline"), 'LEFT(%s,5)<>"معتمد"' % abs1("status"))
cf_due(ws, col("limit"), first("limit"), '%s=""' % abs1("trial_appr"))
cf_due(ws, col("d_deadline"), first("d_deadline"), '%s=""' % abs1("d_mgmt"))
cf_due(ws, col("calc"), first("calc"), '%s=""' % abs1("launch_act"))
cf_due(ws, col("pack_rd"), first("pack_rd"), '%s=""' % abs1("pack_act"))
cf_due(ws, col("eval_date"), first("eval_date"), '%s=""' % abs1("zd"))
cf_due(ws, col("w_due"), first("w_due"), '%s<>"مغلق"' % abs1("w_status"))
for k in ["late", "ready"]:
    ws.conditional_formatting.add(col(k), FormulaRule(formula=['%s="%s"' % (first(k), "نعم" if k == "late" else "لا")], stopIfTrue=True, **(RED if k == "late" else YEL)))
    ws.conditional_formatting.add(col(k), FormulaRule(formula=['%s="%s"' % (first(k), "لا" if k == "late" else "نعم")], **GRN))
for k in APPR_CF:
    ws.conditional_formatting.add(col(k), FormulaRule(formula=['%s="موافق"' % first(k)], **GRN))
    ws.conditional_formatting.add(col(k), FormulaRule(formula=['%s="مرفوض"' % first(k)], **RED))
ckr = "%s%d:%s%d" % (L["ck0"], FIRST, L["ck9"], LAST)
ws.conditional_formatting.add(ckr, FormulaRule(formula=['%s="تم"' % first("ck0")], **GRN))
ws.conditional_formatting.add(ckr, FormulaRule(formula=['%s="لم يتم"' % first("ck0")], **RED))
for k in ["t_taste", "t_comp", "t_texture", "t_look", "t_smell"]:
    ws.conditional_formatting.add(col(k), FormulaRule(formula=['AND(ISNUMBER(%s),%s<PASS_MIN)' % (first(k), first(k))], **RED))
for k, _, _ in ELEMENTS + [("pack", "", 0)]:
    kk = "pack_rd" if k == "pack" else k + "_rd"
    ws.conditional_formatting.add(col(kk), FormulaRule(
        formula=['AND(ISNUMBER(%s),%s>IFERROR(INDEX(Q_END,MATCH(%s,Q_LABELS,0)),%s))' % (first(kk), first(kk), abs1("quarter"), first(kk))], **ORG))
for k in ["trial_appr", "appr_date", "d_mgmt", "launch_act"]:
    ws.conditional_formatting.add(col(k), FormulaRule(formula=['ISNUMBER(%s)' % first(k)], **GRN))
ws.conditional_formatting.add("A%d:B%d" % (FIRST, LAST), FormulaRule(formula=['%s="نعم"' % abs1("test")], **PUR))
ws.conditional_formatting.add(col("days_left"), FormulaRule(formula=['AND(ISNUMBER(%s),%s<0)' % (first("days_left"), first("days_left"))], stopIfTrue=True, **RED))
ws.conditional_formatting.add(col("days_left"), FormulaRule(formula=['AND(ISNUMBER(%s),%s<D_WARN)' % (first("days_left"), first("days_left"))], **YEL))
protect(ws)

# ================================================================ الإدارة العليا
wx = wb.create_sheet(MGMT)
wx.sheet_view.rightToLeft = True; wx.sheet_view.showGridLines = False
NM = len(MS)
LASTCOL = 4 + 2 * NM + 2
wx.merge_cells(start_row=1, start_column=1, end_row=1, end_column=LASTCOL)
c = wx["A1"]; c.value = "المنتجات الجديدة — ملخص الإدارة العليا"
c.font = Font(name="Arial", bold=True, size=16, color="FFFFFF"); c.fill = F_TITLE; c.alignment = RIGHT
wx.row_dimensions[1].height = 30
wx.merge_cells(start_row=2, start_column=1, end_row=2, end_column=LASTCOL)
wx["A2"] = '="الربع: "&CUR_QL&"   |   محسوب بتاريخ: "&DAY(TODAY_D)&"/"&MONTH(TODAY_D)&"/"&YEAR(TODAY_D)&"   |   تم = اتعمل فعلاً بالتاريخ ده · متوقع = لسه، والتاريخ متوقع · متأخر = الميعاد عدّى ومتمش"'
wx["A2"].font = Font(name="Arial", size=10, color="404040"); wx["A2"].alignment = RIGHT
KP = [("المخطط مقابل الطاقة X", '=INDEX(Q_PLANNED,MATCH(CUR_QL,Q_LABELS,0))&" من "&CUR_X',
       '=IF(AND(ISNUMBER(CUR_X),INDEX(Q_PLANNED,MATCH(CUR_QL,Q_LABELS,0))>CUR_X),"تعدّى الطاقة","ضمن الطاقة")'),
      ("غير المخطط مقابل الحد", '=INDEX(Q_UNPL,MATCH(CUR_QL,Q_LABELS,0))&" من "&UNPL_MAX',
       '=IF(INDEX(Q_UNPL,MATCH(CUR_QL,Q_LABELS,0))>UNPL_MAX,"تعدّى الحد","ضمن الحد")'),
      ("متأخر", '=COUNTIFS(%s,"نعم",%s,1)' % (rng("late"), rng("mgmt_in")), '=IF(%s>0,"محتاج تدخل","مفيش تأخير")'),
      ("نزل السوق", '=COUNTIFS(%s,CUR_QL,%s,1,%s,"<>")' % (rng("quarter"), rng("cnt"), rng("launch_act")), '="من منتجات "&CUR_QL')]
for n, (lab, fv, fs) in enumerate(KP):
    c1, c2 = 1 + n * 3, 3 + n * 3
    for row, val, font, fill in [(4, lab, Font(name="Arial", bold=True, color="FFFFFF"), F_HEAD),
                                 (5, fv, Font(name="Arial", bold=True, size=22, color="1F4E3D"), PatternFill("solid", fgColor="EAF3EE")),
                                 (6, fs, Font(name="Arial", size=9, color="404040"), PatternFill("solid", fgColor="EAF3EE"))]:
        wx.merge_cells(start_row=row, start_column=c1, end_row=row, end_column=c2)
        cell = wx.cell(row, c1, val if not (n == 2 and row == 6) else fs % (get_column_letter(c1) + "5"))
        cell.font = font; cell.fill = fill; cell.alignment = CENTER
    l1 = get_column_letter(c1)
    wx.conditional_formatting.add("%s5:%s6" % (l1, l1), FormulaRule(formula=['OR(ISNUMBER(SEARCH("تعدّى",%s6)),ISNUMBER(SEARCH("تدخل",%s6)))' % (l1, l1)], **RED))
wx.row_dimensions[5].height = 40
# رؤوس الجدول
H1, H2 = 8, 9
heads = [("م", 5), ("المنتج", 30), ("الربع", 9), ("المسؤول", 12)]
for j, (h, w) in enumerate(heads):
    wx.merge_cells(start_row=H1, start_column=j + 1, end_row=H2, end_column=j + 1)
    cell = wx.cell(H1, j + 1, h); cell.fill = F_HEAD; cell.font = WHITE_B; cell.alignment = CENTER
    wx.column_dimensions[get_column_letter(j + 1)].width = w
for n, (k, h, _, _) in enumerate(MS):
    c1 = 5 + 2 * n
    wx.merge_cells(start_row=H1, start_column=c1, end_row=H1, end_column=c1 + 1)
    cell = wx.cell(H1, c1, "%d) %s" % (n + 1, h)); cell.fill = F_HEAD; cell.font = WHITE_B; cell.alignment = CENTER
    for d, t in enumerate(["تم / متمش", "التاريخ"]):
        cc = wx.cell(H2, c1 + d, t); cc.fill = F_SEC; cc.font = BOLD; cc.alignment = CENTER
    wx.column_dimensions[get_column_letter(c1)].width = 13
    wx.column_dimensions[get_column_letter(c1 + 1)].width = 11
for d, (h, w) in enumerate([("متأخر؟", 8), ("المرحلة الحالية", 24)]):
    cc = 5 + 2 * NM + d
    wx.merge_cells(start_row=H1, start_column=cc, end_row=H2, end_column=cc)
    cell = wx.cell(H1, cc, h); cell.fill = F_HEAD; cell.font = WHITE_B; cell.alignment = CENTER
    wx.column_dimensions[get_column_letter(cc)].width = w
wx.row_dimensions[H1].height = 30
ORD = rng("mgmt_ord")
R0 = H2 + 1
for n in range(1, LAST - FIRST + 2):
    r = R0 + n - 1
    get = lambda k, txt=True: '=IF($A{r}="","",INDEX({src},MATCH($A{r},{o},0)){amp})'.format(r=r, src=rng(k), o=ORD, amp='&""' if txt else "")
    cells = [('=IF(COUNTIF(%s,%d)=0,"",%d)' % (ORD, n, n), None), (get("name"), None), (get("quarter"), None), (get("owner"), None)]
    for k, _, _, _ in MS:
        cells += [(get(k + "s"), None), ('=IF($A{r}="","",IF(ISNUMBER(INDEX({s},MATCH($A{r},{o},0))),INDEX({s},MATCH($A{r},{o},0)),""))'.format(r=r, s=rng(k + "d"), o=ORD), "date")]
    cells += [(get("late"), None), (get("stage_all"), None)]
    for j, (v, fmt) in enumerate(cells):
        cell = wx.cell(r, j + 1, v)
        cell.font = Font(name="Arial", size=10, bold=(j == 1)); cell.alignment = RIGHT if j == 1 else CENTER
        cell.border = Border(bottom=thin); cell.number_format = FMT[fmt]
LR = R0 + LAST - FIRST
for n in range(NM):
    sc, dc = get_column_letter(5 + 2 * n), get_column_letter(6 + 2 * n)
    ref = "%s%d:%s%d" % (sc, R0, dc, LR)
    s1 = "$%s%d" % (sc, R0)
    wx.conditional_formatting.add(ref, FormulaRule(formula=['OR(LEFT(%s,5)="متأخر",%s="فشل",%s="مرفوض")' % (s1, s1, s1)], stopIfTrue=True, **RED))
    wx.conditional_formatting.add(ref, FormulaRule(formula=['LEFT(%s,2)="تم"' % s1], stopIfTrue=True, **GRN))
    wx.conditional_formatting.add(ref, FormulaRule(formula=['OR(%s="مستحق",ISNUMBER(SEARCH("الربع التالي",%s)),AND(ISNUMBER($%s%d),$%s%d>=TODAY_D,$%s%d-TODAY_D<D_WARN))' % (s1, s1, dc, R0, dc, R0, dc, R0)], stopIfTrue=True, **YEL))
lc = get_column_letter(5 + 2 * NM)
wx.conditional_formatting.add("%s%d:%s%d" % (lc, R0, lc, LR), FormulaRule(formula=['%s%d="نعم"' % (lc, R0)], **RED))
wx.conditional_formatting.add("%s%d:%s%d" % (lc, R0, lc, LR), FormulaRule(formula=['%s%d="لا"' % (lc, R0)], **GRN))
wx.freeze_panes = "C%d" % R0
wx.print_area = "A1:%s%d" % (get_column_letter(LASTCOL), LR)
wx.page_setup.orientation = "landscape"; wx.sheet_properties.pageSetUpPr.fitToPage = True; wx.page_setup.fitToHeight = 0
protect(wx)

# ================================================================ تابات المراحل (عرض تلقائي من شيت المتابعة)
WK = ["w_date", "w_done", "w_block", "w_dec", "w_from", "w_due", "w_status", "w_alert"]
ELS_RD = sum([[k + "_req", k + "_new", k + "_rd"] for k, _, _ in ELEMENTS], [])
PH_COLS = {
    1: ["cat", "ceo", "added", "brief_plan", "mr_topic", "mr_act", "mr_st", "goal", "target", "channel", "competitor", "comp_price", "desc",
        "size", "pack", "shelf", "usp", "cust", "cust_code", "requester", "req_date", "cust_spec", "sample_qty", "cust_due",
        "cons_price", "trade_price", "max_cost", "tgt_margin", "fc_qty"],
    2: ["brief_plan", "brief_act", "deadline"] + sum([[k, k + "_d"] for k, _ in ap4], []) + ["appr_n", "status", "hashem", "hashem_d",
        "mr_st", "goal", "desc", "size", "pack", "channel", "cons_price", "trade_price", "max_cost", "tgt_margin", "cust", "cust_due"],
    3: ["appr_date", "stage", "d_research", "d_proto", "d_test", "d_trial", "limit", "days_left", "trial_st",
        "i_mkt", "i_qa", "i_prod", "f_mkt", "f_qa", "f_prod",
        "t_date", "t_n", "t_rnd", "t_com", "t_taste", "t_comp", "t_texture", "t_look", "t_smell", "t_wavg", "t_res",
        "max_cost", "act_cost", "cost_var", "cost_st", "d_deadline", "d_act", "d_mgmt", "d_st", "crom", "crom_app", "pack_rd", "crit", "calc", "nextq"],
    4: ["trial_appr", "t_res", "t_wavg", "cost_st", "d_mgmt", "d_st", "base", "crom", "label", "crom_app", "crom_app_act", "mat_from"] + ELS_RD +
       ["pack_rd", "crit", "pack_act"] + ["ck%d" % i for i in range(10)] + ["ck_pct", "ready", "calc", "nextq", "month", "days_to"],
    5: ["calc", "launch_act", "diff", "eval_date", "est", "th_repeat", "th_reach", "th_vel", "th_margin", "th_returns",
        "first", "repeat", "rep_pct", "p1", "reach", "p2", "sales3", "catavg", "vel", "p3", "margin", "th4", "p4", "returns", "p5",
        "measured", "passed", "sug", "zd", "zd_date"],
    6: ["launch_act", "eval_date", "rep_pct", "p1", "reach", "p2", "vel", "p3", "margin", "p4", "returns", "p5", "passed", "sug", "zd", "zd_date"],
    7: ["stage_all", "status", "trial_st", "stage", "limit", "t_n", "t_wavg", "t_res", "max_cost", "act_cost", "cost_st", "brief_act", "appr_date"],
}
PH_ENTRY = {1: ("added", "دخل الخطة"), 2: ("brief_act", "البريف اتسلم"), 3: ("appr_date", "البريف اتعتمد"), 4: ("trial_appr", "التجارب اتعتمدت"),
            5: ("launch_act", "أول فاتورة"), 6: ("zd_date", "تاريخ القرار"), 7: None}
PH_NEXT = {1: "بيتنقل لـ (2) أول ما تكتب تاريخ تسليم البريف الفعلي",
           2: "بيتنقل لـ (3) أول ما الأربع موافقات تبقى \"موافق\" (مرفوض = يروح متوقف)",
           3: "بيتنقل لـ (4) أول ما تكتب تاريخ اعتماد التجارب الفعلي (فشل التذوق أو المرحلة \"فشل/متوقف\" = يروح متوقف)",
           4: "بيتنقل لـ (5) أول ما تكتب النزول الفعلي (أول فاتورة)",
           5: "بيتنقل لـ (6) أول ما تكتب قرار زياد بعد التقييم",
           6: "أرشيف المنتجات اللي اتقيّمت",
           7: "المنتجات الفاشلة أو المرفوضة أو المتوقفة — بتتحسب من طاقة الربع"}
TABC = ["2F75B5", "7030A0", "C55A11", "BF8F00", "548235", "1F4E3D", "C00000"]
COLD = {c["key"]: c for c in COLS}
KEYR = rng("ph_key")
for ph, name in enumerate(PHASES, 1):
    wp = wb.create_sheet(name)
    wp.sheet_view.rightToLeft = True; wp.sheet_view.zoomScale = 85; wp.sheet_properties.tabColor = TABC[ph - 1]
    spec = [("#", "م", 5, None, "المنتج"), ("#row", "صف", 4, None, "المنتج")]
    spec += [(k, COLD[k]["head"], COLD[k]["w"], COLD[k]["fmt"], "المنتج") for k in ["code", "name", "quarter", "type", "owner", "late", "plan_alert"]]
    if PH_ENTRY[ph]:
        ek, eh = PH_ENTRY[ph]
        spec += [("#in", "دخل المرحلة (%s)" % eh, 12, "date", "المدة في المرحلة"), ("#days", "أيام في المرحلة", 9, "num", "المدة في المرحلة")]
    spec += [(k, COLD[k]["head"], COLD[k]["w"], COLD[k]["fmt"], COLD[k]["sec"]) for k in PH_COLS[ph]]
    spec += [(k, COLD[k]["head"], COLD[k]["w"], COLD[k]["fmt"], COLD[k]["sec"]) for k in WK + ["notes"]]
    NC = len(spec)
    title(wp, "%s — المنتجات اللي في المرحلة دي دلوقتي" % name,
          "عرض تلقائي من شيت \"المتابعة\" (الإدخال هناك بس). %s." % PH_NEXT[ph], min(NC, 20))
    wp.merge_cells(start_row=2, start_column=1, end_row=2, end_column=min(NC, 20))
    wp["A2"] = '="عدد المنتجات: "&COUNTIF(%s,%d)&"   |   المتأخر منها: "&COUNTIFS(%s,%d,%s,"نعم")&"   |   %s"' % (
        rng("ph_n"), ph, rng("ph_n"), ph, rng("late"), PH_NEXT[ph].replace('"', '""'))
    wp["A2"].font = Font(name="Arial", bold=True, size=10, color="404040"); wp["A2"].alignment = RIGHT
    j = 0
    while j < NC:
        e = j
        while e + 1 < NC and spec[e + 1][4] == spec[j][4]:
            e += 1
        if e > j:
            wp.merge_cells(start_row=3, start_column=j + 1, end_row=3, end_column=e + 1)
        c = wp.cell(3, j + 1, spec[j][4]); c.fill = F_SEC; c.font = BOLD; c.alignment = CENTER
        for k in range(j, e + 1):
            wp.cell(3, k + 1).border = BORDER
        j = e + 1
    for j, (k, h, w, fmt, _) in enumerate(spec):
        cell = wp.cell(4, j + 1, h); cell.fill = F_HEAD; cell.font = WHITE_B; cell.alignment = CENTER; cell.border = BORDER
        wp.column_dimensions[get_column_letter(j + 1)].width = w
    wp.row_dimensions[4].height = 62
    wp.column_dimensions["B"].hidden = True
    PL = dict((k, get_column_letter(j + 1)) for j, (k, *_ ) in enumerate(spec))
    for n in range(1, LAST - FIRST + 2):
        r = FIRST + n - 1
        for j, (k, h, w, fmt, _) in enumerate(spec):
            if k == "#":
                v = '=IF($B%d="","",%d)' % (r, n)
            elif k == "#row":
                v = '=IFERROR(MATCH(%d,%s,0),"")' % (ph * 1000 + n, KEYR)
            elif k == "#in":
                v = '=IF($B{r}="","",IF(INDEX({s},$B{r})="","",INDEX({s},$B{r})))'.format(r=r, s=rng(PH_ENTRY[ph][0]))
            elif k == "#days":
                v = '=IF(ISNUMBER({c}{r}),IF({c}{r}>TODAY_D,"",TODAY_D-{c}{r}),"")'.format(c=PL["#in"], r=r)
            else:
                v = '=IF($B{r}="","",IF(INDEX({s},$B{r})="","",INDEX({s},$B{r})))'.format(r=r, s=rng(k))
            cell = wp.cell(r, j + 1, v)
            cell.font = Font(name="Arial", size=10, bold=(k == "name")); cell.border = BORDER
            cell.alignment = RIGHT if k == "name" else CENTER
            cell.number_format = FMT[fmt]
    rr = lambda k: "%s%d:%s%d" % (PL[k], FIRST, PL[k], LAST)
    ff = lambda k: "%s%d" % (PL[k], FIRST)
    for k in PL:
        if k in TXT_CF:
            cf_text(wp, rr(k), ff(k))
        elif k in APPR_CF:
            wp.conditional_formatting.add(rr(k), FormulaRule(formula=['%s="موافق"' % ff(k)], **GRN))
            wp.conditional_formatting.add(rr(k), FormulaRule(formula=['%s="مرفوض"' % ff(k)], **RED))
        elif k.startswith("ck") and k[2:].isdigit():
            wp.conditional_formatting.add(rr(k), FormulaRule(formula=['%s="تم"' % ff(k)], **GRN))
            wp.conditional_formatting.add(rr(k), FormulaRule(formula=['%s="لم يتم"' % ff(k)], **RED))
        elif k in ("w_alert",):
            cf_text(wp, rr(k), ff(k))
    wp.conditional_formatting.add(rr("late"), FormulaRule(formula=['%s="نعم"' % ff("late")], **RED))
    wp.conditional_formatting.add(rr("late"), FormulaRule(formula=['%s="لا"' % ff("late")], **GRN))
    for k, pend in [("brief_plan", "brief_act"), ("deadline", "appr_date"), ("limit", "trial_appr"), ("d_deadline", "d_mgmt"),
                    ("calc", "launch_act"), ("pack_rd", "pack_act"), ("eval_date", "zd"), ("w_due", None)]:
        if k in PL:
            pc = ('INDEX(%s,$B%d)=""' % (rng(pend), FIRST)) if pend else '$%s%d<>"مغلق"' % (PL["w_status"], FIRST)
            cf_due(wp, rr(k), ff(k), pc)
    if "#days" in PL:
        wp.conditional_formatting.add(rr("#days"), FormulaRule(formula=['AND(ISNUMBER(%s),%s>30)' % (ff("#days"), ff("#days"))], **YEL))
    wp.freeze_panes = "E5"
    wp.auto_filter.ref = "A4:%s%d" % (get_column_letter(NC), LAST)
    protect(wp)

# ================================================================ الإعدادات
s = wb.create_sheet(SET)
s.sheet_view.rightToLeft = True
title(s, "الإعدادات — الربع، الطاقة، المدد، الأوزان، القوائم", "الخلايا الزرقا إدخال. X يحطها م/هاشم لكل ربع. اليوم 1 = أول يوم في الربع.", 16)
s.column_dimensions["A"].width = 40; s.column_dimensions["B"].width = 15; s.column_dimensions["C"].width = 3
for cl, w in zip("DEFGHIJKLMNOP", [10, 8, 6, 11, 11, 11, 11, 9, 13, 10, 10, 30, 7]):
    s.column_dimensions[cl].width = w
def kv(r, label, val, kind, fmt=None, name=None, dv=None, bold=False, lock_label=True):
    a = s.cell(r, 1, label); a.font = BOLD if bold else NORM; a.alignment = RIGHT; a.border = BORDER
    if not lock_label:
        style(a, "in"); a.alignment = RIGHT
    b = s.cell(r, 2, val); style(b, kind, fmt, bold)
    if name: dn(name, "%s$B$%d" % (PS, r))
    if dv: add_dv(s, "B%d" % r, dv)
def sec(r, text):
    s.merge_cells(start_row=r, start_column=1, end_row=r, end_column=2)
    c = s.cell(r, 1, text); c.fill = F_HEAD; c.font = WHITE_B; c.alignment = CENTER
sec(3, "الربع الحالي")
kv(4, "السنة ✎", 2027, "in", None, "CUR_YEAR"); s["B4"].number_format = "0"
kv(5, "الربع (1-4) ✎", 1, "in", None, "CUR_Q", "L_QNUM")
kv(6, "كود الربع الحالي", '="Q"&B5&"-"&B4', "f", None, "CUR_QL", bold=True)
kv(7, "ترتيب الربع", "=B4*4+B5", "f", None, "CUR_IDX")
kv(8, "بداية الربع", "=DATE(B4,(B5-1)*3+1,1)", "f", "date")
kv(9, "نهاية الربع", "=EOMONTH(B8,2)", "f", "date")
kv(10, "يوم 15 (تسليم الريسيرش والبريف)", "=B8+D_BRIEF-1", "f", "date")
kv(11, "يوم 45 (آخر ميعاد للتصميم)", "=B8+D_DESIGN-1", "f", "date")
kv(12, "طاقة الربع X (من جدول الأرباع)", '=IFERROR(INDEX(Q_X,MATCH(B6,Q_LABELS,0)),"")', "f", None, "CUR_X", bold=True)
kv(13, "حد غير المخطط في الربع ✎", 2, "in", None, "UNPL_MAX")
kv(14, "تاريخ المتابعة ✎ (فاضي = النهارده)", None, "in", "date", "FOLLOW_D", "date")
kv(15, "التاريخ المستخدم في الحسابات", '=IF(B14="",TODAY(),B14)', "f", "date", "TODAY_D", bold=True)
kv(16, "احتساب صفوف الاختبار ✎", "نعم", "in", None, "SHOW_TEST", "L_YESNO")
sec(18, "المدد (أيام تقويمية)")
for r, lab, v, nm in [(19, "يوم تسليم الريسيرش والبريف", 15, "D_BRIEF"), (20, "مهلة اعتماد البريف (48 ساعة)", 2, "D_APPR"),
                      (21, "يوم آخر ميعاد للتصميم", 45, "D_DESIGN"), (22, "الكرومالين بعد التصميم", 10, "D_CROM"),
                      (23, "تسجيل الليبل (بالتوازي)", 7, "D_LABEL"), (24, "اعتماد الكرومالين", 3, "D_CROMAPP"),
                      (25, "تنبيه أصفر لو باقي أقل من (يوم)", 7, "D_WARN")]:
    kv(r, lab + " ✎", v, "in", None, nm)
sec(27, "عناصر التغليف: المدة بعد اعتماد الكرومالين لو جديد (الموجود = 0)")
for i, (k, h, d) in enumerate(ELEMENTS):
    kv(28 + i, h, d, "in", lock_label=(i != 6))
dn("EL_NAMES", "%s$A$28:$A$34" % PS); dn("EL_DUR", "%s$B$28:$B$34" % PS)
sec(36, "التذوق")
for i, (nm, lab, w) in enumerate([("W_TASTE", "وزن الطعم", .30), ("W_COMP", "وزن المقارنة بالمنافس", .25), ("W_TEXTURE", "وزن القوام", .20),
                                   ("W_LOOK", "وزن الشكل", .15), ("W_SMELL", "وزن الرائحة", .10)]):
    kv(37 + i, lab + " ✎", w, "in", "pct", nm)
kv(42, "مجموع الأوزان (لازم 100%)", "=SUM(B37:B41)", "f", "pct")
kv(43, "القبول: المتوسط المرجح ≥ ✎", 4, "in", "dec", "PASS_AVG")
kv(44, "القبول: مفيش معيار أقل من ✎", 3, "in", "dec", "PASS_MIN")
kv(45, "أقل عدد متذوقين ✎", 5, "in", None, "MIN_TASTERS")
sec(47, "قرار ما بعد الإطلاق (بعدد المؤشرات اللي عدّت من 5)")
kv(48, "استمرار لو عدّى على الأقل ✎", 4, "in", None, "EV_CONT")
kv(49, "تعديل لو عدّى على الأقل (أقل = إيقاف) ✎", 2, "in", None, "EV_MOD")
s.merge_cells("D3:P3")
c = s["D3"]; c.value = "جدول الأرباع — X ✎ لكل ربع. المخطط يشمل طلبات العملاء F02."; c.fill = F_HEAD; c.font = WHITE_B; c.alignment = CENTER
for j, h in enumerate(["الربع", "السنة ✎", "رقم ✎", "البداية", "النهاية", "يوم 15", "يوم 45", "الطاقة X ✎", "قفل الخطة ✎",
                       "المخطط", "غير المخطط", "تنبيه الربع", "ترتيب"]):
    cell = s.cell(4, 4 + j, h); cell.fill = F_SEC; cell.font = BOLD; cell.alignment = CENTER; cell.border = BORDER
s.row_dimensions[4].height = 30
for n, r in enumerate(range(5, 17)):
    y, q = 2027 + n // 4, n % 4 + 1
    vals = [('="Q"&F%d&"-"&E%d' % (r, r), "f", None), (y, "in", None), (q, "in", None),
            ("=DATE(E%d,(F%d-1)*3+1,1)" % (r, r), "f", "date"), ("=EOMONTH(G%d,2)" % r, "f", "date"),
            ("=G%d+D_BRIEF-1" % r, "f", "date"), ("=G%d+D_DESIGN-1" % r, "f", "date"),
            (8 if n == 0 else None, "in", None), (None, "in", "date"),
            ("=SUMIFS(%s,%s,D%d)" % (rng("cap"), rng("quarter"), r), "f", None),
            ("=SUMIFS(%s,%s,D%d)" % (rng("unpl"), rng("quarter"), r), "f", None),
            ('=TRIM(IF(AND(ISNUMBER(K%d),M%d>K%d),"المخطط تعدّى X. ","")&IF(N%d>UNPL_MAX,"غير المخطط تعدّى الحد.",""))' % (r, r, r, r), "f", None),
            ("=E%d*4+F%d" % (r, r), "f", None)]
    for j, (v, kind, fmt) in enumerate(vals):
        style(s.cell(r, 4 + j, v), kind, fmt)
add_dv(s, "L5:L16", "date")
for nm, cl in [("Q_LABELS", "D"), ("Q_START", "G"), ("Q_END", "H"), ("Q_D15", "I"), ("Q_D45", "J"), ("Q_X", "K"),
               ("Q_LOCK", "L"), ("Q_PLANNED", "M"), ("Q_UNPL", "N"), ("Q_IDX", "P")]:
    dn(nm, "%s$%s$5:$%s$16" % (PS, cl, cl))
cf_text(s, "O5:O16", "O5")
s.conditional_formatting.add("M5:M16", FormulaRule(formula=["AND(ISNUMBER(K5),M5>K5)"], **RED))
s.conditional_formatting.add("N5:N16", FormulaRule(formula=["N5>UNPL_MAX"], **RED))
s.conditional_formatting.add("B42", FormulaRule(formula=["ROUND(B42,4)<>1"], **RED))
# القوائم (عمود R وبعده)
for j, (nm, vals) in enumerate(LISTS.items()):
    cl = get_column_letter(18 + j)
    h = s.cell(18, 18 + j, nm.replace("L_", "")); h.fill = F_HEAD; h.font = WHITE_B; h.alignment = CENTER
    s.column_dimensions[cl].width = 20
    for i2, v in enumerate(vals):
        style(s.cell(19 + i2, 18 + j, v), "in")
    dn(nm, "%s$%s$19:$%s$%d" % (PS, cl, cl, 18 + len(vals)))
s.merge_cells(start_row=17, start_column=18, end_row=17, end_column=18 + len(LISTS) - 1)
c = s.cell(17, 18, "القوائم المنسدلة (تتعدل)"); c.fill = F_SEC; c.font = BOLD; c.alignment = CENTER
s.merge_cells("D19:P25")
c = s["D19"]
c.value = ("قواعد الطاقة: المنتج المعتمد في الخطة يتنفذ في نفس الربع • طلبات العملاء F02 من ضمن X • غير المخطط حد أقصى 2 زيادة على X وبطلب الرئيس التنفيذي بس — "
           "التالت أحمر • طلب عميل في نص الربع يستنى الربع الجاي أو ياخد مكان غير مخطط باعتماد الرئيس التنفيذي • أي تعديل بعد قفل الخطة يدخل الربع التالي • "
           "المنتج الفاشل بيتحسب من الطاقة • اختبار الصلاحية خارج النظام.")
c.alignment = Alignment(horizontal="right", vertical="top", wrap_text=True); c.font = Font(name="Arial", size=10, color="404040")
protect(s)

# ================================================================ صفوف اختبار القبول
D = lambda d, m, y: dt.datetime(y, m, d)
def setv(k, r, v): ws["%s%d" % (L[k], r)] = v
for i, (code, name, els) in enumerate([("TEST-27Q1-01", "[اختبار] منتج باستيكر + كرتونة", {"st": "جديد", "ct": "جديد"}),
                                       ("TEST-27Q1-02", "[اختبار] منتج بكوبايات + كرتونة", {"cp": "جديد", "ct": "جديد"})]):
    r = FIRST + i
    for k, v in [("code", code), ("name", name), ("test", "نعم"), ("quarter", "Q1-2027"), ("type", T_PLAN), ("added", D(1, 1, 2027)),
                 ("cat", "ألبان"), ("owner", "زياد"), ("brief_act", D(15, 1, 2027)), ("hashem", "نعم"), ("hashem_d", D(15, 1, 2027)),
                 ("stage", "Approved"), ("trial_appr", D(20, 3, 2027)), ("d_act", D(14, 2, 2027)), ("d_mgmt", D(14, 2, 2027)),
                 ("notes", "صف اختبار قبول — امسحه قبل التشغيل الفعلي")]:
        setv(k, r, v)
    for k, _ in ap4:
        setv(k, r, "موافق"); setv(k + "_d", r, D(17, 1, 2027))
    for k, _, _ in ELEMENTS:
        setv(k + "_req", r, "نعم" if k in els else "لا")
        if k in els:
            setv(k + "_new", r, els[k])

wb.active = 0
wb.calculation.fullCalcOnLoad = True
wb.save(OUT)
json.dump(L, open("columns.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("saved", OUT, "| columns:", len(COLS))
