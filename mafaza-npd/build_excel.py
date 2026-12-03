# -*- coding: utf-8 -*-
"""
مولّد نظام متابعة المنتجات الجديدة — مفازا للأغذية
يبني: 1) الإكسيل التفصيلي (بالمعادلات)  2) يرجّع تعريف الأعمدة لسكربت التصدير.
تشغيل:  python3 build_excel.py
"""
import datetime as dt
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, Protection
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from openpyxl.workbook.defined_name import DefinedName

OUT = "مفازا_المنتجات_الجديدة_تفصيلي.xlsx"
PASSWORD = "mafaza2027"
FIRST, LAST = 5, 64          # صفوف المنتجات (60 منتج)
N_TASTE, N_WEEK, N_MR = 400, 300, 60

# ---------------------------------------------------------------- styles
F_HEAD = PatternFill("solid", fgColor="1F4E3D")
F_SEC = PatternFill("solid", fgColor="B7D3C6")
F_IN = PatternFill("solid", fgColor="DDEBF7")      # خلايا إدخال
F_FX = PatternFill("solid", fgColor="F2F2F2")      # خلايا معادلات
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

DATE_FMT = "dd/mm/yyyy"
FMT = {"date": DATE_FMT, "pct": "0%", "money": "#,##0.00", "num": "#,##0", "dec": "0.00", "text": "@", None: "General"}

# ---------------------------------------------------------------- lists
T_PLAN = "مخطط"
T_CUST = "طلب عميل F02 (ضمن الطاقة)"
T_CEO = "غير مخطط - طلب الرئيس التنفيذي"
T_CUSTX = "طلب عميل F02 - مكان غير مخطط"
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
    "L_DEPT": ["R&D", "القطاع التجاري", "أخرى"],
    "L_Q": ["1", "2", "3", "4"],
}
ELEMENTS = [("st", "استيكر", 30), ("bd", "باند / شرنك", 30), ("cp", "كوبايات", 90), ("ct", "كرتونة خارجية", 20),
            ("vc", "فاكيوم", 0), ("jr", "برطمانات", 0), ("ot", "عنصر آخر", 0)]
CHECKLIST = ["Approved BOM", "التكلفة النهائية", "التسعير النهائي", "التصميم", "خطة التسويق", "خطة المشتريات والإنتاج",
             "Batch Card و SOPs", "مواصفات الخامات والمنتج", "التراخيص والبيانات القانونية", "خطة البيع والتوزيع"]

SN = {"set": "الإعدادات", "b": "البريف", "r": "R&D", "t": "التذوق", "d": "التصميم والتغليف", "l": "الإطلاق",
      "m": "الماركت ريسيرش", "w": "التحديث الأسبوعي", "e": "تقييم ما بعد الإطلاق", "x": "للإدارة", "lst": "القوائم"}
P = {k: "'%s'!" % v for k, v in SN.items()}

# ---------------------------------------------------------------- column definitions
# (key, header, section, kind in/f, width, fmt, validation, formula)
def C(key, head, sec, kind="in", w=14, fmt=None, dv=None, f=None):
    return dict(key=key, head=head, sec=sec, kind=kind, w=w, fmt=fmt, dv=dv, f=f)

ap4 = [("s_sales", "المبيعات"), ("s_mkt", "التسويق"), ("s_ops", "التشغيل (م/محمد نوفل)"), ("s_mgmt", "الإدارة العليا (عمر حجازي)")]

BRIEF = [
    C("code", "كود البريف", "بيانات أساسية", w=16),
    C("test", "صف اختبار؟", "بيانات أساسية", w=9, dv="L_YESNO"),
    C("quarter", "الربع", "بيانات أساسية", w=10, dv="Q_LABELS"),
    C("type", "نوع الإدراج", "بيانات أساسية", w=24, dv="L_TYPES"),
    C("ceo", "اعتماد الرئيس التنفيذي (لغير المخطط)", "بيانات أساسية", w=13, dv="L_YESNO"),
    C("added", "تاريخ الإدراج في الخطة", "بيانات أساسية", w=12, fmt="date", dv="date"),
    C("name", "اسم المنتج", "بيانات أساسية", w=28),
    C("cat", "الفئة", "بيانات أساسية", w=12, dv="L_CATS"),
    C("owner", "المسؤول", "بيانات أساسية", w=14),
    # أقسام البريف
    C("goal", "الهدف من المنتج / الفرصة", "البريف", w=26),
    C("target", "الشريحة المستهدفة", "البريف", w=20),
    C("channel", "القناة", "البريف", w=14, dv="L_CHANNELS"),
    C("competitor", "المنافس الرئيسي", "البريف", w=16),
    C("comp_price", "سعر المنافس للمستهلك (جنيه)", "البريف", w=12, fmt="money"),
    C("desc", "وصف المنتج (الطعم / القوام / المكونات)", "البريف", w=30),
    C("size", "الحجم / الوزن", "البريف", w=11),
    C("pack", "نوع العبوة", "البريف", w=12),
    C("shelf", "الصلاحية المطلوبة (يوم)", "البريف", w=10, fmt="num"),
    C("usp", "الميزة التنافسية", "البريف", w=22),
    # F02
    C("cust", "اسم العميل", "بيانات العميل (F02)", w=18),
    C("cust_code", "كود العميل", "بيانات العميل (F02)", w=11),
    C("requester", "مقدم الطلب / المندوب", "بيانات العميل (F02)", w=14),
    C("req_date", "تاريخ طلب العينة", "بيانات العميل (F02)", w=12, fmt="date", dv="date"),
    C("cust_spec", "مواصفات العميل الخاصة", "بيانات العميل (F02)", w=24),
    C("sample_qty", "كمية العينة المطلوبة", "بيانات العميل (F02)", w=10),
    C("cust_due", "التاريخ المطلوب للعميل", "بيانات العميل (F02)", w=12, fmt="date", dv="date"),
    # الاقتصاديات
    C("cons_price", "سعر المستهلك المستهدف (جنيه)", "الاقتصاديات", w=12, fmt="money"),
    C("trade_price", "سعر البيع للتاجر (جنيه)", "الاقتصاديات", w=12, fmt="money"),
    C("max_cost", "أقصى تكلفة مسموحة (جنيه)", "الاقتصاديات", w=12, fmt="money"),
    C("tgt_margin", "الهامش المستهدف %", "الاقتصاديات", "f", 10, "pct",
      f='=IF(OR({trade_price}{r}="",{max_cost}{r}=""),"",({trade_price}{r}-{max_cost}{r})/{trade_price}{r})'),
    C("fc_qty", "الكمية المتوقعة شهرياً (للتخطيط فقط)", "الاقتصاديات", w=12, fmt="num"),
    # التسليم
    C("brief_plan", "تسليم الريسيرش والبريف المستهدف (يوم 15)", "التسليم والاعتماد", "f", 13, "date",
      f='=IF({code}{r}="","",IFERROR(INDEX(Q_D15,MATCH({quarter}{r},Q_LABELS,0)),""))'),
    C("brief_act", "تسليم البريف الفعلي", "التسليم والاعتماد", w=12, fmt="date", dv="date"),
    C("deadline", "مهلة الاعتماد (التسليم + 48 ساعة)", "التسليم والاعتماد", "f", 13, "date",
      f='=IF(OR({code}{r}="",AND({brief_act}{r}="",{brief_plan}{r}="")),"",IF({brief_act}{r}<>"",{brief_act}{r},{brief_plan}{r})+D_APPR)'),
]
for k, h in ap4:
    BRIEF.append(C(k, "موافقة " + h, "الاعتمادات الأربعة", w=12, dv="L_APPR"))
    BRIEF.append(C(k + "_d", "تاريخ موافقة " + h, "الاعتمادات الأربعة", w=12, fmt="date", dv="date"))
