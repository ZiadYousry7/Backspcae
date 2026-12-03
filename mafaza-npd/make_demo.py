# -*- coding: utf-8 -*-
"""بيانات توضيحية (مش حقيقية) علشان كل أجزاء اللوحة تبان شغالة. بتتحط في id="npd-demo"."""
import copy
from export_json import inject, settings as REAL_SETTINGS

S = copy.deepcopy(REAL_SETTINGS)
S.update(curQ="Q2-2027", followDate="2027-06-10", showTest="نعم", evCont=4, evMod=2)
Q = [dict(q="Q1-2027", y=2027, n=1, x=6, lock="2027-01-10"), dict(q="Q2-2027", y=2027, n=2, x=5, lock="2027-04-10"),
     dict(q="Q3-2027", y=2027, n=3, x=6, lock=None), dict(q="Q4-2027", y=2027, n=4, x=None, lock=None)]
OK = "موافق"
NO_EL = {k: ["لا", None] for k in ["st", "bd", "cp", "ct", "vc", "jr", "ot"]}


def P(code, name, cat, q, typ, owner, brief_act, appr_d, stage, trial=None, design=None, els=None, launch=None,
      tasting=None, cost=None, maxc=None, trade=None, cons=None, check=None, ceo=None, appr=None, ev=None, th=None,
      init=None, fin=None, dates=None, f02=None, b=None, notes=None, hashem="نعم"):
    e = copy.deepcopy(NO_EL)
    for k, v in (els or {}).items():
        e[k] = ["نعم", v]
    ap = appr or {k: [OK, appr_d] for k in ["sales", "mkt", "ops", "mgmt"]}
    return dict(code=code, test=None, quarter=q, type=typ, ceo=ceo, added=None, name=name, cat=cat, owner=owner,
                brief=b or {}, f02=f02 or {}, eco=dict(consPrice=cons, tradePrice=trade, maxCost=maxc, fcQty=None),
                briefAct=brief_act, appr=ap, hashem=[hashem, brief_act], th=th or {}, notes=notes,
                rnd=dict(stage=stage, dates=dates or {}, trialAppr=trial, init=init or [None] * 3, fin=fin or [None] * 3,
                         cost=cost, checklist=check or [None] * 10, notes=None),
                tasting=tasting or [], design=dict(act=design, mgmt=design, els=e, notes=None),
                launch=dict(act=launch, notes=None), eval=ev or {})


def T(date, scores_list):
    depts = ["R&D", "R&D", "القطاع التجاري", "القطاع التجاري", "القطاع التجاري", "R&D"]
    return [dict(date=date, name="متذوق %d" % (i + 1), dept=depts[i % 6], s=s) for i, s in enumerate(scores_list)]


