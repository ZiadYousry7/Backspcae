# -*- coding: utf-8 -*-
"""
تحديث اللوحة من إكسيل زياد:
  python3 export_json.py "مفازا_المنتجات_الجديدة_تفصيلي.xlsx"
بيقرا خلايا الإدخال بس (مش المعادلات) ويحط كتلة JSON جوه dashboard.html (id="npd-data").
"""
import sys, json, re, datetime as dt, os
import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "مفازا_المنتجات_الجديدة_تفصيلي.xlsx")
html = os.path.join(HERE, "dashboard.html")
cols = json.load(open(os.path.join(HERE, "columns.json"), encoding="utf-8"))
wb = openpyxl.load_workbook(src)
ELK = ["st", "bd", "cp", "ct", "vc", "jr", "ot"]


def iso(v):
    return v.strftime("%Y-%m-%d") if isinstance(v, (dt.datetime, dt.date)) else None


def val(v):
    if isinstance(v, str):
        v = v.strip()
        return v or None
    if isinstance(v, (dt.datetime, dt.date)):
        return iso(v)
    return v


s = wb["الإعدادات"]
settings = dict(
    curQ="Q%s-%s" % (s["B5"].value, s["B4"].value), unplMax=s["B13"].value or 2,
    apprDays=s["B20"].value, briefDay=s["B19"].value, designDay=s["B21"].value,
    crom=s["B22"].value, label=s["B23"].value, cromApp=s["B24"].value, warn=s["B25"].value,
    followDate=iso(s["B14"].value), showTest=s["B16"].value,
    weights=[s["B%d" % r].value for r in range(37, 42)], passAvg=s["B43"].value, passMin=s["B44"].value,
    minTasters=s["B45"].value, evCont=s["B48"].value, evMod=s["B49"].value,
    elements=[dict(k=ELK[i], name=s["A%d" % (28 + i)].value, dur=s["B%d" % (28 + i)].value or 0) for i in range(7)])
quarters = []
for r in range(5, 17):
    y, n = s["E%d" % r].value, s["F%d" % r].value
    if y and n:
        quarters.append(dict(q="Q%s-%s" % (n, y), y=y, n=n, x=s["K%d" % r].value, lock=iso(s["L%d" % r].value)))

B, R, Dd, L, E = (wb[n] for n in ["البريف", "R&D", "التصميم والتغليف", "الإطلاق", "تقييم ما بعد الإطلاق"])
g = lambda ws, sk, k, r: val(ws["%s%d" % (cols[sk][k], r)].value)

tast = {}
for row in wb["التذوق"].iter_rows(min_row=6, values_only=True):
    if row[0] and all(isinstance(x, (int, float)) for x in row[4:9]):
        tast.setdefault(str(row[0]).strip(), []).append(dict(date=iso(row[1]), name=val(row[2]), dept=val(row[3]), s=list(row[4:9])))

products = []
for r in range(5, 65):
    code = g(B, "b", "code", r)
    if not code:
        continue
    b = lambda k: g(B, "b", k, r)
    products.append(dict(
        code=code, test=b("test"), quarter=b("quarter"), type=b("type"), ceo=b("ceo"), added=b("added"),
        name=b("name") or code, cat=b("cat"), owner=b("owner"),
        brief=dict(goal=b("goal"), target=b("target"), channel=b("channel"), competitor=b("competitor"), compPrice=b("comp_price"),
                   desc=b("desc"), size=b("size"), pack=b("pack"), shelf=b("shelf"), usp=b("usp")),
        f02=dict(cust=b("cust"), custCode=b("cust_code"), requester=b("requester"), reqDate=b("req_date"), spec=b("cust_spec"),
                 qty=b("sample_qty"), due=b("cust_due")),
        eco=dict(consPrice=b("cons_price"), tradePrice=b("trade_price"), maxCost=b("max_cost"), fcQty=b("fc_qty")),
        briefAct=b("brief_act"),
        appr={k: [b("s_" + k), b("s_%s_d" % k)] for k in ["sales", "mkt", "ops", "mgmt"]},
        hashem=[b("hashem"), b("hashem_d")],
        th=dict(repeat=b("th_repeat"), reach=b("th_reach"), vel=b("th_vel"), margin=b("th_margin"), returns=b("th_returns")),
        notes=b("notes"),
        rnd=dict(stage=g(R, "r", "stage", r), dates=dict(research=g(R, "r", "d_research", r), proto=g(R, "r", "d_proto", r),
                                                           test=g(R, "r", "d_test", r), trial=g(R, "r", "d_trial", r)),
                 trialAppr=g(R, "r", "trial_appr", r),
                 init=[g(R, "r", k, r) for k in ["i_mkt", "i_qa", "i_prod"]], fin=[g(R, "r", k, r) for k in ["f_mkt", "f_qa", "f_prod"]],
                 cost=g(R, "r", "act_cost", r), checklist=[g(R, "r", "ck%d" % i, r) for i in range(10)], notes=g(R, "r", "notes", r)),
        tasting=tast.get(code, []),
        design=dict(act=g(Dd, "d", "act", r), mgmt=g(Dd, "d", "mgmt", r),
                    els={k: [g(Dd, "d", k + "_req", r), g(Dd, "d", k + "_new", r)] for k in ELK}, notes=g(Dd, "d", "notes", r)),
        launch=dict(act=g(L, "l", "launch_act", r), notes=g(L, "l", "notes", r)),
        eval=dict(first=g(E, "e", "first", r), repeat=g(E, "e", "repeat", r), reach=g(E, "e", "reach", r), sales3=g(E, "e", "sales3", r),
                  catavg=g(E, "e", "catavg", r), margin=g(E, "e", "margin", r), returns=g(E, "e", "returns", r),
                  decision=g(E, "e", "zd", r), notes=g(E, "e", "notes", r))))

research = []
for row in wb["الماركت ريسيرش"].iter_rows(min_row=5, max_col=9, values_only=True):
    if row[0]:
        research.append(dict(topic=val(row[0]), code=val(row[1]), quarter=val(row[3]), act=iso(row[5]), owner=val(row[7]), notes=val(row[8])))
weekly = []
for row in wb["التحديث الأسبوعي"].iter_rows(min_row=5, max_col=10, values_only=True):
    if row[0] or row[1]:
        weekly.append(dict(date=iso(row[0]), code=val(row[1]), stage=val(row[3]), done=val(row[4]), blockers=val(row[5]),
                           decision=val(row[6]), frm=val(row[7]), due=iso(row[8]), status=val(row[9])))

data = dict(generated=dt.date.today().isoformat(), settings=settings, quarters=quarters, products=products,
            research=research, weekly=weekly)


def inject(block_id, obj):
    blob = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    page = open(html, encoding="utf-8").read()
    pat = r'(<script type="application/json" id="%s">\n).*?(\n</script>)' % block_id
    assert re.search(pat, page, flags=re.S), block_id
    page = re.sub(pat, lambda m: m.group(1) + blob + m.group(2), page, flags=re.S)
    open(html, "w", encoding="utf-8").write(page)


if __name__ == "__main__":
    inject("npd-data", data)
    open(os.path.join(HERE, "data.json"), "w", encoding="utf-8").write(json.dumps(data, ensure_ascii=False, indent=1))
    print("products:", len(products), "research:", len(research), "weekly:", len(weekly), "-> dashboard.html updated")