BRIEF += [
    C("hashem", "م/هاشم: استلام وجدوى فنية", "R&D (ليس من الأربعة)", w=12, dv="L_YESNO"),
    C("hashem_d", "تاريخ توقيع م/هاشم", "R&D (ليس من الأربعة)", w=12, fmt="date", dv="date"),
    C("appr_n", "عدد الموافقات (من 4)", "حالة البريف", "f", 9, "num",
      f='=IF({code}{r}="","",({s_sales}{r}="موافق")+({s_mkt}{r}="موافق")+({s_ops}{r}="موافق")+({s_mgmt}{r}="موافق"))'),
    C("appr_date", "تاريخ اعتماد البريف", "حالة البريف", "f", 12, "date",
      f='=IF({code}{r}="","",IF({appr_n}{r}=4,MAX({s_sales_d}{r},{s_mkt_d}{r},{s_ops_d}{r},{s_mgmt_d}{r}),""))'),
    C("status", "حالة البريف", "حالة البريف", "f", 18,
      f='=IF({code}{r}="","",IF({brief_act}{r}="","مسودة / لم يُسلّم",IF(OR({s_sales}{r}="مرفوض",{s_mkt}{r}="مرفوض",{s_ops}{r}="مرفوض",{s_mgmt}{r}="مرفوض"),"مرفوض",IF({appr_n}{r}=4,IF({appr_date}{r}>{deadline}{r},"معتمد (بعد المهلة)","معتمد"),IF(TODAY_D>{deadline}{r},"متأخر عن 48 ساعة","قيد الاعتماد")))))'),
    C("to_rnd", "يدخل R&D؟", "حالة البريف", "f", 9,
      f='=IF({code}{r}="","",IF(LEFT({status}{r},5)="معتمد","نعم","لا"))'),
    # حدود التقييم
    C("th_repeat", "حد تكرار الطلب %", "حدود تقييم ما بعد الإطلاق (زياد)", w=10, fmt="pct"),
    C("th_reach", "حد الانتشار (عدد عملاء / منافذ)", "حدود تقييم ما بعد الإطلاق (زياد)", w=11, fmt="num"),
    C("th_vel", "حد سرعة البيع (× متوسط الفئة)", "حدود تقييم ما بعد الإطلاق (زياد)", w=11, fmt="dec"),
    C("th_margin", "حد الهامش الفعلي % (فاضي = المستهدف)", "حدود تقييم ما بعد الإطلاق (زياد)", w=11, fmt="pct"),
    C("th_returns", "أقصى مرتجعات وهالك %", "حدود تقييم ما بعد الإطلاق (زياد)", w=10, fmt="pct"),
    C("notes", "ملاحظات", "حدود تقييم ما بعد الإطلاق (زياد)", w=24),
    # تنبيه الخطة + مساعدات
    C("cnt", "يُحتسب (1/0)", "مساعدات (لا تعدّل)", "f", 8, "num",
      f='=IF({code}{r}="",0,IF(AND({test}{r}="نعم",SHOW_TEST<>"نعم"),0,1))'),
    C("cap", "من الطاقة X", "مساعدات (لا تعدّل)", "f", 8, "num",
      f='=IF(AND({cnt}{r}=1,OR({type}{r}="%s",{type}{r}="%s")),1,0)' % (T_PLAN, T_CUST)),
    C("unpl", "غير مخطط", "مساعدات (لا تعدّل)", "f", 8, "num",
      f='=IF(AND({cnt}{r}=1,OR({type}{r}="%s",{type}{r}="%s")),1,0)' % (T_CEO, T_CUSTX)),
    C("qidx", "ترتيب الربع", "مساعدات (لا تعدّل)", "f", 8, "num",
      f='=IF({code}{r}="","",IFERROR(INDEX(Q_IDX,MATCH({quarter}{r},Q_LABELS,0)),""))'),
    C("mgmt_in", "يظهر للإدارة", "مساعدات (لا تعدّل)", "f", 8, "num",
      f='=IF(OR({cnt}{r}=0,{qidx}{r}=""),0,IF({qidx}{r}=CUR_IDX,1,IF(AND({qidx}{r}<CUR_IDX,%s{l_launch_act}{r}="",%s{r_stage}{r}<>"فشل",%s{r_stage}{r}<>"متوقف"),1,0)))' % (P["l"], P["r"], P["r"])),
    C("mgmt_ord", "ترتيب الإدارة", "مساعدات (لا تعدّل)", "f", 8, "num",
      f='=IF({mgmt_in}{r}=1,SUM({mgmt_in}$%d:{mgmt_in}{r}),"")' % FIRST),
    C("plan_alert", "تنبيه الخطة", "تنبيه الخطة", "f", 30,
      f='=IF({code}{r}="","",IF(AND({unpl}{r}=1,COUNTIFS({quarter}$%d:{quarter}{r},{quarter}{r},{unpl}$%d:{unpl}{r},1)>UNPL_MAX),"تجاوز حد غير المخطط (منتج ثالث)",IF(AND({cap}{r}=1,COUNTIFS({quarter}$%d:{quarter}{r},{quarter}{r},{cap}$%d:{cap}{r},1)>IFERROR(INDEX(Q_X,MATCH({quarter}{r},Q_LABELS,0)),0)),"تجاوز طاقة الربع X",IF(AND({cap}{r}=1,{added}{r}<>"",ISNUMBER(IFERROR(INDEX(Q_LOCK,MATCH({quarter}{r},Q_LABELS,0)),"")),{added}{r}>IFERROR(INDEX(Q_LOCK,MATCH({quarter}{r},Q_LABELS,0)),"")),"اتضاف بعد قفل الخطة: يدخل الربع التالي",IF(AND({unpl}{r}=1,{ceo}{r}<>"نعم"),"ناقص اعتماد الرئيس التنفيذي","")))))' % (FIRST, FIRST, FIRST, FIRST)),
]

def pull(key_src, sheet="b", fmt=None, w=14, head=None, sec="المنتج"):
    return C("p_" + key_src, head, sec, "f", w, fmt,
             f='=IF(%s{b_code}{r}="","",%s{%s_%s}{r})' % (P["b"], P[sheet], sheet, key_src))

def head_cols(extra_cat=False, extra_owner=False):
    cols = [C("code", "كود البريف", "المنتج", "f", 16, f='=IF(%s{b_code}{r}="","",%s{b_code}{r})' % (P["b"], P["b"])),
            pull("name", head="اسم المنتج", w=26), pull("quarter", head="الربع", w=10)]
    if extra_cat:
        cols.append(pull("cat", head="الفئة", w=11))
    if extra_owner:
        cols.append(pull("owner", head="المسؤول", w=13))
    return cols

# R&D
RND = head_cols(extra_cat=True) + [
    pull("status", head="حالة البريف", w=16),
    C("stage", "المرحلة الحالية (SOP)", "المرحلة", w=15, dv="L_STAGES"),
    C("d_research", "بداية Research", "تواريخ المراحل", w=12, fmt="date", dv="date"),
    C("d_proto", "بداية Prototype", "تواريخ المراحل", w=12, fmt="date", dv="date"),
    C("d_test", "بداية Test (Analysis)", "تواريخ المراحل", w=12, fmt="date", dv="date"),
    C("d_trial", "بداية Trial", "تواريخ المراحل", w=12, fmt="date", dv="date"),
    C("limit", "حد التجارب (آخر يوم في الربع)", "التجارب", "f", 13, "date",
      f='=IF({code}{r}="","",IFERROR(INDEX(Q_END,MATCH({p_quarter}{r},Q_LABELS,0)),""))'),
    C("trial_appr", "تاريخ اعتماد التجارب الفعلي (Approved)", "التجارب", w=13, fmt="date", dv="date"),
    C("i_mkt", "العينة المبدئية: التسويق", "موافقة العينة المبدئية", w=11, dv="L_APPR"),
    C("i_qa", "العينة المبدئية: الجودة", "موافقة العينة المبدئية", w=11, dv="L_APPR"),
    C("i_prod", "العينة المبدئية: الإنتاج", "موافقة العينة المبدئية", w=11, dv="L_APPR"),
    C("f_mkt", "العينة النهائية: التسويق", "موافقة العينة النهائية", w=11, dv="L_APPR"),
    C("f_qa", "العينة النهائية: الجودة", "موافقة العينة النهائية", w=11, dv="L_APPR"),
    C("f_prod", "العينة النهائية: الإنتاج", "موافقة العينة النهائية", w=11, dv="L_APPR"),
]
TASTE_KEYS = [("taste", "الطعم", "E"), ("comp", "المقارنة بالمنافس", "F"), ("texture", "القوام", "G"), ("look", "الشكل", "H"), ("smell", "الرائحة", "I")]
TR = "%s$A$6:$A$%d" % (P["t"], 5 + N_TASTE)
RND += [
    C("t_n", "عدد المتذوقين", "التذوق (محسوب من شيت التذوق)", "f", 9, "num",
      f='=IF({code}{r}="","",COUNTIF(%s,{code}{r}))' % TR),
]
for k, h, col in TASTE_KEYS:
    RND.append(C("t_" + k, "متوسط " + h, "التذوق (محسوب من شيت التذوق)", "f", 9, "dec",
                 f='=IF(OR({code}{r}="",{t_n}{r}=0),"",AVERAGEIFS(%s$%s$6:$%s$%d,%s,{code}{r}))' % (P["t"], col, col, 5 + N_TASTE, TR)))
RND += [
    C("t_wavg", "المتوسط المرجح", "التذوق (محسوب من شيت التذوق)", "f", 9, "dec",
      f='=IF(OR({code}{r}="",{t_n}{r}=0),"",{t_taste}{r}*W_TASTE+{t_comp}{r}*W_COMP+{t_texture}{r}*W_TEXTURE+{t_look}{r}*W_LOOK+{t_smell}{r}*W_SMELL)'),
    C("t_res", "نتيجة التذوق", "التذوق (محسوب من شيت التذوق)", "f", 16,
      f='=IF(OR({code}{r}="",{t_n}{r}=0),"",IF({t_n}{r}<MIN_TASTERS,"ناقص متذوقين (أقل من 5)",IF(OR(COUNTIFS(%s,{code}{r},%s$D$6:$D$%d,"R&D")=0,COUNTIFS(%s,{code}{r},%s$D$6:$D$%d,"القطاع التجاري")=0),"ناقص حضور R&D أو التجاري",IF(AND({t_wavg}{r}>=PASS_AVG,MIN({t_taste}{r},{t_comp}{r},{t_texture}{r},{t_look}{r},{t_smell}{r})>=PASS_MIN),"مقبول","مرفوض"))))' % (TR, P["t"], 5 + N_TASTE, TR, P["t"], 5 + N_TASTE)),
    C("act_cost", "التكلفة الفعلية (جنيه)", "التكلفة", w=11, fmt="money"),
    pull("max_cost", head="أقصى تكلفة (من البريف)", w=11, fmt="money", sec="التكلفة"),
    C("cost_var", "الفرق (جنيه)", "التكلفة", "f", 10, "money",
      f='=IF(OR({act_cost}{r}="",{p_max_cost}{r}=""),"",{act_cost}{r}-{p_max_cost}{r})'),
    C("cost_st", "حالة التكلفة", "التكلفة", "f", 14,
      f='=IF({cost_var}{r}="","",IF({cost_var}{r}<=0,"ضمن الحد","تجاوز أقصى تكلفة"))'),
]
for i, h in enumerate(CHECKLIST):
    RND.append(C("ck%d" % i, h, "تشيك ليست الاعتماد قبل الإطلاق", w=11, dv="L_CHECK"))
