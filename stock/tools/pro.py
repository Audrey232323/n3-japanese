#!/usr/bin/env python3
"""看盤台進階資料：美債新聞分類、美國財政償債、總經、台股全市場財報與籌碼、事件"""
import csv, html, io, json, re, sys, time, urllib.parse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime

import sources as s

FD = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/"
TW, TP = "https://openapi.twse.com.tw/v1/", "https://www.tpex.org.tw/openapi/v1/"
num = s.num
ctx = {}          # update.py 會放入 put、old、note
KEEP = re.compile(r"^(\d{4}|00\d{2,4}[A-Z]?)$")     # 股票與 ETF，排除權證
closed = set()    # 這一輪拒絕連線的網站，不再重試


def retry(fn, n=3, wait=4):
    for i in range(n):
        try:
            return fn()
        except Exception as e:
            err = e
            time.sleep(wait * (i + 1))
    raise err


def jget(u, timeout=60, **k):
    return retry(lambda: json.loads(s.get(u, timeout, **k).decode("utf-8-sig")))


def roc(x):
    """民國日期 1151224、115/12/24 → 2026-12-24"""
    m = re.match(r"^\D*(\d{3})\D?(\d{2})\D?(\d{2})", str(x or ""))
    return "%d-%s-%s" % (int(m[1]) + 1911, m[2], m[3]) if m else ""


def fd(path, **q):
    q.setdefault("page[size]", 10000)
    return jget(FD + path + "?" + urllib.parse.urlencode(q))["data"]


# ================= 美債新聞 =================
CATS = [  # 代號, 比對字詞（標題）
    ("trump", r"川普|特朗普|白宮|Trump|White House"),
    ("tariff", r"關稅|tariff"),
    ("ceiling", r"債務上限|舉債上限|政府關門|停擺|撥款法案|debt.{0,40}(ceiling|limit)|shutdown|default on|sovereign default|債務違約|美國違約|技術性違約"),
    ("rating", r"(美國|主權|美債|美公債|國債).{0,14}(評等|降評|調降|展望)|(評等|降評).{0,14}(美國|美債|主權)|(穆迪|惠譽|標普全球|標普信評).{0,30}(美國|美債|財政|主權)|(Moody|Fitch|S&P Global|downgrade|credit rating).{0,60}(U\.?S|America|Treasur|sovereign)|(U\.S\.|US|America|sovereign).{0,40}(credit rating|downgrade|Moody|Fitch|AAA|AA\+)"),
    ("debt", r"國債|債務|赤字|償債|利息支出|財政|預算|大而美|deficit|national debt|interest cost|interest payment|net interest|fiscal|budget|CBO|solvency|borrowing"),
    ("supply", r"標售|發債|得標|投標|再融資|供給|auction|refunding|issuance|supply|Treasury bill"),
    ("foreign", r"(減持|增持|拋售|拋|賣出|買進|持有|回流).{0,14}(美債|美國公債|美國國債|美公債)|(美債|美公債|美國公債|美國國債).{0,10}(減持|增持|拋售|持有|外國|海外)|(中國|中資|日本|外國|海外|各國央行).{0,14}(美債|美公債|美國公債|美國國債)|foreign (holdings|demand|buyers|holders|investors|central banks)|(China|Japan|foreigners?|overseas)\b.{0,45}Treasur|TIC data"),
    ("fed", r"聯準會|Fed(?![a-z])|FOMC|升息|降息|鮑爾|華許|沃什|縮表|Federal Reserve|rate cut|rate hike|Powell|Warsh|Hassett"),
]
RELEVANT = r"美債|美國.{0,4}公債|美國.{0,6}國債|國債|公債|殖利率|債市|債券|債務|赤字|財政|聯準會|Fed(?![a-z])|升息|降息|美元|關稅|政府關門|評等|Treasur|yield|bond|debt|deficit|fiscal|budget|Federal Reserve|tariff|shutdown|interest rate|borrow"
US = r"[Dd]ebt [Cc]eiling|[Dd]ebt [Ll]imit|[Gg]overnment [Ss]hutdown|T-NOTE|美升息|美長債|美十年|美10年|美日|美國|美債|美公債|美聯儲|美財|美股|美元(?!償|$)|美利率|川普|特朗普|聯準會|Fed(?![a-z])|白宮|華府|財政部|CBO|FOMC|\bU\.?S\.?\b|America|Trump|Treasur(y|ies)|Washington|Congress|Senate|White House|Federal|Moody|Fitch"
NOT = r"Nigeria|\bCBN\b|₦|\bN\d|naira|Egypt|Kenya|Ghana|Pakistan|Albania|Zambia|Sri Lanka|Bangladesh|Philippine|\bBSP\b|\bTVM\b|Uganda|Tanzania|Namibia|T-Bill.{0,20}(RBI|Rs)|\bRBI\b|Treasury (SOL|BTC|ETH|SHIB|token|stock)|(SOL|BTC|ETH|Bitcoin|Ether|Solana|XRP|crypto|corporate|digital asset)\b.{0,20}treasury|treasury (company|companies|firm|strategy|management)|Leasehold|share buyback|County|School District|城投|地方政府債|非洲|印尼|墨西哥|印度|埃及|奈及利亞|巴基斯坦|陸債|中國國債"
NOTSRC = r"Nigeria|Business ?A\.?M|Businessamlive|Koha|Ahram|Punch|Vanguard News|Nairametrics|Ghana|Kenya|Zawya|MENAFN|Brand Icon|Stock Titan|TradingView"
HOT = r"違約|降評|關門|創.{0,6}新高|新低|暴跌|暴漲|飆|拋售|崩|緊急|破5%|default|downgrade|shutdown|record|surge|plunge|selloff|sell-off|highest|crisis"
Q_ZH = ["川普 美債", "川普 聯準會 利率", "川普 關稅 公債 殖利率", "美國 國債 利息 赤字", "美國 財政 償債 能力", "美國 債務上限", "美國 政府關門 撥款", "美國 主權 信用評等", "美債 標售 需求", "中國 日本 減持 美債", "聯準會 利率 決策", "美債 殖利率"]
Q_EN = ["Trump Treasury yields", "Trump bond market", "Trump Federal Reserve", "tariff revenue deficit", "US national debt interest costs", "federal budget deficit CBO", "debt ceiling Treasury", "US credit rating downgrade", "Treasury auction demand", "foreign holdings Treasuries China Japan"]


