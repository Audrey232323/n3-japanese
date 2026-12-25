#!/usr/bin/env python3
"""看盤台資料更新：在 GitHub Actions 執行，把真實行情寫成 JSON 檔（放在 stock-data 分支）。
用法：update.py <輸出資料夾> <full|quotes>
"""
import json, os, re, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor

os.environ.setdefault("KPT_DATA", tempfile.mkdtemp())
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sources as s
import pro

OUT, MODE = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)


def put(name, obj):
    p = os.path.join(OUT, name)
    os.makedirs(os.path.dirname(p) or ".", exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def old(name, default=None):
    try:
        with open(os.path.join(OUT, name), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


POOL = json.loads(subprocess.check_output(["node", "-e", "const C=require(process.argv[1]);console.log(JSON.stringify([...C.INDEX,...C.RATES,...C.POOL].map(x=>({id:x.id,name:x.name,mkt:x.mkt,sector:x.sector||''}))))", os.path.join(HERE, "..", "core.js")]))
IDS = [x["id"] for x in POOL]
MKT = {x["id"]: x["mkt"] for x in POOL}
s.mkt_of = lambda i: MKT.get(i) or ("US" if not i[0].isdigit() else "TW")
status = old("status.json", {})


def note(k, ok, msg=""):
    status[k] = {"ok": bool(ok), "at": s.now().strftime("%m-%d %H:%M"), "msg": str(msg)[:160]}
    print(("OK  " if ok else "FAIL"), k, msg, flush=True)


def quotes():
    prev, got, src = (old("q.json", {}) or {}).get("q", {}), {}, {}
    tw = [i for i in IDS if (i in s.INDEX and s.INDEX[i][0]) or i[0].isdigit()]
    for k in range(0, len(tw), 35):
        try:
            b = s.twse_batch(tw[k:k + 35])
            got.update(b)
        except Exception as e:
            note("證交所即時", False, e)
        time.sleep(1.5)
    if got:
        note("證交所即時", True, "%d/%d 檔" % (len(got), len(tw)))

    def y(i):
        for n in range(2):
            try:
                return i, s.yquote(i)
            except Exception as e:
                err = e
                time.sleep(1 + n)
        return i, err
    rest = [i for i in IDS if i not in got]
    if 8 <= s.now().hour < 16 and time.time() - (status.get("ran") or {}).get("full", 0) < 12 * 3600:
        rest = [i for i in rest if MKT[i] != "US" or i not in prev]      # 台股盤中美股沒開盤，不必重抓
    bad = None
    with ThreadPoolExecutor(4) as ex:
        n = 0
        for i, v in ex.map(y, rest):
            if isinstance(v, dict):
                got[i] = v
                n += 1
            else:
                bad = v
    note("Yahoo 報價", n >= len(rest) * .7, "%d/%d 檔 %s" % (n, len(rest), bad or ""))
    for i, v in got.items():          # Yahoo 的昨收不一定可靠，以日線前一日收盤為準
        if v["src"] == "Yahoo":
            b = [x for x in (old("h/%s.json" % i) or {"b": []})["b"] if x[0] < v["d"]]
            if b and abs(v["p"] / b[-1][4] - 1) < .5:
                v["prev"] = b[-1][4]
    y = (old("b.json", {}) or {}).get("y") or []
    for i, c in {"US5Y": 6, "US10Y": 8, "US30Y": 10}.items():       # 財政部已公布當天收盤時，用官方數字，全站一致
        if len(y) > 1 and i in got and y[-1][0] >= got[i]["d"] and y[-1][c] and y[-2][c]:
            got[i].update(p=y[-1][c], prev=y[-2][c], d=y[-1][0], t="官方收盤")
    s.QUOTES.update(got)
    put("q.json", {"at": int(time.time()), "q": {**prev, **got}})


def histories():
    def one(i):
        for n in range(3):
            try:
                if i == "TWOII":
                    bars = s.tpex_index()
                    put("h/%s.json" % i, {"b": [[b["d"], b["o"], b["h"], b["l"], b["c"], b["v"], b["a"]] for b in bars], "v": []})
                    return i, len(bars)
                r = s.yahoo(s.ysym(i), "10y", "1d", "&events=div")
                bars = s.parse_chart(r, 1 if MKT[i] in ("US", "IDX") else 1000)
                if len(bars) < 30:
                    raise RuntimeError("只有 %d 筆" % len(bars))
                tz = s.timezone(s.timedelta(seconds=r["meta"].get("gmtoffset", 28800)))
                divs = sorted([[s.datetime.fromtimestamp(int(x["date"]), tz).strftime("%Y-%m-%d"), round(x["amount"], 4)]
                               for x in (r.get("events", {}).get("dividends") or {}).values()])
                put("h/%s.json" % i, {"b": [[b["d"], b["o"], b["h"], b["l"], b["c"], b["v"], b["a"]] for b in bars], "v": divs})
                return i, len(bars)
            except Exception as e:
                err = e
                time.sleep(2 * (n + 1))
        return i, err
    with ThreadPoolExecutor(4) as ex:
        r = list(ex.map(one, IDS))
    bad = [(i, str(e)) for i, e in r if not isinstance(e, int)]
    note("歷史價格", len(bad) < len(IDS) * .1, "%d/%d 檔 %s" % (len(IDS) - len(bad), len(IDS), bad[:4]))


def intraday():
    n = 0
    for i in IDS:
        try:
            r = s.intraday(i)
            if r:
                put("i/%s.json" % i, [[x["t"], x["p"], x["v"]] for x in r])
                n += 1
        except Exception:
            pass
    note("當日走勢", n > len(IDS) * .7, "%d/%d 檔" % (n, len(IDS)))


def market():
    try:
        m = s.fetch_market()
        lost = {"TW", "TWO"} - {r["mkt"] for r in m}       # 證交所或櫃買其中一邊沒回應時，沿用上一份
        for r in old("m.json", []) or []:
            if r[2] in lost:
                m.append(dict(zip(("id", "name", "mkt", "p", "ch", "v", "pe", "pb", "yld"), r)))
        put("m.json", [[r["id"], r["name"], r["mkt"], r["p"], r["ch"], round(r["v"]), r["pe"], r["pb"], r["yld"]] for r in m])
        by = {r["id"]: r for r in m}
        note("全市場清單", len(m) > 1000, "%d 檔（上市 %d、上櫃 %d）%s" % (len(m), sum(r["mkt"] == "TW" for r in m), sum(r["mkt"] == "TWO" for r in m), "，部分沿用前一份" if lost else ""))
        wrong = [(x["id"], x["name"], x["mkt"], by.get(x["id"], {}).get("name"), by.get(x["id"], {}).get("mkt")) for x in POOL
                 if x["mkt"] in ("TW", "TWO") and (x["id"] not in by or by[x["id"]]["mkt"] != x["mkt"] or by[x["id"]]["name"][:2] != x["name"][:2])]
        print("名稱核對差異", wrong)
        return by
    except Exception as e:
        note("全市場清單", False, e)
        return {}


def funds(by):
    """FinMind 免費版每小時 300 次；每檔 5 次，一次最多更新 50 檔，先更新最舊的"""
    tw = [i for i in IDS if i[0].isdigit()]
    age = {i: (old("f/%s.json" % i) or {}).get("at", 0) for i in tw}
    todo = sorted(tw, key=lambda i: age[i])[:50]
    n, err = 0, ""
    s.history = lambda i: {"divs": []}
    s.market = lambda: list(by.values())
    for i in todo:
        f = s.fund(i)
        f.pop("divs", None)
        if f.get("inst") or f.get("rev") or f.get("per"):
            f["at"] = int(time.time())
            put("f/%s.json" % i, f)
            n += 1
        else:
            err = "FinMind 沒有回應"
        time.sleep(.3)
    note("財報與法人", n >= len(todo) * .7, "更新 %d/%d 檔 %s" % (n, len(todo), err))


COLS = ["BC_3MONTH", "BC_6MONTH", "BC_1YEAR", "BC_2YEAR", "BC_3YEAR", "BC_5YEAR", "BC_7YEAR", "BC_10YEAR", "BC_20YEAR", "BC_30YEAR"]


def treasury(kind, cols, year):
    """美國財政部官方每日殖利率（整年）"""
    x = s.get("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=%s&field_tdr_date_value=%d" % (kind, year), 60)
    d = "{http://schemas.microsoft.com/ado/2007/08/dataservices}"
    out = {}
    for p in s.ET.fromstring(x).iter("{http://schemas.microsoft.com/ado/2007/08/dataservices/metadata}properties"):
        day = (p.findtext(d + "NEW_DATE") or "")[:10]
        if day:
            out[day] = [s.num(p.findtext(d + c)) for c in cols]
    return out


def bonds():
    o = old("b.json", {}) or {}
    yr = s.now().year
    for key, kind, cols in (("y", "daily_treasury_yield_curve", COLS), ("r", "daily_treasury_real_yield_curve", ["TC_10YEAR"])):
        have = {r[0]: r[1:] for r in o.get(key, [])}
        got = set(d[:4] for d in have)
        bad = ""
        for y in range(yr - 9, yr + 1):
            if str(y) in got and y < yr - (s.now().month == 1):
                continue
            try:
                have.update(treasury(kind, cols, y))
            except Exception as e:
                bad += " %d:%s" % (y, e)
            time.sleep(1)
        o[key] = [[d] + have[d] for d in sorted(have) if any(v is not None for v in have[d])]
        note("財政部殖利率" if key == "y" else "財政部實質利率", len(o[key]) > 1000, "%d 天，最新 %s%s" % (len(o[key]), o[key][-1][0] if o[key] else "無", bad))
    try:
        g = lambda r, *k: next((r[x] for x in k if r.get(x)), "")
        f = lambda r: {"type": g(r, "type", "securityType"), "term": g(r, "securityTerm"), "d": g(r, "competitiveAuctionCloseDate", "auctionDate")[:10], "amt": s.num(r.get("offeringAmount")),
                       "re": r.get("reopening") == "Yes", "frn": r.get("floatingRate") == "Yes", "btc": s.num(r.get("bidToCoverRatio")), "hy": s.num(r.get("highYield")),
                       "ind": s.num(g(r, "indirectBiddersCompetitiveParAwarded", "indirectBidderAccepted")), "acc": s.num(g(r, "subtotalCompetitiveParAwardedInsideOfOfferingAmount", "competitiveAccepted"))}
        base = "https://www.treasurydirect.gov/TA_WS/securities/"
        up = [f(r) for r in json.loads(pro.retry(lambda: s.get(base + "upcoming?format=json", 30)))]
        done = [f(r) for r in json.loads(pro.retry(lambda: s.get(base + "auctioned?format=json&days=45", 30)))]
        o["up"] = sorted(up, key=lambda r: r["d"])
        o["done"] = sorted([r for r in done if r["type"] in ("Note", "Bond", "TIPS") and not r["frn"] and r["btc"] and r["d"]], key=lambda r: r["d"], reverse=True)[:14]
        note("美債標售", True, "即將 %d 場，近期結果 %d 場" % (len(o["up"]), len(o["done"])))
    except Exception as e:
        note("美債標售", False, e)
    put("b.json", o)


def news():
    n, qs = 0, [("market", "台股 大盤"), ("bond", "美債 殖利率")] + [(x["id"], x["name"] + (" 股票" if x["mkt"] != "US" else " 美股")) for x in POOL if x["mkt"] != "IDX"]
    for i, q in qs:
        try:
            r = s.news(q)[:10]
            if r:
                put("n/%s.json" % i, r)
                n += 1
        except Exception:
            pass
        time.sleep(1.3)
    note("新聞", n > len(qs) * .5, "%d/%d 檔" % (n, len(qs)))


def recent(name, hours):
    """這份資料是不是最近才更新過；避免短時間內重複打擾資料來源"""
    return "--force" not in sys.argv and time.time() - (status.get("ran") or {}).get(name, 0) < hours * 3600


def ran(name):
    status.setdefault("ran", {})[name] = int(time.time())


pro.ctx.update(put=put, old=old, note=note)
quotes()
s.STATE = lambda: {"push": {"finmind": os.environ.get("FINMIND_TOKEN", "")}}
if MODE == "full" and recent("full", 1.2):
    print("一小時內才完整更新過，這次只更新報價")
    intraday()
elif MODE == "full":
    by = market()
    histories()
    quotes()
    bonds()
    intraday()
    pro.run([] if recent("us", 20) else [x["id"] for x in POOL if x["mkt"] == "US" and "ETF" not in x["sector"]])
    if (status.get("美股財報") or {}).get("ok"):
        ran("us") if not recent("us", 20) else None
    funds(by)
    if not recent("news", 4):
        news()
        if (status.get("新聞") or {}).get("ok"):
            ran("news")
    if (status.get("歷史價格") or {}).get("ok"):
        ran("full")
elif MODE == "bond":            # 只更新美債新聞與殖利率
    bonds()
    pro.bondnews()
elif MODE == "quotes" and "--day" in sys.argv:
    intraday()
status["updated"] = s.now().strftime("%Y-%m-%d %H:%M")
put("status.json", status)
subprocess.check_call(["node", os.path.join(HERE, "summary.js"), OUT])