RND += [
    C("ck_pct", "اكتمال التشيك ليست %", "تشيك ليست الاعتماد قبل الإطلاق", "f", 10, "pct",
      f='=IF({code}{r}="","",IFERROR(COUNTIF({ck0}{r}:{ck9}{r},"تم")/(10-COUNTIF({ck0}{r}:{ck9}{r},"لا ينطبق")),""))'),
    C("trial_st", "حالة التجارب", "النتيجة", "f", 20,
      f='=IF({code}{r}="","",IF(OR({stage}{r}="فشل",{t_res}{r}="مرفوض"),"فشل (يُحتسب من الطاقة)",IF({trial_appr}{r}<>"","معتمدة",IF(AND(ISNUMBER({limit}{r}),TODAY_D>{limit}{r}),"متأخر — الربع خلص",IF(%s{b_to_rnd}{r}<>"نعم","في انتظار اعتماد البريف","في التجارب")))))' % P["b"]),
    C("days_left", "أيام متبقية على حد التجارب", "النتيجة", "f", 10, "num",
      f='=IF(OR({code}{r}="",{trial_appr}{r}<>"",NOT(ISNUMBER({limit}{r}))),"",{limit}{r}-TODAY_D)'),
    C("ready", "جاهز للإطلاق؟ (تجارب + تذوق + تشيك ليست)", "النتيجة", "f", 13,
      f='=IF({code}{r}="","",IF(AND({trial_appr}{r}<>"",{t_res}{r}="مقبول",{ck_pct}{r}=1),"نعم","لا"))'),
    C("notes", "ملاحظات R&D", "النتيجة", w=24),
]

# Design & packaging
DES = head_cols() + [
    C("deadline", "آخر ميعاد للتصميم (يوم 45)", "التصميم", "f", 13, "date",
      f='=IF({code}{r}="","",IFERROR(INDEX(Q_D45,MATCH({p_quarter}{r},Q_LABELS,0)),""))'),
    C("act", "تنفيذ التصميم الفعلي", "التصميم", w=12, fmt="date", dv="date"),
    C("mgmt", "اعتماد الإدارة للتصميم", "التصميم", w=12, fmt="date", dv="date"),
    C("st", "حالة التصميم", "التصميم", "f", 20,
      f='=IF({code}{r}="","",IF({mgmt}{r}<>"",IF({mgmt}{r}>{deadline}{r},"اتعتمد بعد يوم 45","معتمد في الميعاد"),IF(AND(ISNUMBER({deadline}{r}),TODAY_D>{deadline}{r}),"متأخر — عدّى يوم 45",IF({act}{r}<>"","منفذ — مستني اعتماد الإدارة","قيد التنفيذ"))))'),
    C("base", "أساس السلسلة (الفعلي أو آخر ميعاد)", "سلسلة التغليف", "f", 12, "date",
      f='=IF({code}{r}="","",IF({act}{r}<>"",{act}{r},{deadline}{r}))'),
    C("crom", "الكرومالين (+10)", "سلسلة التغليف", "f", 12, "date", f='=IF({base}{r}="","",{base}{r}+D_CROM)'),
    C("label", "تسجيل الليبل (+7 بالتوازي)", "سلسلة التغليف", "f", 12, "date", f='=IF({base}{r}="","",{base}{r}+D_LABEL)'),
    C("crom_app", "اعتماد الكرومالين (+3)", "سلسلة التغليف", "f", 12, "date", f='=IF({crom}{r}="","",{crom}{r}+D_CROMAPP)'),
    C("mat_from", "طلب الخامات من", "سلسلة التغليف", "f", 12, "date",
      f='=IF({code}{r}="","",IF({mgmt}{r}<>"",{mgmt}{r},{deadline}{r}))'),
]
for i, (k, h, d) in enumerate(ELEMENTS):
    sec = "عنصر %d: %s" % (i + 1, h)
    DES += [
        C(k + "_req", h + ": مطلوب؟", sec, w=9, dv="L_YESNO"),
        C(k + "_new", h + ": جديد / موجود", sec, w=9, dv="L_NEWEX"),
        C(k + "_rd", h + ": جاهز في", sec, "f", 12, "date",
          f='=IF(OR({crom_app}{r}="",{%s_req}{r}<>"نعم"),"",{crom_app}{r}+IF({%s_new}{r}="موجود",0,INDEX(EL_DUR,%d)))' % (k, k, i + 1)),
    ]
rd_list = ",".join("{%s_rd}{r}" % k for k, _, _ in ELEMENTS)
crit = '""'
for i, (k, h, d) in reversed(list(enumerate(ELEMENTS))):
    crit = 'IF({%s_rd}{r}={pack}{r},INDEX(EL_NAMES,%d),%s)' % (k, i + 1, crit)
DES += [
    C("pack", "جاهزية التغليف", "النتيجة", "f", 13, "date",
      f='=IF({code}{r}="","",IF(COUNT(%s)=0,"لم تُحدد العناصر",MAX(%s)))' % (rd_list, rd_list)),
    C("crit", "العنصر الحاكم", "النتيجة", "f", 13, f='=IF(NOT(ISNUMBER({pack}{r})),"",%s)' % crit),
    C("mat_ready", "الخامات جاهزة في", "النتيجة", "f", 12, "date", f='=IF(ISNUMBER({pack}{r}),{pack}{r},"")'),
    C("notes", "ملاحظات", "النتيجة", w=22),
]

# Launch
LAU = head_cols(extra_cat=True, extra_owner=True) + [
    C("trial_st", "حالة التجارب", "المدخلات", "f", 18, f='=IF({code}{r}="","",%s{r_trial_st}{r})' % P["r"]),
    C("trial_appr", "اعتماد التجارب الفعلي", "المدخلات", "f", 12, "date",
      f='=IF(OR({code}{r}="",%s{r_trial_appr}{r}=""),"",%s{r_trial_appr}{r})' % (P["r"], P["r"])),
    C("pack", "جاهزية التغليف", "المدخلات", "f", 12, "date",
      f='=IF({code}{r}="","",IF(ISNUMBER(%s{d_pack}{r}),%s{d_pack}{r},""))' % (P["d"], P["d"])),
    C("calc", "ميعاد النزول المحسوب (أول إنتاج = أول فاتورة)", "ميعاد النزول", "f", 16, "date",
      f='=IF({code}{r}="","",IF({trial_appr}{r}="",IF(LEFT({trial_st}{r},3)="فشل","فشل",IF(LEFT({trial_st}{r},5)="متأخر","متأخر",IF({trial_st}{r}="في انتظار اعتماد البريف","في انتظار البريف","في التجارب"))),MAX({trial_appr}{r},{pack}{r})))'),
    C("nextq", "تنبيه الربع", "ميعاد النزول", "f", 18,
      f='=IF(ISNUMBER({calc}{r}),IF({calc}{r}>IFERROR(INDEX(Q_END,MATCH({p_quarter}{r},Q_LABELS,0)),{calc}{r}),"هينزل في الربع التالي",""),"")'),
    C("lq", "ربع النزول", "ميعاد النزول", "f", 10,
      f='=IF(ISNUMBER({calc}{r}),"Q"&ROUNDUP(MONTH({calc}{r})/3,0)&"-"&YEAR({calc}{r}),"")'),
    C("month", "شهر النزول المتوقع", "ميعاد النزول", "f", 14,
      f='=IF({code}{r}="","",IF(ISNUMBER({calc}{r}),INDEX(L_MONTHS,MONTH({calc}{r}))&" "&YEAR({calc}{r}),{calc}{r}))'),
    C("launch_act", "النزول الفعلي (أول فاتورة)", "الفعلي", w=13, fmt="date", dv="date"),
    C("diff", "الفرق بالأيام (فعلي - محسوب)", "الفعلي", "f", 10, "num",
      f='=IF(AND(ISNUMBER({calc}{r}),{launch_act}{r}<>""),{launch_act}{r}-{calc}{r},"")'),
    C("days_to", "أيام متبقية على النزول", "الفعلي", "f", 10, "num",
      f='=IF(AND(ISNUMBER({calc}{r}),{launch_act}{r}=""),{calc}{r}-TODAY_D,"")'),
    C("late", "متأخر؟", "الحالة", "f", 8,
      f='=IF({code}{r}="","",IF(OR({calc}{r}="متأخر",AND(ISNUMBER({diff}{r}),{diff}{r}>0),AND(ISNUMBER({days_to}{r}),{days_to}{r}<0),LEFT(%s{d_st}{r},5)="متأخر",%s{b_status}{r}="متأخر عن 48 ساعة"),"نعم","لا"))' % (P["d"], P["b"])),
    C("stage_all", "المرحلة (للإدارة)", "الحالة", "f", 22,
      f='=IF({code}{r}="","",IF({launch_act}{r}<>"","نزل السوق",IF(%s{b_to_rnd}{r}<>"نعم","البريف: "&%s{b_status}{r},IF(LEFT({trial_st}{r},3)="فشل","فشل في التجارب/التذوق",IF({trial_appr}{r}<>"","تجهيز الإطلاق (تغليف)","R&D: "&IF(%s{r_stage}{r}="","لم يبدأ",%s{r_stage}{r}))))))' % (P["b"], P["b"], P["r"], P["r"])),
    C("eval_date", "ميعاد التقييم (بعد 3 شهور)", "الحالة", "f", 12, "date",
      f='=IF({launch_act}{r}="","",EDATE({launch_act}{r},3))'),
    C("notes", "ملاحظات", "الحالة", w=22),
]

