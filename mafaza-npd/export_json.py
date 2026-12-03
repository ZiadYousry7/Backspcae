# -*- coding: utf-8 -*-
"""
تحديث اللوحة من إكسيل زياد:
  python3 export_json.py "مفازا_المنتجات_الجديدة_تفصيلي.xlsx"
بيقرا خلايا الإدخال بس (مش المعادلات) ويحط كتلة JSON جوه dashboard.html.
"""
import sys, json, re, datetime as dt, os
import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "مفازا_المنتجات_الجديدة_تفصيلي.xlsx")
html = os.path.join(HERE, "dashboard.html")
cols = json.load(open(os.path.join(HERE, "columns.json"), encoding="utf-8"))
wb = openpyxl.load_workbook(src)

def iso(v):
    if isinstance(v, (dt.datetime, dt.date)):
        return v.strftime("%Y-%m-%d")
    return None

def val(v):
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v

s = wb["الإعدادات"]
ELK = ["st", "bd", "cp", "ct", "vc", "jr", "ot"]
settings = dict(
    curQ="Q%s-%s" % (s["B5"].value, s["B4"].value), unplMax=s["B13"].value or 2,
    apprDays=s["B20"].value, briefDay=s["B19"].value, designDay=s["B21"].value,
    crom=s["B22"].value, label=s["B23"].value, cromApp=s["B24"].value, warn=s["B25"].value,
    followDate=iso(s["B14"].value), showTest=s["B16"].value,
    weights=[s["B%d" % r].value for r in range(37, 42)], passAvg=s["B43"].value, passMin=s["B44"].value,
    minTasters=s["B45"].value,
    elements=[dict(k=ELK[i], name=s["A%d" % (28 + i)].value, dur=s["B%d" % (28 + i)].value or 0) for i in range(7)])
quarters = []
for r in range(5, 17):
    y, n = s["E%d" % r].value, s["F%d" % r].value
    if y and n:
        quarters.append(dict(q="Q%s-%s" % (n, y), y=y, n=n, x=s["K%d" % r].value, lock=iso(s["L%d" % r].value)))

B, R, Dd, L = (wb[n] for n in ["البريف", "R&D", "التصميم والتغليف", "الإطلاق"])
g = lambda ws, sk, k, r: ws["%s%d" % (cols[sk][k], r)].value

tast = {}
t = wb["التذوق"]
for row in t.iter_rows(min_row=6, values_only=True):
    if row[0] and all(isinstance(x, (int, float)) for x in row[4:9]):
        tast.setdefault(str(row[0]).strip(), []).append(dict(dept=row[3], s=list(row[4:9])))

products = []
for r in range(5, 65):
    code = val(g(B, "b", "code", r))
    if not code:
        continue
    products.append(dict(
        code=code, test=val(g(B, "b", "test", r)), quarter=val(g(B, "b", "quarter", r)), type=val(g(B, "b", "type", r)),
        ceo=val(g(B, "b", "ceo", r)), added=iso(g(B, "b", "added", r)), name=val(g(B, "b", "name", r)) or code,
        cat=val(g(B, "b", "cat", r)), owner=val(g(B, "b", "owner", r)), briefAct=iso(g(B, "b", "brief_act", r)),
        appr={k: [val(g(B, "b", "s_" + k, r)), iso(g(B, "b", "s_%s_d" % k, r))] for k in ["sales", "mkt", "ops", "mgmt"]},
        stage=val(g(R, "r", "stage", r)), trialAppr=iso(g(R, "r", "trial_appr", r)),
        designAct=iso(g(Dd, "d", "act", r)), designMgmt=iso(g(Dd, "d", "mgmt", r)),
        els={k: [val(g(Dd, "d", k + "_req", r)), val(g(Dd, "d", k + "_new", r))] for k in ELK},
        launchAct=iso(g(L, "l", "launch_act", r)), tasting=tast.get(code, [])))

data = dict(generated=dt.date.today().isoformat(), settings=settings, quarters=quarters, products=products)
blob = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
page = open(html, encoding="utf-8").read()
page = re.sub(r'(<script type="application/json" id="npd-data">\n).*?(\n</script>)', lambda m: m.group(1) + blob + m.group(2), page, flags=re.S)
open(html, "w", encoding="utf-8").write(page)
open(os.path.join(HERE, "data.json"), "w", encoding="utf-8").write(json.dumps(data, ensure_ascii=False, indent=1))
print("products:", len(products), "-> dashboard.html updated")