ALL = ["تم"] * 10
TH = dict(repeat=0.35, reach=120, vel=1.0, margin=None, returns=0.03)
prods = [
    P("NPD-27Q1-01", "جبنة رومي مدخنة 250جم", "ألبان", "Q1-2027", "مخطط", "زياد", "2027-01-14", "2027-01-16", "Launch",
      trial="2027-03-01", design="2027-02-10", els={"vc": "جديد", "ct": "موجود"}, launch="2027-03-03",
      tasting=T("2027-02-22", [[5, 4, 4, 4, 4], [4, 4, 5, 4, 4], [5, 5, 4, 4, 5], [4, 4, 4, 5, 4], [5, 4, 4, 4, 4], [4, 5, 4, 4, 4]]),
      cost=61, maxc=64, trade=82, cons=99, check=ALL, init=[OK] * 3, fin=[OK] * 3, th=TH,
      ev=dict(first=210, repeat=96, reach=185, sales3=1450000, catavg=1210000, margin=0.24, returns=0.018, decision=None),
      dates=dict(research="2027-01-17", proto="2027-01-28", test="2027-02-08", trial="2027-02-15"),
      b=dict(goal="دخول شريحة الجبن المدخن في التجزئة الحديثة", target="أسر متوسطة وفوق المتوسطة", channel="تجزئة حديثة",
             competitor="منافس محلي رئيسي", compPrice=105, desc="رومي معتق ومدخن طبيعي، قوام متماسك", size="250 جم", pack="فاكيوم", shelf=120,
             usp="سعر أقل 6% من المنافس بنفس الجودة")),
    P("NPD-27Q1-02", "زبادي يوناني بالعسل 170جم", "ألبان", "Q1-2027", "مخطط", "زياد", "2027-01-15", "2027-01-17", "Launch",
      trial="2027-02-25", design="2027-02-14", els={"cp": "جديد", "ct": "جديد"}, launch="2027-05-28",
      tasting=T("2027-02-20", [[5, 4, 4, 5, 4], [4, 4, 4, 4, 4], [5, 4, 5, 4, 4], [4, 5, 4, 4, 4], [4, 4, 4, 4, 5]]),
      cost=9.2, maxc=9.5, trade=12.5, cons=15, check=ALL, init=[OK] * 3, fin=[OK] * 3, th=TH,
      b=dict(goal="منتج صحي عالي البروتين", target="شباب وموظفين", channel="تجزئة حديثة", competitor="براند مستورد", compPrice=22,
             size="170 جم", pack="كوباية", shelf=21)),
    P("NPD-27Q1-03", "سجق بقري حار 400جم", "لحوم مصنعة", "Q1-2027", "مخطط", "زياد", "2027-01-15", "2027-01-17", "Trial",
      design="2027-02-12", els={"vc": "موجود", "st": "جديد"},
      tasting=T("2027-03-08", [[4, 3, 2, 4, 4], [4, 3, 3, 4, 4], [3, 3, 2, 4, 3], [4, 3, 3, 3, 4], [4, 4, 3, 4, 4]]),
      init=[OK] * 3, maxc=88, cost=93, trade=110, cons=135,
      notes="القوام اترفض في التذوق — بيتحسب من طاقة Q1"),
    P("NPD-27Q2-01", "لانشون دجاج بالزيتون 300جم", "دواجن", "Q2-2027", "مخطط", "زياد", "2027-04-15", "2027-04-17", "Trial",
      design="2027-05-12", els={"st": "جديد", "ct": "جديد"}, maxc=48, trade=60, cons=72, init=[OK, OK, "معلق"],
      check=["تم", "تم", "لم يتم", "تم", "لم يتم", "لم يتم", "لم يتم", "تم", "لم يتم", "لم يتم"],
      dates=dict(research="2027-04-18", proto="2027-04-29", test="2027-05-12", trial="2027-05-30")),
    P("NPD-27Q2-02", "زيتون أخضر محشي فلفل 650جم", "زيتون", "Q2-2027", "طلب عميل F02 (ضمن الطاقة)", "زياد", "2027-04-18", None,
      "Research", design=None, els={"jr": "موجود", "st": "جديد"},
      appr={"sales": [OK, "2027-04-19"], "mkt": [OK, "2027-04-20"], "ops": ["معلق", None], "mgmt": [OK, "2027-04-20"]},
      f02=dict(cust="سلسلة هايبر (عميل توضيحي)", custCode="C-1042", requester="مندوب القاهرة الكبرى", reqDate="2027-04-08",
               spec="برطمان زجاج 650 جم، ملصق ثنائي اللغة", qty="20 برطمان", due="2027-06-30")),
    P("NPD-27Q2-03", "لبنة بزيت الزيتون 200جم", "ألبان", "Q2-2027", "غير مخطط - طلب الرئيس التنفيذي", "زياد", "2027-04-22",
      "2027-04-24", "Test (Analysis)", design="2027-05-14", els={"jr": "موجود", "st": "جديد"}, ceo="نعم", init=[OK] * 3,
      maxc=31, trade=40, cons=48),
    P("NPD-27Q2-04", "حليب بالتمر 1 لتر", "ألبان", "Q2-2027", "طلب عميل F02 - مكان غير مخطط", "زياد", "2027-05-05",
      "2027-05-06", "Research", design="2027-05-15", els={"bd": "جديد", "ct": "موجود"},
      f02=dict(cust="عميل HoReCa (توضيحي)", requester="مدير حسابات HoReCa", reqDate="2027-04-28", qty="10 لتر", due="2027-07-15")),
    P("NPD-27Q2-05", "جبنة شيدر شرائح 200جم", "ألبان", "Q2-2027", "مخطط", "زياد", "2027-04-15", "2027-04-16", "Approved",
      trial="2027-06-05", design="2027-05-15", els={"bd": "جديد", "ct": "موجود"},
      tasting=T("2027-05-28", [[5, 4, 4, 4, 4], [4, 4, 4, 4, 4], [5, 5, 4, 5, 4], [4, 4, 4, 4, 4], [4, 4, 5, 4, 4]]),
      cost=37, maxc=39, trade=50, cons=60, init=[OK] * 3, fin=[OK, OK, "معلق"],
      check=["تم", "تم", "تم", "تم", "تم", "تم", "لم يتم", "تم", "تم", "لم يتم"]),
    P("NPD-27Q2-06", "بسطرمة شرائح 125جم", "لحوم مصنعة", "Q2-2027", "غير مخطط - طلب الرئيس التنفيذي", "زياد", "2027-05-20",
      "2027-05-22", "Research", design="2027-05-14", els={"vc": "موجود", "st": "جديد"}, ceo="نعم"),
]
research = [
    dict(topic="سوق الجبن المدخن والمعتق", code="NPD-27Q1-01", quarter="Q1-2027", act="2027-01-14", owner="التسويق"),
    dict(topic="الزبادي عالي البروتين", code="NPD-27Q1-02", quarter="Q1-2027", act="2027-01-15", owner="التسويق"),
    dict(topic="اللحوم المصنعة الحارة", code="NPD-27Q1-03", quarter="Q1-2027", act="2027-01-18", owner="التسويق"),
    dict(topic="لانشون الدواجن المميز", code="NPD-27Q2-01", quarter="Q2-2027", act="2027-04-15", owner="التسويق"),
    dict(topic="الزيتون المحشي — طلب عميل", code="NPD-27Q2-02", quarter="Q2-2027", act=None, owner="المبيعات"),
    dict(topic="مشروبات الألبان بالتمر", code="NPD-27Q2-04", quarter="Q2-2027", act=None, owner="التسويق"),
]
weekly = [
    dict(date="2027-06-07", code="NPD-27Q2-02", stage="Research", done="البريف اتسلم 18/04", blockers="موافقة التشغيل لسه",
         decision="موافقة التشغيل على البريف", frm="م/محمد نوفل", due="2027-06-09", status="مفتوح"),
    dict(date="2027-06-07", code="NPD-27Q2-01", stage="Trial", done="تجربة إنتاج تانية", blockers="موافقة الإنتاج على العينة المبدئية",
         decision="موافقة الإنتاج", frm="الإنتاج", due="2027-06-14", status="مفتوح"),
    dict(date="2027-06-07", code="NPD-27Q2-05", stage="Approved", done="التجارب اتعتمدت 05/06", blockers="Batch Card",
         decision="اعتماد Batch Card", frm="الجودة", due="2027-06-15", status="مفتوح"),
    dict(date="2027-05-31", code="NPD-27Q1-02", stage="Launch", done="أول فاتورة 28/05", blockers="", decision="", frm="", due=None, status="مغلق"),
]
demo = dict(generated="2027-06-10", settings=S, quarters=Q, products=prods, research=research, weekly=weekly)
inject("npd-demo", demo)
print("demo injected:", len(prods))