# Post-launch evaluation
EVA = head_cols(extra_cat=True) + [
    C("launch", "النزول الفعلي", "التوقيت", "f", 12, "date",
      f='=IF(OR({code}{r}="",%s{l_launch_act}{r}=""),"",%s{l_launch_act}{r})' % (P["l"], P["l"])),
    C("edate", "ميعاد التقييم", "التوقيت", "f", 12, "date", f='=IF({launch}{r}="","",EDATE({launch}{r},3))'),
    C("est", "حالة التقييم", "التوقيت", "f", 14,
      f='=IF({code}{r}="","",IF({launch}{r}="","لم ينزل بعد",IF({zd}{r}<>"","تم التقييم",IF(TODAY_D<{edate}{r},"لم يحن بعد","مستحق التقييم"))))'),
    C("first", "عملاء اشتروا أول مرة", "1) تكرار الطلب", w=10, fmt="num"),
    C("repeat", "عملاء طلبوا تاني", "1) تكرار الطلب", w=10, fmt="num"),
    C("rep_pct", "تكرار الطلب % (فعلي)", "1) تكرار الطلب", "f", 10, "pct",
      f='=IF(OR({first}{r}="",{repeat}{r}=""),"",IFERROR({repeat}{r}/{first}{r},""))'),
    C("th1", "الحد", "1) تكرار الطلب", "f", 8, "pct", f='=IF(OR({code}{r}="",%s{b_th_repeat}{r}=""),"",%s{b_th_repeat}{r})' % (P["b"], P["b"])),
    C("p1", "عدّى؟", "1) تكرار الطلب", "f", 9, f='=IF(OR({rep_pct}{r}="",{th1}{r}=""),"",IF({rep_pct}{r}>={th1}{r},"عدّى","لم يعدّ"))'),
    C("reach", "عدد العملاء / المنافذ اللي اشترت (فعلي)", "2) الانتشار", w=11, fmt="num"),
    C("th2", "الحد", "2) الانتشار", "f", 8, "num", f='=IF(OR({code}{r}="",%s{b_th_reach}{r}=""),"",%s{b_th_reach}{r})' % (P["b"], P["b"])),
    C("p2", "عدّى؟", "2) الانتشار", "f", 9, f='=IF(OR({reach}{r}="",{th2}{r}=""),"",IF({reach}{r}>={th2}{r},"عدّى","لم يعدّ"))'),
    C("sales3", "مبيعات أول 3 شهور (جنيه - فواتير)", "3) سرعة البيع", w=13, fmt="money"),
    C("catavg", "متوسط أول 3 شهور لنفس الفئة تاريخياً (جنيه)", "3) سرعة البيع", w=13, fmt="money"),
    C("vel", "سرعة البيع (فعلي ×)", "3) سرعة البيع", "f", 9, "dec",
      f='=IF(OR({sales3}{r}="",{catavg}{r}=""),"",IFERROR({sales3}{r}/{catavg}{r},""))'),
    C("th3", "الحد", "3) سرعة البيع", "f", 8, "dec", f='=IF(OR({code}{r}="",%s{b_th_vel}{r}=""),"",%s{b_th_vel}{r})' % (P["b"], P["b"])),
    C("p3", "عدّى؟", "3) سرعة البيع", "f", 9, f='=IF(OR({vel}{r}="",{th3}{r}=""),"",IF({vel}{r}>={th3}{r},"عدّى","لم يعدّ"))'),
    C("margin", "الهامش الفعلي % (من السيستم)", "4) الهامش", w=10, fmt="pct"),
    C("th4", "الحد (المستهدف في البريف)", "4) الهامش", "f", 10, "pct",
      f='=IF({code}{r}="","",IF(%s{b_th_margin}{r}<>"",%s{b_th_margin}{r},%s{b_tgt_margin}{r}))' % (P["b"], P["b"], P["b"])),
    C("p4", "عدّى؟", "4) الهامش", "f", 9, f='=IF(OR({margin}{r}="",{th4}{r}=""),"",IF({margin}{r}>={th4}{r},"عدّى","لم يعدّ"))'),
    C("returns", "المرتجعات والهالك % (فعلي)", "5) المرتجعات والهالك", w=10, fmt="pct"),
    C("th5", "الحد الأقصى", "5) المرتجعات والهالك", "f", 9, "pct", f='=IF(OR({code}{r}="",%s{b_th_returns}{r}=""),"",%s{b_th_returns}{r})' % (P["b"], P["b"])),
    C("p5", "عدّى؟", "5) المرتجعات والهالك", "f", 9, f='=IF(OR({returns}{r}="",{th5}{r}=""),"",IF({returns}{r}<={th5}{r},"عدّى","لم يعدّ"))'),
    C("measured", "مؤشرات متقاسة (من 5)", "القرار", "f", 9, "num",
      f='=IF({code}{r}="","",({p1}{r}<>"")+({p2}{r}<>"")+({p3}{r}<>"")+({p4}{r}<>"")+({p5}{r}<>""))'),
    C("passed", "مؤشرات عدّت (من 5)", "القرار", "f", 9, "num",
      f='=IF({code}{r}="","",({p1}{r}="عدّى")+({p2}{r}="عدّى")+({p3}{r}="عدّى")+({p4}{r}="عدّى")+({p5}{r}="عدّى"))'),
    C("sug", "القرار المقترح", "القرار", "f", 14,
      f='=IF({code}{r}="","",IF({measured}{r}<5,IF({launch}{r}="","","ناقص بيانات ("&{measured}{r}&"/5)"),IF({passed}{r}>=EV_CONT,"استمرار",IF({passed}{r}>=EV_MOD,"تعديل","إيقاف"))))'),
    C("zd", "قرار زياد", "القرار", w=11, dv="L_DECISION"),
    C("notes", "ملاحظات / سبب القرار", "القرار", w=26),
]

SHEETS = {"b": BRIEF, "r": RND, "d": DES, "l": LAU, "e": EVA}

# letter maps
LET = {}
for s, cols in SHEETS.items():
    for i, c in enumerate(cols):
        c["col"] = get_column_letter(i + 1)
        LET["%s_%s" % (s, c["key"])] = c["col"]


def fmt_formula(sheet_key, tmpl, r):
    local = {c["key"]: c["col"] for c in SHEETS[sheet_key]}
    m = dict(LET)
    m.update(local)
    m["r"] = r
    return tmpl.format(**m)

# ---------------------------------------------------------------- workbook
wb = Workbook()
wb.remove(wb.active)
def mk(key):
    ws = wb.create_sheet(SN[key])
    ws.sheet_view.rightToLeft = True
    ws.sheet_view.zoomScale = 90
    return ws

def dn(name, ref):
    wb.defined_names[name] = DefinedName(name, attr_text=ref)

def style(cell, kind, fmt=None, bold=False):
    cell.fill = F_IN if kind == "in" else F_FX
    cell.font = BOLD if bold else NORM
    cell.border = BORDER
    cell.alignment = CENTER
    cell.number_format = FMT.get(fmt, "General")
    cell.protection = Protection(locked=(kind != "in"))

def title(ws, text, sub, ncols):
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=min(ncols, 14))
    c = ws.cell(1, 1, text)
    c.font = Font(name="Arial", bold=True, size=14, color="FFFFFF")
    c.fill = F_TITLE
    c.alignment = RIGHT
    ws.row_dimensions[1].height = 26
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=min(ncols, 14))
    c = ws.cell(2, 1, sub)
    c.font = Font(name="Arial", italic=True, size=9, color="595959")
    c.alignment = RIGHT

def protect(ws):
    ws.protection.sheet = True
    ws.protection.password = PASSWORD
    ws.protection.formatColumns = False
    ws.protection.formatRows = False
    ws.protection.autoFilter = False
    ws.protection.sort = False

DVS = {}
def add_dv(ws, rng, kind):
    key = (ws.title, kind)
    if key not in DVS:
        if kind == "date":
            dv = DataValidation(type="date", operator="between", formula1="DATE(2025,1,1)", formula2="DATE(2035,12,31)",
                                showErrorMessage=True, errorTitle="تاريخ غير صحيح", error="اكتب تاريخ بصيغة dd/mm/yyyy")
        elif kind == "score":
            dv = DataValidation(type="whole", operator="between", formula1="1", formula2="5",
                                showErrorMessage=True, errorTitle="تقييم غير صحيح", error="التقييم من 1 لـ 5")
        else:
            dv = DataValidation(type="list", formula1="=" + kind, allow_blank=True,
                                showErrorMessage=True, errorTitle="قيمة غير مسموحة", error="اختار من القائمة")
        ws.add_data_validation(dv)
        DVS[key] = dv
    DVS[key].add(rng)

def cf_text(ws, rng, first_cell):
    """أحمر / أخضر / برتقالي حسب نص الحالة"""
    reds = ["متأخر", "تجاوز", "مرفوض", "فشل", "بعد يوم 45", "بعد المهلة", "ناقص", "لم يعدّ", "إيقاف", "عدّى يوم 45", "اتضاف بعد قفل"]
    greens = ["معتمد", "مقبول", "عدّى", "نزل السوق", "استمرار", "في الميعاد", "ضمن الحد", "تم التقييم"]
    fr = "OR(" + ",".join('ISNUMBER(SEARCH("%s",%s))' % (w, first_cell) for w in reds) + ")"
    # "عدّى" يطابق "لم يعدّ"؟ لا: الكلمتين مختلفتين. "عدّى يوم 45" محسوبة في الأحمر أولاً.
    fg = "OR(" + ",".join('ISNUMBER(SEARCH("%s",%s))' % (w, first_cell) for w in greens) + ")"
    ws.conditional_formatting.add(rng, FormulaRule(formula=[fr], stopIfTrue=True, **RED))
    ws.conditional_formatting.add(rng, FormulaRule(formula=['ISNUMBER(SEARCH("الربع التالي",%s))' % first_cell], stopIfTrue=True, **ORG))
    ws.conditional_formatting.add(rng, FormulaRule(formula=[fg], stopIfTrue=True, **GRN))