def rss(u):
    out = []
    for it in s.ET.fromstring(s.get(u, 30)).iter("item"):
        link, t = (it.findtext("link") or "").strip(), html.unescape((it.findtext("title") or "").strip())
        try:
            d = parsedate_to_datetime(it.findtext("pubDate")).astimezone(s.TPE)
        except Exception:
            continue
        if link.startswith("https://") and t:
            out.append((t, link, d, (it.findtext("source") or "").strip()))
    return out


STOP = set("the a an of to in on for and as at is are was be by with from its it that this than after over amid us u s says say will new could may more not but has have how why what".split())


def grams(t):
    """中文用相鄰兩字、英文用單字，判斷兩則標題是不是同一件事"""
    if not re.search(r"[\u4e00-\u9fff]", t):
        return set(re.findall(r"[a-z0-9.%]+", t.lower())) - STOP
    t = re.sub(r"[\W_]+", "", t.lower())
    return {t[i:i + 2] for i in range(len(t) - 1)}


def bondnews():
    rows, ok = [], 0
    jobs = [("zh", "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q + " when:21d", "hl": "zh-TW", "gl": "TW", "ceid": "TW:zh-Hant"})) for q in Q_ZH]
    jobs += [("en", "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q + " when:14d", "hl": "en-US", "gl": "US", "ceid": "US:en"})) for q in Q_EN]
    jobs += [("fed", "https://www.federalreserve.gov/feeds/press_monetary.xml"), ("wh", "https://www.whitehouse.gov/presidential-actions/feed/"), ("cbo", "https://www.cbo.gov/publications/all/rss.xml")]
    for l, u in jobs:
        try:
            r = rss(u)
            ok += 1
        except Exception as e:
            print("  [美債新聞]", u[:80], e)
            continue
        for t, link, d, src in r:
            if l in ("zh", "en"):
                t = re.sub(r"\s*[-|｜–]\s*%s\s*$" % re.escape(src), "", t) if src else t
                if not re.search(RELEVANT, t, re.I) or not re.search(US, t) or re.search(NOT, t, re.I) or re.search(NOTSRC, src, re.I) or (l == "en" and re.search(r"[Tt]reasury bills?", t) and not re.search(r"U\.?S|America|Fed", t)):
                    continue
            elif l == "wh":
                src = "白宮文件"
                if not re.search(r"tariff|dut(y|ies)|import|treasury|budget|debt|federal reserve|spending|fiscal|tax|bank", t, re.I):
                    continue
            else:
                src = {"fed": "聯準會", "cbo": "國會預算處"}[l]
                if l == "cbo" and not re.search(r"budget|debt|deficit|interest|econom|spending|revenue|outlook|treasury|tax", t, re.I):
                    continue
            c = [k for k, p in CATS if re.search(p, t, re.I)]
            c = {"wh": ["trump"], "fed": ["fed"], "cbo": ["debt"]}.get(l, []) + [x for x in c if not (l == "wh" and x == "trump") and not (l == "fed" and x == "fed") and not (l == "cbo" and x == "debt")]
            rows.append({"t": t[:160], "u": link, "d": d.strftime("%Y-%m-%d %H:%M"), "s": src[:30], "c": c or ["yield"], "l": "en" if l != "zh" else "zh", "o": 1 if l in ("fed", "wh", "cbo") else 0, "h": 1 if re.search(HOT, t, re.I) else 0})
        time.sleep(2.2)
    old = (ctx["old"]("bn.json", {}) or {}).get("n", [])
    lim = (s.now() - timedelta(days=45)).strftime("%Y-%m-%d")
    seen, keep = set(), []
    old = [r for r in old if r["o"] or (re.search(US, r["t"]) and not re.search(NOT, r["t"], re.I) and not re.search(NOTSRC, r["s"], re.I))]
    for r in old:                 # 規則更新後，舊新聞也用同一套分類
        r["c"] = ({"白宮文件": ["trump"], "聯準會": ["fed"], "國會預算處": ["debt"]}.get(r["s"], []) if r["o"] else []) + [k for k, p in CATS if re.search(p, r["t"], re.I)]
        r["c"] = list(dict.fromkeys(r["c"])) or ["yield"]
    for r in sorted(rows + old, key=lambda r: r["d"], reverse=True):       # 相同事件的多家報導併成一則
        if r["d"] < lim or r["u"] in seen:
            continue
        seen.add(r["u"])
        g = grams(r["t"])
        dup = next((k for k in keep[-160:] if k["l"] == r["l"] and k["d"][:10] >= (datetime.strptime(r["d"][:10], "%Y-%m-%d") - timedelta(days=2)).strftime("%Y-%m-%d") and len(g & k["_g"]) / max(1, min(len(g), len(k["_g"]))) > .62), None)
        if dup:
            dup["m"] = dup.get("m", 0) + 1 + r.get("m", 0)
            continue
        keep.append({**r, "_g": g})
    for k in keep:
        k.pop("_g")
    n = defaultdict(int)          # 最新 320 則，再補足每一類至少 45 則
    pick = []
    for i, k in enumerate(keep):
        if i < 320 or any(n[c] < 45 for c in k["c"] if c not in ("yield", "fed")):
            pick.append(k)
            for c in k["c"]:
                n[c] += 1
    keep = pick
    ctx["put"]("bn.json", {"at": int(time.time()), "n": keep})
    cnt = {k: sum(k in r["c"] for r in keep) for k, _ in CATS}
    ctx["note"]("美債新聞", ok >= len(jobs) * .6 and len(keep) > 30, "%d 則，來源 %d/%d；川普 %d、償債 %d" % (len(keep), ok, len(jobs), cnt["trump"], cnt["debt"]))


# ================= 美國財政與償債 =================
MONTHS = "January February March April May June July August September October November December".split()


def fiscal():
    o, bad = ctx["old"]("fiscal.json", {}) or {}, []

    def part(k, fn):
        try:
            o[k] = retry(fn, 2)
        except Exception as e:
            bad.append("%s:%s" % (k, e))
            print("  [財政]", k, e)

    def debt():
        r = fd("v2/accounting/od/debt_to_penny", fields="record_date,tot_pub_debt_out_amt,debt_held_public_amt", filter="record_date:gte:2012-01-01", sort="record_date")
        r = [[x["record_date"], round(num(x["tot_pub_debt_out_amt"]) / 1e9, 1), round((num(x["debt_held_public_amt"]) or 0) / 1e9, 1)] for x in r if num(x["tot_pub_debt_out_amt"])]
        m = {x[0][:7]: x for x in r}
        return sorted({x[0]: x for x in list(m.values()) + r[-30:]}.values())

    def avg():
        r = fd("v2/accounting/od/avg_interest_rates", fields="record_date,security_desc,avg_interest_rate_amt", filter="record_date:gte:2012-01-01", sort="record_date")
        want = {"Treasury Bills": 1, "Treasury Notes": 2, "Treasury Bonds": 3, "Total Marketable": 4, "Total Interest-bearing Debt": 5}
        m = {}
        for x in r:
            if x["security_desc"] in want:
                m.setdefault(x["record_date"][:7], [x["record_date"][:7]] + [None] * 5)[want[x["security_desc"]]] = num(x["avg_interest_rate_amt"])
        return [m[k] for k in sorted(m)]

    def gross():
        m = defaultdict(float)
        for x in fd("v2/accounting/od/interest_expense", fields="record_date,month_expense_amt", filter="record_date:gte:2012-01-01", sort="record_date"):
            m[x["record_date"][:7]] += num(x["month_expense_amt"]) or 0
        return [[k, round(m[k] / 1e9, 2)] for k in sorted(m)]

    def budget():
        m = {}
        for x in fd("v1/accounting/mts/mts_table_1", fields="record_date,classification_desc,current_month_gross_rcpt_amt,current_month_gross_outly_amt,src_line_nbr", filter="record_date:gte:2015-01-01", sort="record_date"):
            d = x["record_date"]
            if x["classification_desc"].strip() == MONTHS[int(d[5:7]) - 1] and num(x["current_month_gross_rcpt_amt"]):
                ln = int(x["src_line_nbr"])
                if d[:7] not in m or ln > m[d[:7]][0]:
                    m[d[:7]] = (ln, num(x["current_month_gross_rcpt_amt"]), num(x["current_month_gross_outly_amt"]))
        return [[k, round(m[k][1] / 1e9, 2), round(m[k][2] / 1e9, 2)] for k in sorted(m)]

    def net():
        r = fd("v1/accounting/mts/mts_table_9", fields="record_date,classification_desc,current_month_rcpt_outly_amt", filter="classification_desc:eq:Net Interest,record_date:gte:2015-01-01", sort="record_date")
        return [[x["record_date"][:7], round(num(x["current_month_rcpt_outly_amt"]) / 1e9, 2)] for x in r if num(x["current_month_rcpt_outly_amt"])]

    def tga():
        r = fd("v1/accounting/dts/operating_cash_balance", fields="record_date,account_type,open_today_bal,close_today_bal", filter="record_date:gte:%s" % (s.now() - timedelta(days=760)).strftime("%Y-%m-%d"), sort="record_date")
        return [[x["record_date"], round((num(x["open_today_bal"]) or num(x["close_today_bal"])) / 1e3, 1)] for x in r if "Closing Balance" in x["account_type"] and (num(x["open_today_bal"]) or num(x["close_today_bal"]))]

    def mix():
        r = fd("v1/debt/mspd/mspd_table_1", sort="-record_date", **{"page[size]": 20})
        d = r[0]["record_date"]
        return {"d": d, "r": [[x["security_type_desc"], x["security_class_desc"], round(num(x["total_mil_amt"]) / 1e3, 1)] for x in r if x["record_date"] == d and num(x["total_mil_amt"])]}

    def wall():
        """每一檔流通中公債的到期年份與票息（同一 CUSIP 增額發行只算一次餘額）"""
        d = fd("v1/debt/mspd/mspd_table_3_market", fields="record_date", sort="-record_date", **{"page[size]": 1})[0]["record_date"]
        c = {}
        for x in fd("v1/debt/mspd/mspd_table_3_market", filter="record_date:eq:" + d):
            a, m = num(x["outstanding_amt"]), x["maturity_date"]
            if not a or not re.match(r"\d{4}-\d\d-\d\d$", m or "") or "Total" in x["security_class1_desc"]:
                continue
            k = x["security_class2_desc"]
            if k not in c or a > c[k][0]:
                c[k] = (a, m, x["security_class1_desc"], num(x["interest_rate_pct"]) if "Bill" not in x["security_class1_desc"] else num(x["yield_pct"]))
        base, y = datetime.strptime(d, "%Y-%m-%d"), defaultdict(lambda: [0, 0, 0, 0, 0])
        for a, m, t, r in c.values():
            n = (datetime.strptime(m, "%Y-%m-%d") - base).days / 365.25
            b = y[min(30, int(max(0, n)))]
            i = 0 if "Bill" in t else 2 if ("Inflation" in t or "Floating" in t) else 1
            b[i] += a / 1e3
            if i == 1 and r is not None:
                b[3] += a / 1e3 * r
                b[4] += a / 1e3
        return {"d": d, "tot": round(sum(v[0] for v in c.values()) / 1e3, 1), "n": len(c), "y": [[k, round(v[0], 1), round(v[1], 1), round(v[2], 1), round(v[3] / v[4], 3) if v[4] else None] for k, v in sorted(y.items())]}

    def tic():
        L = [x.split("\t") for x in s.get("https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table5.txt", 40).decode("utf-8", "replace").splitlines()]
        h = next(i for i, x in enumerate(L) if x[0].strip() == "Country")
        cols = [x.strip() for x in L[h][1:] if x.strip()]
        rows = [[x[0].strip()] + [num(v) for v in x[1:len(cols) + 1]] for x in L[h + 1:] if len(x) > 3 and num(x[1]) is not None]
        return {"m": cols, "r": [r for r in rows if r[0] not in ("",)][:45]}

    def limit():
        """法定舉債上限與已使用的額度（財政部每日報表，單位百萬美元）"""
        r = fd("v1/accounting/dts/debt_subject_to_limit", filter="record_date:gte:%s" % (s.now() - timedelta(days=400)).strftime("%Y-%m-%d"), sort="record_date")
        m = defaultdict(lambda: defaultdict(float))
        for x in r:
            m[x["record_date"]][x["debt_catg"].strip()] += (num(x.get("close_today_bal")) or 0) / 1e3
        out = []
        for d in sorted(m):
            c = m[d]
            used = c["Debt Held by the Public"] + c["Intragovernmental Holdings"] - c["Debt Not Subject to Limit"] + c["Other Debt Subject to Limit"]
            if c["Statutory Debt Limit"] > 0 and used > 0:
                out.append([d, round(c["Statutory Debt Limit"], 1), round(used, 1)])
        if not out:
            raise RuntimeError("沒有上限資料")
        return out

    def gdp():
        r = jget("https://api.worldbank.org/v2/country/USA/indicator/NY.GDP.MKTP.CD?format=json&per_page=20")[1]
        return [[x["date"], round(x["value"] / 1e9, 1)] for x in r if x["value"]][:15]

    for k, f in (("debt", debt), ("avg", avg), ("gross", gross), ("bud", budget), ("net", net), ("tga", tga), ("mix", mix), ("wall", wall), ("tic", tic), ("limit", limit), ("gdp", gdp)):
        part(k, f)
    ctx["put"]("fiscal.json", o)
    ctx["note"]("美國財政部償債資料", len(bad) <= 1, "國債至 %s，利息至 %s %s" % (o.get("debt", [["?"]])[-1][0], o.get("net", [["?"]])[-1][0], ";".join(bad)[:90]))


# ================= 總經 =================
BLS = {"cpi": "CUSR0000SA0", "cpin": "CUUR0000SA0", "core": "CUSR0000SA0L1E", "coren": "CUUR0000SA0L1E", "un": "LNS14000000", "pay": "CES0000000001", "wage": "CES0500000003", "ppi": "WPUFD4"}


def macro():
    o, bad = ctx["old"]("macro.json", {}) or {}, []

    def part(k, fn):
        try:
            o[k] = fn()
        except Exception as e:
            bad.append("%s:%s" % (k, e))
            print("  [總經]", k, e)

    def bls():
        y = s.now().year
        j = json.loads(s.get("https://api.bls.gov/publicAPI/v1/timeseries/data/", 60, {"Content-Type": "application/json"}, json.dumps({"seriesid": list(BLS.values()), "startyear": str(y - 9), "endyear": str(y)}).encode()))
        inv, out = {v: k for k, v in BLS.items()}, {}
        for x in j["Results"]["series"]:
            out[inv[x["seriesID"]]] = sorted([["%s-%s" % (d["year"], d["period"][1:]), num(d["value"])] for d in x["data"] if d["period"] != "M13" and num(d["value"]) is not None])
        if not out.get("cpi"):
            raise RuntimeError(str(j.get("message"))[:100])
        return out

    def ny(kind, code):
        r = jget("https://markets.newyorkfed.org/api/rates/%s/%s/search.json?startDate=%d-01-01&endDate=%s" % (kind, code, s.now().year - 6, s.now().strftime("%Y-%m-%d")))["refRates"]
        r = sorted([[x["effectiveDate"], x["percentRate"]] + ([x.get("targetRateFrom"), x.get("targetRateTo")] if code == "effr" else []) for x in r if x.get("percentRate") is not None])
        return r[:-250:5] + r[-250:]

    def fg():
        j = jget("https://production.dataviz.cnn.io/index/fearandgreed/graphdata", headers={"Referer": "https://edition.cnn.com/"})
        f = j["fear_and_greed"]
        name = {"market_momentum_sp500": "股價動能", "stock_price_strength": "創高創低家數", "stock_price_breadth": "漲跌量能", "put_call_options": "賣權買權比", "market_volatility_vix": "波動率", "junk_bond_demand": "垃圾債需求", "safe_haven_demand": "避險需求"}
        return {"v": round(f["score"], 1), "d1": round(f["previous_close"], 1), "w1": round(f["previous_1_week"], 1), "m1": round(f["previous_1_month"], 1), "y1": round(f["previous_1_year"], 1), "t": f["timestamp"][:10],
                "p": [[n, round(j[k]["score"], 1)] for k, n in name.items() if k in j and j[k].get("score") is not None],
                "h": [[datetime.fromtimestamp(x["x"] / 1000, s.timezone.utc).strftime("%Y-%m-%d"), round(x["y"], 1)] for x in j["fear_and_greed_historical"]["data"]]}

    def cal():
        out = []
        for w in ("thisweek",):
            try:
                for x in json.loads(s.get("https://nfs.faireconomy.media/ff_calendar_%s.json" % w, 30)):
                    if x["impact"] in ("High", "Medium", "Holiday") and x["country"] in ("USD", "EUR", "JPY", "CNY", "GBP"):
                        d = datetime.fromisoformat(x["date"]).astimezone(s.TPE)
                        out.append([d.strftime("%Y-%m-%d %H:%M"), x["country"], x["title"], x["impact"], x.get("forecast") or "", x.get("previous") or ""])
            except Exception as e:
                print("  [財經日曆]", w, e)
        if not out:
            raise RuntimeError("沒有資料")
        old = [x for x in o.get("cal", []) if x[0] >= (s.now() - timedelta(days=10)).strftime("%Y-%m-%d")]
        return [list(x) for x in sorted({(x[0], x[1], x[2]): tuple(x) for x in old + out}.values())]

    for k, f in (("bls", bls), ("effr", lambda: ny("unsecured", "effr")), ("sofr", lambda: ny("secured", "sofr")), ("fg", fg), ("cal", cal)):
        part(k, f)
    ctx["put"]("macro.json", o)
    ctx["note"]("總經資料", len(bad) <= 1, "物價至 %s，日程 %d 項 %s" % ((o.get("bls") or {}).get("cpi", [["?"]])[-1][0], len(o.get("cal", [])), ";".join(bad)[:90]))


# ================= 台股全市場 =================
def clean(rows):
    return [{k.strip(): (v.strip() if isinstance(v, str) else v) for k, v in r.items()} for r in rows]


def opt(u):
    host = u.split("/")[2]
    if host in closed:
        return []
    try:
        r = clean(retry(lambda: json.loads(s.get(u, 90).decode("utf-8-sig")), 1 if host.endswith("tpex.org.tw") else 3))
        time.sleep(.8)
        return r
    except Exception as e:
        print("  [台股]", u.split("/v1/")[-1], e)
        if getattr(e, "code", 0) in (403, 429):       # 對方不讓這台主機連線就停，下次更新再試
            closed.add(host)
        return []


def company():
    """全市場公司：產業、營收、獲利、財務結構、融資、大戶持股"""
    old = ctx["old"]("co.json", {}) or {}
    old = {"c": {i: dict(zip(["ind"] + old["k"], [old["ind"][v[0]] if v[0] is not None else None] + v[1:])) for i, v in old["c"].items()}} if "k" in old else {}
    C = {}

    def g(r, *k):
        return next((r[x] for x in k if r.get(x) not in (None, "")), None)

    def row(r):
        i = g(r, "公司代號", "SecuritiesCompanyCode")
        return C.setdefault(i, {}) if i and re.match(r"^\d{4}$", i) else {}

    n = {}
    for u in (TW + "opendata/t187ap05_L", TP + "mopsfin_t187ap05_O"):
        R = opt(u)
        n[u[-6:]] = len(R)
        for r in R:
            c = row(r)
            c.update(ind=g(r, "產業別"), rm=str(g(r, "資料年月") or ""), rev=num(g(r, "營業收入-當月營收")), yoy=num(g(r, "營業收入-去年同月增減(%)")), mom=num(g(r, "營業收入-上月比較增減(%)")), cy=num(g(r, "累計營業收入-前期比較增減(%)")))
    for u in (TW + "opendata/t187ap14_L", TP + "mopsfin_t187ap14_O"):
        for r in opt(u):
            c = row(r)
            v, op, ni = num(g(r, "營業收入")), num(g(r, "營業利益")), num(g(r, "稅後淨利"))
            c.update(q="%sQ%s" % (int(g(r, "年度", "Year") or 0) + 1911, g(r, "季別")), eps=num(g(r, "基本每股盈餘(元)", "基本每股盈餘")), ni=ni)
            c.setdefault("ind", g(r, "產業別"))
            if v:
                c.update(om=round(op / v * 100, 2) if op is not None else None, nm=round(ni / v * 100, 2) if ni is not None else None)
    for r in opt(TW + "opendata/t187ap17_L"):
        c = row(r)
        c["gm"] = num(g(r, "毛利率(%)(營業毛利)/(營業收入)"))
    for u in [TW + "opendata/t187ap07_L_" + k for k in ("ci", "fh", "basi", "bd", "ins", "mim")] + [TP + "mopsfin_t187ap07_O_" + k for k in ("ci", "bd")]:
        for r in opt(u):
            c = row(r)
            A, L, E, ca, cl = (num(g(r, *k)) for k in (("資產總計", "資產總額"), ("負債總計", "負債總額"), ("權益總計", "權益總額"), ("流動資產",), ("流動負債",)))
            if A and E:
                c.update(dr=round((L or 0) / A * 100, 1), cr=round(ca / cl * 100, 0) if ca and cl else None, bv=num(g(r, "每股參考淨值")))
                if c.get("ni") is not None and c.get("q"):
                    c["roe"] = round(c["ni"] / E * 100 * 4 / int(c["q"][-1]), 2)       # 年化
    for r in opt(TW + "exchangeReport/MI_MARGN"):
        if r.get("股票代號") in C:
            C[r["股票代號"]].update(mg=num(r["融資今日餘額"]), mgc=(num(r["融資今日餘額"]) or 0) - (num(r["融資前日餘額"]) or 0), sh=num(r["融券今日餘額"]))
    for r in opt(TP + "tpex_mainboard_margin_balance"):
        i = r.get("SecuritiesCompanyCode")
        if i in C:
            C[i].update(mg=num(r["MarginPurchaseBalance"]), mgc=(num(r["MarginPurchaseBalance"]) or 0) - (num(r["MarginPurchaseBalancePreviousDay"]) or 0), sh=num(r["ShortSaleBalance"]))
    fresh = len(C)
    for i, o in old.get("c", {}).items():       # 某個來源暫時沒回應時，沿用上一份的公司與欄位
        c = C.setdefault(i, {})
        for k, v in o.items():
            if c.get(k) is None:
                c[k] = v
    K = ["rm", "rev", "yoy", "mom", "cy", "q", "eps", "gm", "om", "nm", "roe", "dr", "cr", "bv", "mg", "mgc", "sh"]
    if not C:
        raise RuntimeError("沒有取得任何公司資料")
    ind = sorted({c["ind"] for c in C.values() if c.get("ind")})
    fx = lambda v: round(v, 2) if isinstance(v, float) else v
    ctx["put"]("co.json", {"at": int(time.time()), "k": K, "ind": ind, "c": {i: [ind.index(c["ind"]) if c.get("ind") else None] + [fx(c.get(k)) for k in K] for i, c in sorted(C.items())}})
    ctx["note"]("全市場財報", fresh > 900, "%d 家（這次更新 %d 家%s），營收 %s" % (len(C), fresh, "，櫃買中心未回應" if closed else "", max((c.get("rm") or "" for c in C.values()), default="")))


def holders():
    """集保每週股權分散：400 張以上、1000 張以上大戶持股比例與總股東人數"""
    o = ctx["old"]("hold.json", {}) or {"d": [], "s": {}}
    day, B = "", {}
    for r in csv.reader(io.StringIO(retry(lambda: s.get("https://opendata.tdcc.com.tw/getOD.ashx?id=1-5", 120)).decode("utf-8-sig", "replace"))):
        if len(r) < 6 or not r[0].isdigit():
            continue
        i, lv, day = r[1].strip(), int(r[2]), r[0]
        if not re.match(r"^(\d{4}|00\d{2,4}[A-Z]?)$", i):
            continue
        b = B.setdefault(i, [0, 0, 0])
        p = float(r[5] or 0)
        if 12 <= lv <= 15:
            b[0] += p
        if lv == 15:
            b[1] += p
        if lv == 17:
            b[2] = int(r[3])
    d = "%s-%s-%s" % (day[:4], day[4:6], day[6:8])
    if len(B) < 1500:
        raise RuntimeError("集保資料不完整 %d" % len(B))
    if d not in o["d"]:
        k = len(o["d"])
        o["d"].append(d)
        for i in set(B) | set(o["s"]):
            o["s"].setdefault(i, [None] * k).append([round(B[i][0], 2), round(B[i][1], 2), B[i][2]] if i in B else None)
        if len(o["d"]) > 26:
            o["d"] = o["d"][-26:]
            o["s"] = {i: v[-26:] for i, v in o["s"].items() if any(v[-26:])}
        ctx["put"]("hold.json", o)
    ctx["note"]("集保大戶持股", True, "%s，%d 檔，累積 %d 週" % (d, len(B), len(o["d"])))


def twmarket():
    o, bad = ctx["old"]("tw.json", {}) or {}, []

    def part(k, fn):
        try:
            v = fn()
            if v:
                o[k] = v
            else:
                bad.append(k)
        except Exception as e:
            bad.append("%s:%s" % (k, e))
            print("  [台股大盤]", k, e)

    def inst():
        m = {}
        for r in s.finmind("TaiwanStockTotalInstitutionalInvestors", "", 760):
            k = "f" if r["name"].startswith("Foreign") else "t" if r["name"] == "Investment_Trust" else "s" if r["name"].startswith("Dealer") else None
            if k:
                m.setdefault(r["date"], {"f": 0, "t": 0, "s": 0})[k] += (r["buy"] - r["sell"]) / 1e8
        return [[d, round(m[d]["f"], 1), round(m[d]["t"], 1), round(m[d]["s"], 1)] for d in sorted(m)]

    def margin():
        m = {}
        for r in s.finmind("TaiwanStockTotalMarginPurchaseShortSale", "", 760):
            if r["name"] == "MarginPurchaseMoney":
                m.setdefault(r["date"], [None, None])[0] = round(r["TodayBalance"] / 1e8, 1)
            elif r["name"] == "ShortSale":
                m.setdefault(r["date"], [None, None])[1] = r["TodayBalance"]
        return [[d] + m[d] for d in sorted(m)]

    def fut():
        m = {}
        for r in s.finmind("TaiwanFuturesInstitutionalInvestors", "TX", 760):
            k = {"外資": 0, "投信": 1, "自營商": 2}.get(r["institutional_investors"])
            if k is not None:
                m.setdefault(r["date"], [0, 0, 0])[k] = r["long_open_interest_balance_volume"] - r["short_open_interest_balance_volume"]
        return [[d] + m[d] for d in sorted(m)]

    def pcr():
        new = {("%s-%s-%s" % (r["Date"][:4], r["Date"][4:6], r["Date"][6:8])): [num(r["PutCallVolumeRatio%"]), num(r["PutCallOIRatio%"])] for r in jget("https://openapi.taifex.com.tw/v1/PutCallRatio")}
        for x in o.get("pcr", []):
            new.setdefault(x[0], x[1:])
        return [[d] + new[d] for d in sorted(new)][-250:]

    def turn():
        new = {roc(r["Date"]): [round(num(r["TradeValue"]) / 1e8, 0), num(r["TAIEX"]), num(r["Change"])] for r in opt(TW + "exchangeReport/FMTQIK")}
        for x in o.get("turn", []):
            new.setdefault(x[0], x[1:])
        return [[d] + new[d] for d in sorted(new)][-250:]

    def idx():
        r = [x for x in opt(TW + "exchangeReport/MI_INDEX") if x["指數"].endswith("類指數") and x["指數"] not in ("水泥窯製類指數", "塑膠化工類指數", "機電類指數", "化學生技醫療類指數")]
        return r and {"d": roc(r[0]["日期"]), "r": [[x["指數"].replace("類指數", ""), num(x["收盤指數"]), (num(x["漲跌百分比"]) or 0) * (-1 if x["漲跌"] == "-" and (num(x["漲跌百分比"]) or 0) > 0 else 1)] for x in r]}

    def warn():
        per = lambda x: [roc(y) for y in re.split(r"[~～]", x or "")][:2]
        a = [["處置", r["Code"], r["Name"], per(r["DispositionPeriod"]), r["ReasonsOfDisposition"][:60]] for r in opt(TW + "announcement/punish") if r.get("Code")]
        a += [["處置", r["SecuritiesCompanyCode"], r["CompanyName"], per(r["DispositionPeriod"]), r["DispositionReasons"][:60]] for r in opt(TP + "tpex_disposal_information") if len(r.get("SecuritiesCompanyCode", "")) == 4]
        a += [["注意", r["Code"], r["Name"], [], r["RecentlyMetAttentionSecuritiesCriteria"][:70]] for r in opt(TW + "announcement/notetrans") if r.get("Code")]
        a += [["注意", r["SecuritiesCompanyCode"], r["CompanyName"], [], r["TradingInformation"][:70]] for r in opt(TP + "tpex_trading_warning_information") if len(r.get("SecuritiesCompanyCode", "")) == 4]
        a = [x for x in a if KEEP.match(x[1])]
        lost = {x[1]: x for x in o.get("warn", []) if closed and x[0] == "處置" and x[3] and x[3][-1] >= s.now().strftime("%Y-%m-%d")}
        return a + [x for i, x in lost.items() if i not in {y[1] for y in a}]

    def exd():
        a = [[roc(r["Date"]), r["Code"], r["Name"], r["Exdividend"], num(r["CashDividend"]) or 0, num(r["StockDividendRatio"]) or 0] for r in opt(TW + "exchangeReport/TWT48U_ALL")]
        a += [[roc(r["ExRrightsExDividendDate"]), r["SecuritiesCompanyCode"], r["CompanyName"], r["ExRrightsExDividend"].replace("除", ""), num(r["CashDividend"]) or 0, num(r["StockDividendRatio"]) or 0] for r in opt(TP + "tpex_exright_prepost")]
        have = {(x[0], x[1]) for x in a}
        a += [x for x in o.get("exd", []) if (x[0], x[1]) not in have and x[0] >= (s.now() - timedelta(days=5)).strftime("%Y-%m-%d")]
        return sorted(x for x in a if x[0] and KEEP.match(x[1]))

    def hol():
        """證交所公布的休市日；清單裡也有「開始交易日」「最後交易日」這類提醒"""
        new = [[roc(r["Date"]), r["Name"].strip(), ""] for r in opt(TW + "holidaySchedule/holidaySchedule") if r.get("Date")]
        have = {x[0] for x in new}
        return sorted(x for x in new + [x for x in o.get("hol", []) if x[0] not in have] if x[0] >= (s.now() - timedelta(days=5)).strftime("%Y-%m-%d"))

    def ann():
        a = []
        for u in (TW + "opendata/t187ap04_L", TP + "mopsfin_t187ap04_O"):
            for r in opt(u):
                t = str(r.get("發言時間", "")).zfill(6)
                a.append([roc(r["發言日期"]) + " %s:%s" % (t[:2], t[2:4]), r.get("公司代號") or r.get("SecuritiesCompanyCode"), r.get("公司名稱") or r.get("CompanyName"), re.sub(r"\s+", "", r.get("主旨", ""))[:140], re.sub(r"[ \t\r　]+", " ", r.get("說明", "")).strip()[:360]])
        lim = (s.now() - timedelta(days=9)).strftime("%Y-%m-%d")
        m = {(x[0], x[1], x[3]): x for x in ((ctx["old"]("ann.json", []) or []) + a) if x[0] >= lim}
        v = sorted(m.values(), key=lambda x: x[0], reverse=True)[:900]
        ctx["put"]("ann.json", v)
        return len(v)

    for k, f in (("inst", inst), ("margin", margin), ("fut", fut), ("pcr", pcr), ("turn", turn), ("idx", idx), ("warn", warn), ("exd", exd), ("hol", hol), ("ann", ann)):
        part(k, f)
    ctx["put"]("tw.json", o)
    ctx["note"]("台股籌碼與公告", len(bad) <= 2, "法人至 %s，公告 %d 則，除權息 %d 檔 %s" % (o.get("inst", [["?"]])[-1][0], o.get("ann") or 0, len(o.get("exd", [])), ";".join(bad)[:80]))


# ================= 美股財報（Yahoo） =================
YF = {"OperatingRevenue": "rev", "OrdinarySharesNumber": "sh", "NetIncomeCommonStockholders": "nic", "GrossProfit": "gp", "OperatingIncome": "op", "NetIncome": "ni", "FreeCashFlow": "fcf", "OperatingCashFlow": "ocf", "StockholdersEquity": "eq", "TotalAssets": "as", "TotalDebt": "debt", "CurrentAssets": "ca", "CurrentLiabilities": "cl"}


def usfin(ids):
    def one(i):
        try:
            ty = ",".join(["quarterly" + k for k in YF] + ["annual" + k for k in YF] + ["trailingPeRatio", "trailingMarketCap", "trailingPbRatio", "trailingForwardPeRatio"])
            u = "https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/%s?symbol=%s&type=%s&period1=1420070400&period2=%d" % (i, i, ty, time.time())
            q, a, t, cur, sg = {}, {}, {}, "", {}
            for r in json.loads(s.get(u, 30))["timeseries"]["result"]:
                k = r["meta"]["type"][0]
                for x in r.get(k) or []:
                    if not x:
                        continue
                    v = x["reportedValue"]["raw"]
                    cur = x.get("currencyCode") or cur
                    if k.endswith("OperatingRevenue"):
                        for z, n in (("b", "businessSegmentData"), ("g", "geographicSegmentData")):
                            if x.get(n) and x["asOfDate"] >= sg.get(z, {}).get("d", ""):
                                sg[z] = {"d": x["asOfDate"], "p": x.get("periodType"), "r": [[y["segmentName"], y["dataValue"]] for y in x[n] if y.get("dataValue")]}
                    if k.startswith("trailing"):
                        t[k[8:]] = v
                    else:
                        (q if k[0] == "q" else a).setdefault(x["asOfDate"], {})[YF[k[9:] if k[0] == "q" else k[6:]]] = v
            if not a and not q:
                return 0
            for z in list(q.values()) + list(a.values()):         # 沒有現成的每股盈餘：歸屬普通股淨利除以期末股數
                if cur == "USD" and i != "BRK-B" and z.get("sh") and z.get("nic") is not None:
                    z["eps"] = round(z["nic"] / z["sh"], 3)
            ctx["put"]("us/%s.json" % i, {"cur": cur, "seg": sg, "q": [[d, q[d]] for d in sorted(q)][-9:], "a": [[d, a[d]] for d in sorted(a)][-6:], "t": t})
            return 1
        except Exception as e:
            print("  [美股財報]", i, e)
            return 0
    with ThreadPoolExecutor(3) as ex:
        n = sum(ex.map(one, ids))
    ctx["note"]("美股財報", n >= len(ids) * .7, "%d/%d 檔" % (n, len(ids)))


def run(full_us=()):
    for name, f in (("美債新聞", bondnews), ("美國財政部償債資料", fiscal), ("總經資料", macro), ("台股籌碼與公告", twmarket), ("全市場財報", company), ("集保大戶持股", holders)):
        try:
            f()
        except Exception as e:
            ctx["note"](name, False, e)
    if full_us:
        usfin(full_us)
