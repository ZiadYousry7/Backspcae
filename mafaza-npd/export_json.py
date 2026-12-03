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

ws = wb["المتابعة"]
g = lambda k, r: val(ws["%s%d" % (cols[k], r)].value)
products, research, weekly = [], [], []
for r in range(5, 105):
    code = g("code", r)
    if not code:
        continue
    b = lambda k: g(k, r)
    tn = b("t_n")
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
        rnd=dict(stage=b("stage"), dates=dict(research=b("d_research"), proto=b("d_proto"), test=b("d_test"), trial=b("d_trial")),
                 trialAppr=b("trial_appr"), init=[b(k) for k in ["i_mkt", "i_qa", "i_prod"]], fin=[b(k) for k in ["f_mkt", "f_qa", "f_prod"]],
                 cost=b("act_cost"), checklist=[b("ck%d" % i) for i in range(10)], notes=None),
        tasting=[], tastingAgg=dict(date=b("t_date"), n=tn, rnd=b("t_rnd"), com=b("t_com"),
                                    avg=[b(k) for k in ["t_taste", "t_comp", "t_texture", "t_look", "t_smell"]]) if tn else None,
        design=dict(act=b("d_act"), mgmt=b("d_mgmt"), els={k: [b(k + "_req"), b(k + "_new")] for k in ELK},
                    cromAppAct=b("crom_app_act"), packAct=b("pack_act"), notes=None),
        launch=dict(act=b("launch_act"), notes=None),
        eval=dict(first=b("first"), repeat=b("repeat"), reach=b("reach"), sales3=b("sales3"), catavg=b("catavg"), margin=b("margin"),
                  returns=b("returns"), decision=b("zd"), date=b("zd_date"), notes=None)))
    if b("mr_topic") or b("mr_act"):
        research.append(dict(topic=b("mr_topic") or "ريسيرش " + code, code=code, quarter=b("quarter"), act=b("mr_act"), owner=b("owner"), notes=None))
    if b("w_date") or b("w_dec") or b("w_done"):
        weekly.append(dict(date=b("w_date"), code=code, stage=b("stage"), done=b("w_done"), blockers=b("w_block"), decision=b("w_dec"),
                           frm=b("w_from"), due=b("w_due"), status=b("w_status")))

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