def cf_due(ws, rng, first_cell, pending):
    """أحمر لو الميعاد عدّى والمهمة مفتوحة، أصفر لو باقي أقل من 7 أيام"""
    ws.conditional_formatting.add(rng, FormulaRule(
        formula=['AND(ISNUMBER(%s),%s,%s<TODAY_D)' % (first_cell, pending, first_cell)], stopIfTrue=True, **RED))
    ws.conditional_formatting.add(rng, FormulaRule(
        formula=['AND(ISNUMBER(%s),%s,%s>=TODAY_D,%s-TODAY_D<D_WARN)' % (first_cell, pending, first_cell, first_cell)], stopIfTrue=True, **YEL))

def build_table(sk, sheet_title, sub, freeze="D5"):
    cols = SHEETS[sk]
    ws = mk(sk)
    title(ws, sheet_title, sub, len(cols))
    # section header row 3, column headers row 4
    i = 0
    while i < len(cols):
        j = i
        while j + 1 < len(cols) and cols[j + 1]["sec"] == cols[i]["sec"]:
            j += 1
        if j > i:
            ws.merge_cells(start_row=3, start_column=i + 1, end_row=3, end_column=j + 1)
        c = ws.cell(3, i + 1, cols[i]["sec"])
        c.fill = F_SEC
        c.font = BOLD
        c.alignment = CENTER
        for k in range(i, j + 1):
            ws.cell(3, k + 1).border = BORDER
        i = j + 1
    for c in cols:
        cell = ws.cell(4, cols.index(c) + 1, c["head"] + (" ✎" if c["kind"] == "in" else ""))
        cell.fill = F_HEAD
        cell.font = WHITE_B
        cell.alignment = CENTER
        cell.border = BORDER
        ws.column_dimensions[c["col"]].width = c["w"]
    ws.row_dimensions[4].height = 58
    for r in range(FIRST, LAST + 1):
        for c in cols:
            cell = ws["%s%d" % (c["col"], r)]
            if c["kind"] == "f":
                cell.value = fmt_formula(sk, c["f"], r)
            style(cell, c["kind"], c["fmt"])
    for c in cols:
        rng = "%s%d:%s%d" % (c["col"], FIRST, c["col"], LAST)
        if c["dv"]:
            add_dv(ws, rng, c["dv"])
    ws.freeze_panes = freeze
    ws.auto_filter.ref = "A4:%s%d" % (cols[-1]["col"], LAST)
    protect(ws)
    return ws

def L(sk, key):
    return [c for c in SHEETS[sk] if c["key"] == key][0]["col"]

# ================================================================ الإعدادات
ws = mk("set")
title(ws, "الإعدادات — نظام المنتجات الجديدة | مفازا للأغذية",
      "الخلايا الزرقا إدخال (✎). كل المدد أيام تقويمية. اليوم 1 = أول يوم في الربع. طاقة الربع X يحددها م/هاشم (رئيس R&D).", 16)
ws.column_dimensions["A"].width = 38
ws.column_dimensions["B"].width = 16
ws.column_dimensions["C"].width = 3
for col, w in zip("DEFGHIJKLMNOP", [11, 8, 6, 12, 12, 12, 12, 10, 14, 11, 11, 34, 8]):
    ws.column_dimensions[col].width = w

def kv(r, label, val, kind, fmt=None, name=None, dv=None, bold=False):
    a = ws.cell(r, 1, label)
    a.font = BOLD if bold else NORM
    a.alignment = RIGHT
    a.border = BORDER
    b = ws.cell(r, 2, val)
    style(b, kind, fmt, bold)
    if name:
        dn(name, "%s$B$%d" % (P["set"], r))
    if dv:
        add_dv(ws, "B%d" % r, dv)

def sec(r, text, c1=1, c2=2):
    ws.merge_cells(start_row=r, start_column=c1, end_row=r, end_column=c2)
    c = ws.cell(r, c1, text)
    c.fill = F_HEAD
    c.font = WHITE_B
    c.alignment = CENTER

sec(3, "الربع الحالي")
kv(4, "السنة ✎", 2027, "in", "text", "CUR_YEAR")
ws["B4"].number_format = "0"
kv(5, "الربع (1-4) ✎", 1, "in", None, "CUR_Q", "L_QNUM")
kv(6, "كود الربع الحالي", '="Q"&B5&"-"&B4', "f", None, "CUR_QL", bold=True)
kv(7, "ترتيب الربع (للمقارنة)", "=B4*4+B5", "f", None, "CUR_IDX")
kv(8, "بداية الربع", "=DATE(B4,(B5-1)*3+1,1)", "f", "date", "CUR_START")
kv(9, "نهاية الربع", "=EOMONTH(B8,2)", "f", "date", "CUR_END")
kv(10, "يوم 15 (تسليم الريسيرش والبريف)", "=B8+D_BRIEF-1", "f", "date")
kv(11, "يوم 45 (آخر ميعاد للتصميم)", "=B8+D_DESIGN-1", "f", "date")
kv(12, "طاقة الربع X (من جدول الأرباع)", '=IFERROR(INDEX(Q_X,MATCH(B6,Q_LABELS,0)),"")', "f", None, "CUR_X", bold=True)
kv(13, "حد غير المخطط في الربع ✎", 2, "in", None, "UNPL_MAX")
kv(14, "تاريخ المتابعة ✎ (فاضي = النهارده)", None, "in", "date", "FOLLOW_D", "date")
kv(15, "التاريخ المستخدم في الحسابات", "=IF(B14=\"\",TODAY(),B14)", "f", "date", "TODAY_D", bold=True)
kv(16, "احتساب صفوف الاختبار في العدّ والإدارة ✎", "نعم", "in", None, "SHOW_TEST", "L_YESNO")

sec(18, "المدد (أيام تقويمية)")
kv(19, "يوم تسليم الريسيرش والبريف ✎", 15, "in", None, "D_BRIEF")
kv(20, "مهلة اعتماد البريف (48 ساعة = يومين) ✎", 2, "in", None, "D_APPR")
kv(21, "يوم آخر ميعاد للتصميم ✎", 45, "in", None, "D_DESIGN")
kv(22, "الكرومالين بعد تنفيذ التصميم ✎", 10, "in", None, "D_CROM")
kv(23, "تسجيل الليبل (بالتوازي جوه الـ 10) ✎", 7, "in", None, "D_LABEL")
kv(24, "اعتماد الكرومالين بعد الكرومالين ✎", 3, "in", None, "D_CROMAPP")
kv(25, "تنبيه أصفر لو باقي أقل من (يوم) ✎", 7, "in", None, "D_WARN")

sec(27, "مدد عناصر التغليف بعد اعتماد الكرومالين (لو العنصر جديد — الموجود = صفر)")
for i, (k, h, d) in enumerate(ELEMENTS):
    kv(28 + i, h, d, "in")
    ws.cell(28 + i, 1).protection = Protection(locked=(i != 6))
    if i == 6:
        style(ws.cell(28 + i, 1), "in")
        ws.cell(28 + i, 1).alignment = RIGHT
dn("EL_NAMES", "%s$A$28:$A$34" % P["set"])
dn("EL_DUR", "%s$B$28:$B$34" % P["set"])

sec(36, "التذوق (مقر القاهرة — R&D + القطاع التجاري — 5 متذوقين على الأقل)")
for i, (nm, lab, w) in enumerate([("W_TASTE", "وزن الطعم", .30), ("W_COMP", "وزن المقارنة بالمنافس", .25),
                                   ("W_TEXTURE", "وزن القوام", .20), ("W_LOOK", "وزن الشكل", .15), ("W_SMELL", "وزن الرائحة", .10)]):
    kv(37 + i, lab + " ✎", w, "in", "pct", nm)
kv(42, "مجموع الأوزان (لازم 100%)", "=SUM(B37:B41)", "f", "pct")
kv(43, "حد القبول: المتوسط المرجح ≥ ✎", 4, "in", "dec", "PASS_AVG")
kv(44, "حد القبول: مفيش معيار أقل من ✎", 3, "in", "dec", "PASS_MIN")
kv(45, "أقل عدد متذوقين ✎", 5, "in", None, "MIN_TASTERS")

sec(47, "قرار تقييم ما بعد الإطلاق (بعدد المؤشرات اللي عدّت من 5)")
kv(48, "استمرار لو عدّى على الأقل ✎", 4, "in", None, "EV_CONT")
kv(49, "تعديل لو عدّى على الأقل (وأقل من كده = إيقاف) ✎", 2, "in", None, "EV_MOD")

# quarter table
QH = ["الربع", "السنة ✎", "رقم ✎", "البداية", "النهاية", "يوم 15", "يوم 45", "الطاقة X ✎", "تاريخ قفل الخطة ✎",
      "المخطط (من X)", "غير المخطط", "تنبيه الربع", "ترتيب"]
ws.merge_cells("D3:P3")
c = ws["D3"]; c.value = "جدول الأرباع — X يحطها م/هاشم لكل ربع. المخطط يشمل طلبات العملاء F02 ضمن الطاقة."
c.fill = F_HEAD; c.font = WHITE_B; c.alignment = CENTER
for j, h in enumerate(QH):
    cell = ws.cell(4, 4 + j, h)
    cell.fill = F_SEC; cell.font = BOLD; cell.alignment = CENTER; cell.border = BORDER
ws.row_dimensions[4].height = 32
QROWS = list(range(5, 17))  # 12 ربع
bq = lambda k: "%s$%s$%d:$%s$%d" % (P["b"], L("b", k), FIRST, L("b", k), LAST)
for n, r in enumerate(QROWS):
    y, q = 2027 + n // 4, n % 4 + 1
    vals = [('="Q"&F%d&"-"&E%d' % (r, r), "f", None), (y, "in", None), (q, "in", None),
            ("=DATE(E%d,(F%d-1)*3+1,1)" % (r, r), "f", "date"), ("=EOMONTH(G%d,2)" % r, "f", "date"),
            ("=G%d+D_BRIEF-1" % r, "f", "date"), ("=G%d+D_DESIGN-1" % r, "f", "date"),
            (8 if n == 0 else None, "in", None), (None, "in", "date"),
            ('=SUMIFS(%s,%s,D%d)' % (bq("cap"), bq("quarter"), r), "f", None),
            ('=SUMIFS(%s,%s,D%d)' % (bq("unpl"), bq("quarter"), r), "f", None),
            ('=TRIM(IF(AND(ISNUMBER(K%d),M%d>K%d),"المخطط تعدّى الطاقة X. ","")&IF(N%d>UNPL_MAX,"غير المخطط تعدّى الحد (أحمر).",""))' % (r, r, r, r), "f", None),
            ("=E%d*4+F%d" % (r, r), "f", None)]
    for j, (v, kind, fmt) in enumerate(vals):
        cell = ws.cell(r, 4 + j, v)
        style(cell, kind, fmt)
add_dv(ws, "L5:L16", "date")
for nm, col in [("Q_LABELS", "D"), ("Q_START", "G"), ("Q_END", "H"), ("Q_D15", "I"), ("Q_D45", "J"), ("Q_X", "K"),
                ("Q_LOCK", "L"), ("Q_PLANNED", "M"), ("Q_UNPL", "N"), ("Q_IDX", "P")]:
    dn(nm, "%s$%s$5:$%s$16" % (P["set"], col, col))
cf_text(ws, "O5:O16", "O5")
ws.conditional_formatting.add("M5:M16", FormulaRule(formula=["AND(ISNUMBER(K5),M5>K5)"], stopIfTrue=True, **RED))
ws.conditional_formatting.add("N5:N16", FormulaRule(formula=["N5>UNPL_MAX"], stopIfTrue=True, **RED))
ws.conditional_formatting.add("B12", FormulaRule(formula=["AND(ISNUMBER(B12),INDEX(Q_PLANNED,MATCH(CUR_QL,Q_LABELS,0))>B12)"], stopIfTrue=True, **RED))
ws.conditional_formatting.add("B42", FormulaRule(formula=["ROUND(B42,4)<>1"], stopIfTrue=True, **RED))
ws.conditional_formatting.add("D5:P16", FormulaRule(formula=["$D5=CUR_QL"], stopIfTrue=False, font=Font(bold=True, color="1F4E3D"), border=Border(top=Side("medium", "1F4E3D"), bottom=Side("medium", "1F4E3D"))))

ws.merge_cells("D19:P25")
c = ws["D19"]
c.value = ("قواعد الطاقة: (1) المنتج المعتمد في الخطة يتنفذ في نفس الربع. (2) طلبات العملاء F02 بتتحسب من X. "
           "(3) غير المخطط: حد أقصى منتجين زيادة على X وبطلب الرئيس التنفيذي بس — المنتج التالت تنبيه أحمر. "
           "(4) طلب عميل في نص الربع: يستنى الربع اللي بعده، أو ياخد مكان واحد من غير المخطط باعتماد الرئيس التنفيذي. "
           "(5) أي إضافة/تعديل/حذف بعد قفل الخطة يدخل الربع اللي بعده (إلا في حدود غير المخطط). "
           "(6) المنتج اللي يفشل في التجارب أو التذوق بيتحسب من الطاقة. (7) اختبار الصلاحية خارج النظام.")
c.alignment = Alignment(horizontal="right", vertical="top", wrap_text=True)
c.font = Font(name="Arial", size=10, color="404040")
protect(ws)

# ================================================================ sheets
build_table("b", "البريف — المبيعات والتسويق",
            "صف لكل منتج. الكود هو الرابط لكل الشيتات. البريف ميدخلش R&D إلا بعد موافقة الأربعة. المهلة 48 ساعة من تسليم البريف. توقيع م/هاشم مش من الأربعة.")
wsb = wb[SN["b"]]
cb = lambda k: L("b", k)
cf_text(wsb, "%s%d:%s%d" % (cb("status"), FIRST, cb("status"), LAST), "%s%d" % (cb("status"), FIRST))
cf_text(wsb, "%s%d:%s%d" % (cb("plan_alert"), FIRST, cb("plan_alert"), LAST), "%s%d" % (cb("plan_alert"), FIRST))
cf_due(wsb, "%s%d:%s%d" % (cb("deadline"), FIRST, cb("deadline"), LAST), "%s%d" % (cb("deadline"), FIRST),
       'LEFT($%s%d,5)<>"معتمد"' % (cb("status"), FIRST))
cf_due(wsb, "%s%d:%s%d" % (cb("brief_plan"), FIRST, cb("brief_plan"), LAST), "%s%d" % (cb("brief_plan"), FIRST),
       '$%s%d=""' % (cb("brief_act"), FIRST))
wsb.conditional_formatting.add("A%d:%s%d" % (FIRST, cb("name"), LAST),
                               FormulaRule(formula=['$%s%d="نعم"' % (cb("test"), FIRST)], stopIfTrue=False, **PUR))
for k in ["s_sales", "s_mkt", "s_ops", "s_mgmt"]:
    rng = "%s%d:%s%d" % (cb(k), FIRST, cb(k), LAST)
    wsb.conditional_formatting.add(rng, FormulaRule(formula=['%s%d="موافق"' % (cb(k), FIRST)], **GRN))
    wsb.conditional_formatting.add(rng, FormulaRule(formula=['%s%d="مرفوض"' % (cb(k), FIRST)], **RED))
for k in ["cnt", "cap", "unpl", "qidx", "mgmt_in", "mgmt_ord"]:
    wsb.column_dimensions[cb(k)].hidden = True

build_table("r", "R&D — من Research لحد Launch",
            "مراحل الـ SOP: Research ← Prototype ← Test (Analysis) ← Trial ← Approved ← Launch. مفيش تاريخ متوقع لاعتماد التجارب. حد التجارب = آخر يوم في الربع.")
wsr = wb[SN["r"]]
cr = lambda k: L("r", k)
for k in ["p_status", "t_res", "cost_st", "trial_st", "ready"]:
    cf_text(wsr, "%s%d:%s%d" % (cr(k), FIRST, cr(k), LAST), "%s%d" % (cr(k), FIRST))
cf_due(wsr, "%s%d:%s%d" % (cr("limit"), FIRST, cr("limit"), LAST), "%s%d" % (cr("limit"), FIRST), '$%s%d=""' % (cr("trial_appr"), FIRST))
wsr.conditional_formatting.add("%s%d:%s%d" % (cr("trial_appr"), FIRST, cr("trial_appr"), LAST),
                               FormulaRule(formula=['ISNUMBER(%s%d)' % (cr("trial_appr"), FIRST)], **GRN))
rng = "%s%d:%s%d" % (cr("ck0"), FIRST, cr("ck9"), LAST)
wsr.conditional_formatting.add(rng, FormulaRule(formula=['%s%d="تم"' % (cr("ck0"), FIRST)], **GRN))
wsr.conditional_formatting.add(rng, FormulaRule(formula=['%s%d="لم يتم"' % (cr("ck0"), FIRST)], **RED))
wsr.conditional_formatting.add("%s%d:%s%d" % (cr("ck_pct"), FIRST, cr("ck_pct"), LAST),
                               FormulaRule(formula=['%s%d=1' % (cr("ck_pct"), FIRST)], **GRN))
wsr.conditional_formatting.add("%s%d:%s%d" % (cr("days_left"), FIRST, cr("days_left"), LAST),
                               FormulaRule(formula=['AND(ISNUMBER(%s%d),%s%d<0)' % (cr("days_left"), FIRST, cr("days_left"), FIRST)], stopIfTrue=True, **RED))
wsr.conditional_formatting.add("%s%d:%s%d" % (cr("days_left"), FIRST, cr("days_left"), LAST),
                               FormulaRule(formula=['AND(ISNUMBER(%s%d),%s%d<D_WARN)' % (cr("days_left"), FIRST, cr("days_left"), FIRST)], **YEL))
for k in ["i_mkt", "i_qa", "i_prod", "f_mkt", "f_qa", "f_prod"]:
    rg = "%s%d:%s%d" % (cr(k), FIRST, cr(k), LAST)
    wsr.conditional_formatting.add(rg, FormulaRule(formula=['%s%d="موافق"' % (cr(k), FIRST)], **GRN))
    wsr.conditional_formatting.add(rg, FormulaRule(formula=['%s%d="مرفوض"' % (cr(k), FIRST)], **RED))

# Tasting sheet
wst = mk("t")
title(wst, "التذوق — صف لكل متذوق",
      "مقر القاهرة، بحضور R&D والقطاع التجاري، 5 متذوقين على الأقل. التقييم 1-5. القبول: المرجح ≥ 4 ومفيش معيار أقل من 3. النتيجة بتظهر في شيت R&D.", 11)
heads = ["كود البريف ✎", "تاريخ التذوق ✎", "اسم المتذوق ✎", "الجهة ✎"] + [h + " (1-5) ✎" for _, h, _ in TASTE_KEYS] + ["المرجح للمتذوق", "ملاحظات ✎"]
ws_ = wst
ws_.merge_cells("A4:K4")
for j, h in enumerate(heads):
    cell = ws_.cell(5, j + 1, h)
    cell.fill = F_HEAD; cell.font = WHITE_B; cell.alignment = CENTER; cell.border = BORDER
ws_.cell(4, 1, "الأوزان: الطعم 30% — المقارنة بالمنافس 25% — القوام 20% — الشكل 15% — الرائحة 10% (بتتعدل من الإعدادات)").font = BOLD
for j, w in enumerate([16, 12, 18, 14, 10, 12, 10, 10, 10, 11, 24]):
    ws_.column_dimensions[get_column_letter(j + 1)].width = w
for r in range(6, 6 + N_TASTE):
    for j in range(11):
        cell = ws_.cell(r, j + 1)
        if j == 9:
            cell.value = '=IF(COUNT(E{r}:I{r})<5,"",E{r}*W_TASTE+F{r}*W_COMP+G{r}*W_TEXTURE+H{r}*W_LOOK+I{r}*W_SMELL)'.format(r=r)
            style(cell, "f", "dec")
        else:
            style(cell, "in", "date" if j == 1 else None)
last_t = 5 + N_TASTE
add_dv(ws_, "A6:A%d" % last_t, "CODES")
add_dv(ws_, "B6:B%d" % last_t, "date")
add_dv(ws_, "D6:D%d" % last_t, "L_DEPT")
add_dv(ws_, "E6:I%d" % last_t, "score")
ws_.conditional_formatting.add("E6:I%d" % last_t, FormulaRule(formula=["AND(ISNUMBER(E6),E6<PASS_MIN)"], **RED))
ws_.conditional_formatting.add("J6:J%d" % last_t, FormulaRule(formula=["AND(ISNUMBER(J6),J6<PASS_AVG)"], **RED))
ws_.freeze_panes = "B6"
ws_.auto_filter.ref = "A5:K%d" % last_t
protect(ws_)

build_table("d", "التصميم والتغليف",
            "التصميم بالتوازي مع التجارب، ولازم يتنفذ ويتعتمد من الإدارة قبل يوم 45. السلسلة بتبدأ من التصميم الفعلي لو موجود وإلا آخر ميعاد. الموجود مدته صفر. جاهزية التغليف = أبعد عنصر مطلوب.", freeze="C5")
wsd = wb[SN["d"]]
cd = lambda k: L("d", k)
cf_text(wsd, "%s%d:%s%d" % (cd("st"), FIRST, cd("st"), LAST), "%s%d" % (cd("st"), FIRST))
cf_due(wsd, "%s%d:%s%d" % (cd("deadline"), FIRST, cd("deadline"), LAST), "%s%d" % (cd("deadline"), FIRST), '$%s%d=""' % (cd("mgmt"), FIRST))
for k, _, _ in ELEMENTS:
    rg = "%s%d:%s%d" % (cd(k + "_rd"), FIRST, cd(k + "_rd"), LAST)
    wsd.conditional_formatting.add(rg, FormulaRule(
        formula=['AND(ISNUMBER(%s%d),%s%d>INDEX(Q_END,MATCH($%s%d,Q_LABELS,0)))' % (cd(k + "_rd"), FIRST, cd(k + "_rd"), FIRST, cd("p_quarter"), FIRST)], **ORG))
wsd.conditional_formatting.add("%s%d:%s%d" % (cd("pack"), FIRST, cd("pack"), LAST), FormulaRule(
    formula=['AND(ISNUMBER(%s%d),%s%d>INDEX(Q_END,MATCH($%s%d,Q_LABELS,0)))' % (cd("pack"), FIRST, cd("pack"), FIRST, cd("p_quarter"), FIRST)], **ORG))

build_table("l", "الإطلاق — ميعاد النزول = أول إنتاج = أول فاتورة",
            "النزول = MAX(اعتماد التجارب الفعلي، جاهزية التغليف) — بيتحسب بعد اعتماد التجارب بس. قبلها يظهر \"في التجارب\". لو بعد آخر الربع: \"هينزل في الربع التالي\" (مقبول).", freeze="C5")
wsl = wb[SN["l"]]
cl = lambda k: L("l", k)
for k in ["trial_st", "nextq", "stage_all", "calc", "month"]:
    cf_text(wsl, "%s%d:%s%d" % (cl(k), FIRST, cl(k), LAST), "%s%d" % (cl(k), FIRST))
cf_due(wsl, "%s%d:%s%d" % (cl("calc"), FIRST, cl("calc"), LAST), "%s%d" % (cl("calc"), FIRST), '$%s%d=""' % (cl("launch_act"), FIRST))
rg = "%s%d:%s%d" % (cl("late"), FIRST, cl("late"), LAST)
wsl.conditional_formatting.add(rg, FormulaRule(formula=['%s%d="نعم"' % (cl("late"), FIRST)], **RED))
wsl.conditional_formatting.add(rg, FormulaRule(formula=['%s%d="لا"' % (cl("late"), FIRST)], **GRN))
wsl.conditional_formatting.add("%s%d:%s%d" % (cl("diff"), FIRST, cl("diff"), LAST),
                               FormulaRule(formula=['AND(ISNUMBER(%s%d),%s%d>0)' % (cl("diff"), FIRST, cl("diff"), FIRST)], **RED))

# Market research
wsm = mk("m")
title(wsm, "الماركت ريسيرش — بيتعمل مع البريف وتسليمه يوم 15", "صف لكل ريسيرش. التسليم المستهدف = يوم 15 من الربع.", 9)
MH = ["الموضوع ✎", "كود البريف المرتبط ✎", "اسم المنتج", "الربع ✎", "التسليم المستهدف (يوم 15)", "التسليم الفعلي ✎", "الحالة", "المسؤول ✎", "ملاحظات ✎"]
for j, (h, w) in enumerate(zip(MH, [30, 16, 24, 10, 13, 13, 22, 14, 26])):
    cell = wsm.cell(4, j + 1, h)
    cell.fill = F_HEAD; cell.font = WHITE_B; cell.alignment = CENTER; cell.border = BORDER
    wsm.column_dimensions[get_column_letter(j + 1)].width = w
wsm.row_dimensions[4].height = 36
for r in range(5, 5 + N_MR):
    f = {3: '=IF(B{r}="","",IFERROR(INDEX(%s,MATCH(B{r},%s,0)),""))' % (bq("name"), bq("code")),
         5: '=IF(D{r}="","",IFERROR(INDEX(Q_D15,MATCH(D{r},Q_LABELS,0)),""))',
         7: '=IF(OR(A{r}="",E{r}=""),"",IF(F{r}<>"",IF(F{r}>E{r},"اتسلم متأخر","اتسلم في الميعاد"),IF(TODAY_D>E{r},"متأخر",IF(E{r}-TODAY_D<D_WARN,"باقي أقل من 7 أيام","قيد التنفيذ"))))'}
    for j in range(9):
        cell = wsm.cell(r, j + 1)
        if j + 1 in f:
            cell.value = f[j + 1].format(r=r)
            style(cell, "f", "date" if j + 1 == 5 else None)
        else:
            style(cell, "in", "date" if j + 1 == 6 else None)
lm = 4 + N_MR
add_dv(wsm, "B5:B%d" % lm, "CODES"); add_dv(wsm, "D5:D%d" % lm, "Q_LABELS"); add_dv(wsm, "F5:F%d" % lm, "date")
cf_text(wsm, "G5:G%d" % lm, "G5")
wsm.conditional_formatting.add("G5:G%d" % lm, FormulaRule(formula=['G5="باقي أقل من 7 أيام"'], **YEL))
cf_due(wsm, "E5:E%d" % lm, "E5", '$F5=""')
wsm.freeze_panes = "B5"
wsm.auto_filter.ref = "A4:I%d" % lm
protect(wsm)

# Weekly update
wsw = mk("w")
title(wsw, "التحديث الأسبوعي — مع الإدارات المعنية", "زياد بيحدّث كل الملفات أسبوعياً. صف لكل نقطة متابعة.", 11)
WH = ["التاريخ ✎", "كود البريف ✎", "اسم المنتج", "المرحلة ✎", "اللي اتعمل ✎", "المعوقات ✎", "القرار المطلوب ✎", "من مين ✎", "الميعاد ✎", "الحالة ✎", "تنبيه"]
for j, (h, w) in enumerate(zip(WH, [12, 16, 24, 15, 32, 28, 28, 16, 12, 10, 14])):
    cell = wsw.cell(4, j + 1, h)
    cell.fill = F_HEAD; cell.font = WHITE_B; cell.alignment = CENTER; cell.border = BORDER
    wsw.column_dimensions[get_column_letter(j + 1)].width = w
for r in range(5, 5 + N_WEEK):
    for j in range(11):
        cell = wsw.cell(r, j + 1)
        if j == 2:
            cell.value = '=IF(B{r}="","",IFERROR(INDEX({n},MATCH(B{r},{c},0)),""))'.format(r=r, n=bq("name"), c=bq("code"))
            style(cell, "f")
        elif j == 10:
            cell.value = '=IF(OR(I{r}="",J{r}="مغلق"),"",IF(TODAY_D>I{r},"متأخر",IF(I{r}-TODAY_D<D_WARN,"قرب الميعاد","")))'.format(r=r)
            style(cell, "f")
        else:
            style(cell, "in", "date" if j in (0, 8) else None)
lw = 4 + N_WEEK
add_dv(wsw, "A5:A%d" % lw, "date"); add_dv(wsw, "I5:I%d" % lw, "date"); add_dv(wsw, "B5:B%d" % lw, "CODES")
add_dv(wsw, "D5:D%d" % lw, "L_STAGES"); add_dv(wsw, "J5:J%d" % lw, "L_OPEN")
wsw.conditional_formatting.add("K5:K%d" % lw, FormulaRule(formula=['K5="متأخر"'], stopIfTrue=True, **RED))
wsw.conditional_formatting.add("K5:K%d" % lw, FormulaRule(formula=['K5="قرب الميعاد"'], **YEL))
wsw.conditional_formatting.add("J5:J%d" % lw, FormulaRule(formula=['J5="مغلق"'], **GRN))
wsw.freeze_panes = "C5"
wsw.auto_filter.ref = "A4:K%d" % lw
protect(wsw)

build_table("e", "تقييم ما بعد الإطلاق — بعد 3 شهور",
            "ممنوع استخدام توقعات المبيعات. كل المؤشرات من الفواتير والسيستم. الحدود بيحطها زياد في شيت البريف وقت الاعتماد. القرار المقترح بعدد المؤشرات اللي عدّت.")
wse = wb[SN["e"]]
ce = lambda k: L("e", k)
for k in ["est", "p1", "p2", "p3", "p4", "p5", "sug"]:
    cf_text(wse, "%s%d:%s%d" % (ce(k), FIRST, ce(k), LAST), "%s%d" % (ce(k), FIRST))
wse.conditional_formatting.add("%s%d:%s%d" % (ce("est"), FIRST, ce("est"), LAST), FormulaRule(formula=['%s%d="مستحق التقييم"' % (ce("est"), FIRST)], **YEL))
wse.conditional_formatting.add("%s%d:%s%d" % (ce("sug"), FIRST, ce("sug"), LAST), FormulaRule(formula=['%s%d="تعديل"' % (ce("sug"), FIRST)], **YEL))

# ================================================================ للإدارة
wsx = mk("x")
wsx.sheet_view.showGridLines = False
wsx.merge_cells("A1:F1")
c = wsx["A1"]; c.value = "المنتجات الجديدة — ملخص الإدارة"
c.font = Font(name="Arial", bold=True, size=16, color="FFFFFF"); c.fill = F_TITLE; c.alignment = RIGHT
wsx.row_dimensions[1].height = 30
wsx.merge_cells("A2:F2")
wsx["A2"] = '="الربع: "&CUR_QL&"   |   محدّث في: "&TEXT(TODAY_D,"dd/mm/yyyy")'
wsx["A2"].font = Font(name="Arial", size=11, color="404040"); wsx["A2"].alignment = RIGHT
KP = [("A4:B4", "A5:B5", "A6:B6", "المخطط مقابل الطاقة",
       '=INDEX(Q_PLANNED,MATCH(CUR_QL,Q_LABELS,0))&" / "&CUR_X',
       '=IF(INDEX(Q_PLANNED,MATCH(CUR_QL,Q_LABELS,0))>CUR_X,"تعدّى الطاقة","ضمن الطاقة")'),
      ("C4", "C5", "C6", "غير المخطط مقابل الحد",
       '=INDEX(Q_UNPL,MATCH(CUR_QL,Q_LABELS,0))&" / "&UNPL_MAX',
       '=IF(INDEX(Q_UNPL,MATCH(CUR_QL,Q_LABELS,0))>UNPL_MAX,"تعدّى الحد","ضمن الحد")'),
      ("D4", "D5", "D6", "متأخر",
       '=COUNTIFS(%s,"نعم",%s,1)' % ("%s$%s$%d:$%s$%d" % (P["l"], cl("late"), FIRST, cl("late"), LAST), bq("mgmt_in")),
       '=IF(D5>0,"محتاج تدخل","مفيش تأخير")'),
      ("E4:F4", "E5:F5", "E6:F6", "نزل السوق",
       '=COUNTIFS(%s,CUR_QL,%s,1,%s,"<>")' % (bq("quarter"), bq("cnt"), "%s$%s$%d:$%s$%d" % (P["l"], cl("launch_act"), FIRST, cl("launch_act"), LAST)),
       '="من منتجات "&CUR_QL')]
for h, v, s, lab, fv, fs in KP:
    for rg, val, font, fill in [(h, lab, Font(name="Arial", bold=True, size=10, color="FFFFFF"), F_HEAD),
                                (v, fv, Font(name="Arial", bold=True, size=22, color="1F4E3D"), PatternFill("solid", fgColor="EAF3EE")),
                                (s, fs, Font(name="Arial", size=9, color="404040"), PatternFill("solid", fgColor="EAF3EE"))]:
        if ":" in rg:
            wsx.merge_cells(rg)
        cell = wsx[rg.split(":")[0]]
        cell.value = val; cell.font = font; cell.fill = fill; cell.alignment = CENTER
wsx.row_dimensions[5].height = 40
for rg in ["A6", "C6", "D6"]:
    wsx.conditional_formatting.add(rg, FormulaRule(formula=['OR(ISNUMBER(SEARCH("تعدّى",%s)),ISNUMBER(SEARCH("تدخل",%s)))' % (rg, rg)], **RED))
wsx.conditional_formatting.add("A5", FormulaRule(formula=['ISNUMBER(SEARCH("تعدّى",A6))'], **RED))
wsx.conditional_formatting.add("C5", FormulaRule(formula=['ISNUMBER(SEARCH("تعدّى",C6))'], **RED))
wsx.conditional_formatting.add("D5", FormulaRule(formula=['D5>0'], **RED))
XH = ["م", "المنتج", "المرحلة", "شهر النزول المتوقع", "متأخر", "المسؤول"]
for j, (h, w) in enumerate(zip(XH, [6, 34, 30, 22, 10, 16])):
    cell = wsx.cell(8, j + 1, h)
    cell.fill = F_HEAD; cell.font = WHITE_B; cell.alignment = CENTER; cell.border = BORDER
    wsx.column_dimensions[get_column_letter(j + 1)].width = w
ordr = bq("mgmt_ord")
src = {2: (P["b"], cb("name")), 3: (P["l"], cl("stage_all")), 4: (P["l"], cl("month")), 5: (P["l"], cl("late")), 6: (P["b"], cb("owner"))}
for i in range(1, 61):
    r = 8 + i
    cell = wsx.cell(r, 1, '=IF(COUNTIF(%s,%d)=0,"",%d)' % (ordr, i, i))
    style(cell, "f"); cell.fill = PatternFill(fill_type=None)
    for j, (p, col) in src.items():
        cell = wsx.cell(r, j, '=IF($A{r}="","",INDEX({p}${c}${a}:${c}${b},MATCH($A{r},{o},0)))&""'.format(r=r, p=p, c=col, a=FIRST, b=LAST, o=ordr))
        style(cell, "f"); cell.fill = PatternFill(fill_type=None)
        if j == 2:
            cell.alignment = RIGHT
wsx.conditional_formatting.add("E9:E68", FormulaRule(formula=['E9="نعم"'], **RED))
wsx.conditional_formatting.add("E9:E68", FormulaRule(formula=['E9="لا"'], **GRN))
cf_text(wsx, "C9:C68", "C9")
wsx.conditional_formatting.add("D9:D68", FormulaRule(formula=['ISNUMBER(SEARCH("متأخر",D9))'], **RED))
wsx.freeze_panes = "A9"
protect(wsx)

# ================================================================ القوائم
wsl2 = mk("lst")
title(wsl2, "القوائم المنسدلة", "تقدر تعدّل القيم (الخلايا الزرقا). لو زودت قيمة جديدة كلّمني أوسّع النطاق.", 14)
lists_all = dict(LISTS)
for j, (nm, vals) in enumerate(lists_all.items()):
    col = get_column_letter(j + 1)
    h = wsl2.cell(4, j + 1, nm.replace("L_", ""))
    h.fill = F_HEAD; h.font = WHITE_B; h.alignment = CENTER
    wsl2.column_dimensions[col].width = 22
    for i, v in enumerate(vals):
        cell = wsl2.cell(5 + i, j + 1, v)
        style(cell, "in", "text")
    dn(nm if nm != "L_Q" else "L_QNUM", "%s$%s$5:$%s$%d" % (P["lst"], col, col, 4 + len(vals)))
dn("CODES", bq("code"))
protect(wsl2)

# ================================================================ صفوف اختبار القبول
def setv(sk, key, r, v):
    ws_ = wb[SN[sk]]
    ws_["%s%d" % (L(sk, key), r)].value = v

D = lambda d, m, y: dt.datetime(y, m, d)
TESTS = [
    dict(code="TEST-27Q1-01", name="[اختبار] منتج باستيكر + كرتونة", cat="ألبان", els={"st": "جديد", "ct": "جديد"}, appr=D(20, 3, 2027)),
    dict(code="TEST-27Q1-02", name="[اختبار] منتج بكوبايات + كرتونة", cat="ألبان", els={"cp": "جديد", "ct": "جديد"}, appr=D(20, 3, 2027)),
]
for i, t in enumerate(TESTS):
    r = FIRST + i
    for k, v in [("code", t["code"]), ("test", "نعم"), ("quarter", "Q1-2027"), ("type", T_PLAN), ("added", D(1, 1, 2027)),
                 ("name", t["name"]), ("cat", t["cat"]), ("owner", "زياد"), ("brief_act", D(15, 1, 2027)),
                 ("hashem", "نعم"), ("hashem_d", D(15, 1, 2027)), ("notes", "صف اختبار قبول — امسحه قبل التشغيل الفعلي")]:
        setv("b", k, r, v)
    for k, _ in ap4:
        setv("b", k, r, "موافق")
        setv("b", k + "_d", r, D(17, 1, 2027))
    setv("r", "stage", r, "Approved")
    setv("r", "trial_appr", r, t["appr"])
    setv("d", "act", r, D(14, 2, 2027))
    setv("d", "mgmt", r, D(14, 2, 2027))
    for k, _, _ in ELEMENTS:
        if k in t["els"]:
            setv("d", k + "_req", r, "نعم")
            setv("d", k + "_new", r, t["els"][k])
        else:
            setv("d", k + "_req", r, "لا")
# lock date for Q1-2027 = day 15 of quarter is unknown -> leave blank (input)

wb.active = 0
wb.calculation.fullCalcOnLoad = True
wb.save(OUT)
print("saved", OUT)

# export column maps for other scripts
import json
json.dump({s: {c["key"]: c["col"] for c in cols} for s, cols in SHEETS.items()},
          open("columns.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
