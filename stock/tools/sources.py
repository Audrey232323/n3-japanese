#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""看盤台 即時伺服器（只用 Python 內建功能，不必安裝任何套件）
執行：python server.py      需要 Python 3.8 以上
"""
import json, os, re, secrets, socket, ssl, sys, threading, time, webbrowser
import urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(HERE, "web")
DATA = os.environ.get("KPT_DATA") or os.path.join(HERE, "data")
PORT = int(os.environ.get("PORT", "8866"))
TPE = timezone(timedelta(hours=8))
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36"
INDEX = {"TWII": ("tse_t00.tw", "^TWII", "加權指數"), "TWOII": ("otc_o00.tw", "^TWOII", "櫃買指數"),
         "GSPC": (None, "^GSPC", "S&P 500"), "IXIC": (None, "^IXIC", "那斯達克"), "SOX": (None, "^SOX", "費城半導體"),
         "USDTWD": (None, "TWD=X", "美元台幣")}
INDEX.update({k: (None, y, k) for k, y in {
    "US3M": "^IRX", "US5Y": "^FVX", "US10Y": "^TNX", "US30Y": "^TYX", "MOVE": "^MOVE", "VIX": "^VIX", "DXY": "DX-Y.NYB",
    "ESF": "ES=F", "NQF": "NQ=F", "XAU": "GC=F", "OIL": "CL=F"}.items()})
ID_RE = re.compile(r"^[A-Z0-9][A-Z0-9.\-]{0,11}$")

os.makedirs(DATA, exist_ok=True)
CTX = ssl.create_default_context()
# Python 3.13 起的嚴格格式檢查會拒絕證交所的憑證；這裡只關掉該格式檢查，憑證與網域驗證仍然開啟
if hasattr(ssl, "VERIFY_X509_STRICT"):
    CTX.verify_flags &= ~ssl.VERIFY_X509_STRICT
LOCK = threading.RLock()


def load(name, default):
    try:
        with open(os.path.join(DATA, name), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def store(name, obj):
    path = os.path.join(DATA, name)
    with LOCK:
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False)
        os.replace(tmp, path)


CONF = load("config.json", {})
if not CONF.get("key"):
    CONF["key"] = secrets.token_urlsafe(9)
    store("config.json", CONF)
KEY = CONF["key"]
RUN = load("runtime.json", {"log": [], "fired": {}, "digest": {}})


def now():
    return datetime.now(TPE)


def num(x):
    try:
        v = float(str(x).replace(",", ""))
        return v if v == v else None
    except (TypeError, ValueError):
        return None


def get(url, timeout=12, headers=None, data=None):
    h = {"User-Agent": UA, "Accept": "*/*"}
    h.update(headers or {})
    with urllib.request.urlopen(urllib.request.Request(url, headers=h, data=data), timeout=timeout, context=CTX) as r:
        return r.read()


# ---------- 快取：同一份資料不重複抓；來源出錯時退回上一份 ----------
MEM, KLOCK = {}, {}


def cached(key, ttl, fn, disk=False):
    with LOCK:
        kl = KLOCK.setdefault(key, threading.Lock())
    with kl:
        hit = MEM.get(key)
        fname = "c_" + re.sub(r"\W", "_", key) + ".json"
        if hit is None and disk:
            d = load(fname, None)
            if d:
                hit = MEM[key] = (d["t"], d["v"])
        if hit and time.time() - hit[0] < ttl:
            return hit[1]
        try:
            v = fn()
        except Exception as e:
            print("  [資料來源] %s 失敗：%s" % (key, e))
            if hit:
                MEM[key] = (time.time() - ttl + min(60, ttl), hit[1])   # 一分鐘後再試
                return hit[1]
            raise
        MEM[key] = (time.time(), v)
        if disk:
            store(fname, {"t": time.time(), "v": v})
        return v


# ---------- 股票清單與全市場日資料 ----------
def fetch_market():
    out = {}

    def twse():
        val = {}
        try:
            for r in json.loads(get("https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL", 25)):
                val[r.get("Code")] = (num(r.get("PEratio")), num(r.get("PBratio")), num(r.get("DividendYield")))
        except Exception as e:
            print("  [證交所本益比]", e)
        for r in json.loads(get("https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL", 25)):
            c, p, ch = r.get("Code"), num(r.get("ClosingPrice")), num(r.get("Change"))
            if c and p:
                pe, pb, y = val.get(c, (None, None, None))
                out[c] = {"id": c, "name": r.get("Name", "").strip(), "mkt": "TW", "p": p, "ch": ch or 0,
                          "v": (num(r.get("TradeVolume")) or 0) / 1000, "pe": pe, "pb": pb, "yld": y}

    def tpex():
        val = {}
        try:
            for r in json.loads(get("https://www.tpex.org.tw/openapi/v1/tpex_mainboard_peratio_analysis", 25)):
                val[r.get("SecuritiesCompanyCode")] = (num(r.get("PriceEarningRatio")), num(r.get("PriceBookRatio")), num(r.get("YieldRatio")))
        except Exception as e:
            print("  [櫃買本益比]", e)
        for r in json.loads(get("https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes", 25)):
            c, p = r.get("SecuritiesCompanyCode"), num(r.get("Close"))
            if c and p and (len(c) == 4 or c.startswith("00")):
                pe, pb, y = val.get(c, (None, None, None))
                out[c] = {"id": c, "name": r.get("CompanyName", "").strip(), "mkt": "TWO", "p": p, "ch": num(r.get("Change")) or 0,
                          "v": (num(r.get("TradingShares")) or 0) / 1000, "pe": pe, "pb": pb, "yld": y}

    err = None
    for f in (twse, tpex):
        for n in range(3):
            try:
                f()
                break
            except Exception as e:
                err = e
                print("  [市場清單]", f.__name__, e)
                time.sleep(3 * (n + 1) if n < 2 else 0)
    if not out:
        raise err or RuntimeError("沒有資料")
    return list(out.values())


def market():
    return cached("market", 3 * 3600, fetch_market, True)


def mkt_of(sid):
    if sid in INDEX:
        return "IDX"
    if not sid[0].isdigit():
        return "US"
    try:
        for r in market():
            if r["id"] == sid:
                return r["mkt"]
    except Exception:
        pass
    return "TW"


# ---------- 歷史價格（Yahoo Finance） ----------
def yahoo(sym, rng, iv, events=""):
    last = None
    for host in ("query1", "query2"):
        try:
            u = "https://%s.finance.yahoo.com/v8/finance/chart/%s?range=%s&interval=%s%s" % (host, urllib.parse.quote(sym), rng, iv, events)
            r = json.loads(get(u))["chart"]["result"]
            if r:
                return r[0]
        except Exception as e:
            last = e
    raise last or RuntimeError("查無資料")


def ysym(sid):
    if sid in INDEX:
        return INDEX[sid][1]
    m = mkt_of(sid)
    return sid if m == "US" else sid + (".TWO" if m == "TWO" else ".TW")


def parse_chart(r, unit):
    q = r["indicators"]["quote"][0]
    adj = (r["indicators"].get("adjclose") or [{}])[0].get("adjclose") or []
    tz = timezone(timedelta(seconds=r["meta"].get("gmtoffset", 28800)))
    rows = {}
    for i, t in enumerate(r.get("timestamp") or []):
        o, h, l, c = q["open"][i], q["high"][i], q["low"][i], q["close"][i]
        if None in (o, h, l, c) or c <= 0:
            continue
        d = datetime.fromtimestamp(t, tz).strftime("%Y-%m-%d")
        a = adj[i] if i < len(adj) and adj[i] else c
        rows[d] = {"d": d, "o": round(o, 4), "h": round(max(o, h, c), 4), "l": round(min(o, l, c), 4), "c": round(c, 4),
                   "v": round((q["volume"][i] or 0) / unit), "a": round(a, 4)}
    return [rows[k] for k in sorted(rows)]


def tpex_index():
    """櫃買指數：Yahoo 已停供，改用 FinMind"""
    return [{"d": r["date"], "o": r["open"], "h": r["max"], "l": r["min"], "c": r["close"], "v": round(r["Trading_money"] / 1e8), "a": r["close"]}
            for r in finmind("TaiwanStockPrice", "TPEx", 3650) if r["close"] > 0 and r["open"] > 0]


def history(sid):
    def f():
        if sid == "TWOII":
            return {"bars": tpex_index(), "divs": []}
        r = yahoo(ysym(sid), "10y", "1d", "&events=div")
        bars = parse_chart(r, 1 if mkt_of(sid) in ("US", "IDX") else 1000)
        if not bars:
            raise RuntimeError("沒有歷史資料")
        tz = timezone(timedelta(seconds=r["meta"].get("gmtoffset", 28800)))
        divs = sorted(({"d": datetime.fromtimestamp(int(x["date"]), tz).strftime("%Y-%m-%d"), "v": round(x["amount"], 4)}
                       for x in (r.get("events", {}).get("dividends") or {}).values()), key=lambda x: x["d"])
        return {"bars": bars, "divs": divs}
    return cached("hist_" + sid, 4 * 3600, f, True)


def intraday(sid):
    def f():
        r = yahoo(ysym(sid), "1d", "5m")
        q, unit = r["indicators"]["quote"][0], 1 if mkt_of(sid) in ("US", "IDX") else 1000
        tz = timezone(timedelta(seconds=r["meta"].get("gmtoffset", 28800)))
        return [{"t": datetime.fromtimestamp(t, tz).strftime("%H:%M"), "p": q["close"][i], "v": round((q["volume"][i] or 0) / unit)}
                for i, t in enumerate(r.get("timestamp") or []) if q["close"][i]]
    return cached("day_" + sid, 60, f)


# ---------- 即時報價 ----------
def yquote(sid):
    res = yahoo(ysym(sid), "1d", "5m")
    m, qs = res["meta"], (res["indicators"]["quote"] or [{}])[0]
    first = next((x for x in qs.get("open") or [] if x), None)
    tz = timezone(timedelta(seconds=m.get("gmtoffset", 28800)))
    t = datetime.fromtimestamp(m["regularMarketTime"], tz)
    unit = 1 if mkt_of(sid) in ("US", "IDX") else 1000
    p = m["regularMarketPrice"]
    return {"p": p, "prev": m.get("previousClose") or m.get("chartPreviousClose") or p, "o": m.get("regularMarketOpen") or first,
            "h": m.get("regularMarketDayHigh") or p, "l": m.get("regularMarketDayLow") or p, "v": round((m.get("regularMarketVolume") or 0) / unit),
            "d": t.strftime("%Y-%m-%d"), "t": t.strftime("%H:%M:%S"), "src": "Yahoo", "ts": m["regularMarketTime"]}


def twse_batch(ids):
    ch, back = [], {}
    for s in ids:
        if s in INDEX:
            c = INDEX[s][0]
        else:
            c = ("otc_" if mkt_of(s) == "TWO" else "tse_") + s + ".tw"
        ch.append(c)
        back[c.split("_")[1].split(".")[0]] = s
    u = "https://mis.twse.com.tw/stock/api/getStockInfo.jsp?json=1&delay=0&ex_ch=" + urllib.parse.quote("|".join(ch)) + "&_=%d" % (time.time() * 1000)
    j = json.loads(get(u, 8, {"Referer": "https://mis.twse.com.tw/stock/index.jsp"}))
    out = {}
    for m in j.get("msgArray", []):
        s = back.get(m.get("c"))
        if not s:
            continue
        lst = lambda k: [num(x) for x in (m.get(k) or "").split("_") if num(x) is not None]
        bid, ask, prev = lst("b"), lst("a"), num(m.get("y"))
        p, est = num(m.get("z")), False
        if p is None:                      # 這一瞬間沒有成交：沿用上一筆，否則取買賣中價
            old = QUOTES.get(s)
            dd = m.get("d", "")
            if old and not old.get("est") and old["d"].replace("-", "") == dd:
                p = old["p"]
            elif bid and ask and bid[0] and ask[0]:
                p, est = round((bid[0] + ask[0]) / 2, 2), True
            else:
                p, est = (bid or ask or [None])[0] or prev, True
        if not p:
            continue
        d = m.get("d", "")
        out[s] = {"p": p, "prev": prev or p, "o": num(m.get("o")), "h": num(m.get("h")) or p, "l": num(m.get("l")) or p,
                  "v": num(m.get("v")) or 0, "d": "%s-%s-%s" % (d[:4], d[4:6], d[6:8]), "t": m.get("t", ""), "est": est,
                  "bid": bid[:5], "ask": ask[:5], "bv": lst("g")[:5], "av": lst("f")[:5], "src": "證交所", "ts": time.time()}
    return out


QUOTES, QAT = {}, {}


def quotes(ids):
    tw = [s for s in ids if (s in INDEX and INDEX[s][0]) or (s not in INDEX and s[0].isdigit())]
    rest = [s for s in ids if s not in tw]
    with QLOCK:
        t = time.time()
        need = [s for s in tw if t - QAT.get(s, 0) > 5]
        for i in range(0, len(need), 40):
            part = need[i:i + 40]
            got = {}
            try:
                got = twse_batch(part)
            except Exception as e:
                print("  [證交所即時]", e)
            for s in part:
                if s in got:
                    QUOTES[s] = got[s]
                    QAT[s] = time.time()
                else:
                    rest.append(s)
        for s in dict.fromkeys(rest):
            if t - QAT.get(s, 0) <= 30:
                continue
            QAT[s] = time.time()
            try:
                QUOTES[s] = yquote(s)
            except Exception as e:
                print("  [Yahoo 即時] %s：%s" % (s, e))
    return {s: QUOTES[s] for s in ids if s in QUOTES}


QLOCK = threading.Lock()


# ---------- 基本面與籌碼（FinMind） ----------
def finmind(ds, sid, days):
    q = {"dataset": ds, "data_id": sid, "start_date": (now() - timedelta(days=days)).strftime("%Y-%m-%d")}
    tok = STATE().get("push", {}).get("finmind")
    j = json.loads(get("https://api.finmindtrade.com/api/v4/data?" + urllib.parse.urlencode(q), 20, {"Authorization": "Bearer " + tok} if tok else None))
    return j.get("data", [])


def fund(sid):
    if not sid[0].isdigit():
        try:
            return {"divs": history(sid)["divs"]}
        except Exception:
            return {}

    def f():
        out, ok = {"per": [], "rev": [], "eps": [], "inst": [], "margin": []}, 0

        def part(fn):
            nonlocal ok
            try:
                fn()
                ok += 1
            except Exception as e:
                print("  [FinMind] %s：%s" % (sid, e))

        def per():
            rows = finmind("TaiwanStockPER", sid, 5 * 365)
            out["per"] = [{"d": r["date"], "pe": r["PER"], "pb": r["PBR"]} for r in rows[::5] + rows[-1:]]
            if rows:
                out.update(pe=rows[-1]["PER"] or None, pb=rows[-1]["PBR"] or None, yld=rows[-1]["dividend_yield"])

        def rev():
            m = {"%d-%02d" % (r["revenue_year"], r["revenue_month"]): r["revenue"] / 1e8 for r in finmind("TaiwanStockMonthRevenue", sid, 1200)}
            for k in sorted(m)[-30:]:
                y = "%d%s" % (int(k[:4]) - 1, k[4:])
                out["rev"].append({"m": k, "v": round(m[k], 2), "yoy": m[k] / m[y] - 1 if m.get(y) else None})

        def eps():
            rows = [r for r in finmind("TaiwanStockFinancialStatements", sid, 1200) if r["type"] == "EPS"]
            out["eps"] = [{"q": "%sQ%d" % (r["date"][:4], (int(r["date"][5:7]) + 2) // 3), "v": r["value"]} for r in rows][-12:]

        def inst():
            days = {}
            for r in finmind("TaiwanStockInstitutionalInvestorsBuySell", sid, 95):
                k = "f" if r["name"].startswith("Foreign") else "t" if r["name"] == "Investment_Trust" else "s"
                days.setdefault(r["date"], {"d": r["date"], "f": 0, "t": 0, "s": 0})[k] += (r["buy"] - r["sell"]) / 1000
            out["inst"] = [{k: round(v) if k != "d" else v for k, v in days[d].items()} for d in sorted(days)][-60:]

        def margin():
            out["margin"] = [{"d": r["date"], "m": r["MarginPurchaseTodayBalance"], "s": r["ShortSaleTodayBalance"]}
                             for r in finmind("TaiwanStockMarginPurchaseShortSale", sid, 95)][-60:]

        for fn in (per, rev, eps, inst, margin):
            part(fn)
        if not ok:
            raise RuntimeError("FinMind 無回應或超過每小時免費次數")
        return out

    try:
        d = dict(cached("fund_" + sid, 6 * 3600, f, True))
    except Exception:
        d = {}
    if d.get("pe") is None:
        try:
            r = next((r for r in market() if r["id"] == sid), None)
            if r:
                d.update(pe=r["pe"], pb=r["pb"], yld=r["yld"])
        except Exception:
            pass
    try:
        d["divs"] = history(sid)["divs"]
    except Exception:
        d["divs"] = []
    return d


def news(q):
    def f():
        u = "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q, "hl": "zh-TW", "gl": "TW", "ceid": "TW:zh-Hant"})
        out = []
        for it in ET.fromstring(get(u)).iter("item"):
            link = it.findtext("link") or ""
            if link.startswith("https://"):
                out.append({"t": it.findtext("title"), "u": link, "d": it.findtext("pubDate"), "s": it.findtext("source")})
            if len(out) >= 15:
                break
        return out
    return cached("news_" + q, 900, f)


# ---------- 推播 ----------
def STATE():
    return load("state.json", {})


def post_json(url, body):
    get(url, 12, {"Content-Type": "application/json"}, json.dumps(body, ensure_ascii=False).encode("utf-8"))


def push(title, msg, cfg=None):
    c = cfg or STATE().get("push", {})
    res = {}

    def go(name, fn):
        try:
            fn()
            res[name] = "已送出"
        except urllib.error.HTTPError as e:
            res[name] = "失敗（HTTP %d）" % e.code
        except Exception as e:
            res[name] = "失敗（%s）" % type(e).__name__      # 不印網址，避免洩漏金鑰
    if re.fullmatch(r"[A-Za-z0-9_\-]{6,64}", c.get("ntfy") or ""):
        go("ntfy", lambda: post_json("https://ntfy.sh", {"topic": c["ntfy"], "title": title, "message": msg, "tags": ["chart_with_upwards_trend"]}))
    if re.match(r"https://(\w+\.)?discord(app)?\.com/api/webhooks/", c.get("discord") or ""):
        go("Discord", lambda: post_json(c["discord"], {"content": "**%s**\n%s" % (title, msg)}))
    if re.fullmatch(r"\d+:[\w\-]+", c.get("tgToken") or "") and c.get("tgChat"):
        go("Telegram", lambda: post_json("https://api.telegram.org/bot%s/sendMessage" % c["tgToken"], {"chat_id": c["tgChat"], "text": title + "\n" + msg}))
    return res


def sma(a, n):
    return sum(a[-n:]) / n if len(a) >= n else None


def rsi(c, n=14):
    if len(c) <= n:
        return None
    g = l = 0.0
    for i in range(1, len(c)):
        d = c[i] - c[i - 1]
        u, w = max(d, 0), max(-d, 0)
        if i <= n:
            g += u / n
            l += w / n
        else:
            g, l = (g * (n - 1) + u) / n, (l * (n - 1) + w) / n
    return 50.0 if g + l == 0 else 100 * g / (g + l)


def check(a, q, bars):
    """回傳觸發文字；沒觸發回傳 None。a = {k: 類型, v: 門檻}"""
    k, v, p = a["k"], num(a.get("v")) or 0, q["p"]
    pct = (p / q["prev"] - 1) * 100 if q["prev"] else 0
    if k == "ge" and p >= v:
        return "現價 %g，已到 %g 以上" % (p, v)
    if k == "le" and p <= v:
        return "現價 %g，已到 %g 以下" % (p, v)
    if k == "up" and pct >= v:
        return "漲幅 %.2f%%，超過 %g%%（現價 %g）" % (pct, v, p)
    if k == "dn" and pct <= -v:
        return "跌幅 %.2f%%，超過 %g%%（現價 %g）" % (-pct, v, p)
    if k in ("ge", "le", "up", "dn"):
        return None
    old = [b for b in bars() if b["d"] < q["d"]]
    if len(old) < 30:
        return None
    c = [b["c"] for b in old]
    if k in ("mau", "mad"):
        n = int(v) or 20
        m0, m1 = sma(c, n), sma(c + [p], n)
        if m0 is None:
            return None
        if k == "mau" and c[-1] <= m0 and p > m1:
            return "站上 %d 日均線 %.2f（現價 %g）" % (n, m1, p)
        if k == "mad" and c[-1] >= m0 and p < m1:
            return "跌破 %d 日均線 %.2f（現價 %g）" % (n, m1, p)
    if k in ("rsu", "rsd"):
        r = rsi(c + [p])
        if (k == "rsu" and r >= v) or (k == "rsd" and r <= v):
            return "RSI 來到 %.0f（現價 %g）" % (r, p)
    if k == "vol":
        m = sma([b["v"] for b in old], 20)
        if m and q["v"] >= m * v:
            return "成交量已是月均量的 %.1f 倍（現價 %g）" % (q["v"] / m, p)
    if k == "hi":
        h = max(b["h"] for b in old[-250:])
        if p > h:
            return "創近一年新高（現價 %g，前高 %g）" % (p, h)
    if k == "lo":
        h = min(b["l"] for b in old[-250:])
        if p < h:
            return "創近一年新低（現價 %g，前低 %g）" % (p, h)
    return None


def name_of(sid):
    if sid in INDEX:
        return INDEX[sid][2]
    try:
        for r in market():
            if r["id"] == sid:
                return r["name"]
    except Exception:
        pass
    return ""


def tw_open(t):
    return t.weekday() < 5 and 9 * 60 <= t.hour * 60 + t.minute <= 13 * 60 + 35


def us_window(t):
    m = t.hour * 60 + t.minute
    return (m >= 21 * 60 + 25 and t.weekday() < 5) or (m <= 5 * 60 + 5 and 1 <= t.weekday() <= 5)


def alert_round():
    t = now()
    live = [a for a in STATE().get("alerts", []) if a.get("on") and ID_RE.match(str(a.get("id", "")))]
    act = [a for a in live if (us_window(t) if mkt_of(a["id"]) == "US" or a["id"] in ("GSPC", "IXIC", "SOX") else tw_open(t))]
    if not act:
        return
    qs = quotes(list(dict.fromkeys(a["id"] for a in act)))
    today = t.strftime("%Y-%m-%d")
    for a in act:
        q = qs.get(a["id"])
        # 休市日或過期的報價、以及用買賣中價估的價格，一律不觸發
        if not q or q.get("est") or time.time() - q["ts"] > 900 or (q["src"] == "證交所" and q["d"] != today):
            continue
        fired = RUN["fired"].get(a["uid"])
        if fired and (not a.get("daily") or fired == q["d"]):
            continue
        try:
            msg = check(a, q, lambda: history(a["id"])["bars"])
        except Exception as e:
            print("  [警示]", a["id"], e)
            continue
        if msg:
            title = "%s %s" % (a["id"], name_of(a["id"]))
            res = push(title, msg + ("\n備註：" + a["note"] if a.get("note") else ""))
            with LOCK:
                RUN["fired"][a["uid"]] = q["d"]
                RUN["log"] = ([{"at": t.strftime("%Y-%m-%d %H:%M"), "id": a["id"], "title": title, "msg": msg, "push": res, "uid": a["uid"]}] + RUN["log"])[:200]
                store("runtime.json", RUN)
            print("  [警示] %s %s %s" % (title, msg, res))


def digest_round():
    """盤後 13:45 把自選股摘要推到手機"""
    t, st = now(), STATE()
    if not st.get("push", {}).get("digest") or t.weekday() > 4 or not (13 * 60 + 45 <= t.hour * 60 + t.minute <= 15 * 60):
        return
    today = t.strftime("%Y-%m-%d")
    if RUN["digest"].get("tw") == today:
        return
    ids = [s for s in st.get("watch", []) if ID_RE.match(str(s)) and s[0].isdigit()][:20]
    qs = quotes(["TWII"] + ids)
    if qs.get("TWII", {}).get("d") != today:
        return
    line = lambda s: "%s %s  %g  %+.2f%%" % (s if s != "TWII" else "", name_of(s), qs[s]["p"], (qs[s]["p"] / qs[s]["prev"] - 1) * 100)
    msg = "\n".join(line(s).strip() for s in ["TWII"] + ids if s in qs)
    RUN["digest"]["tw"] = today
    store("runtime.json", RUN)
    push("今日盤後摘要 " + today[5:], msg)


def loop():
    while True:
        for f in (alert_round, digest_round):
            try:
                f()
            except Exception as e:
                print("  [背景工作]", f.__name__, e)
        time.sleep(15)


# ---------- 網頁伺服器 ----------
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8"}


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def out(self, code, body, mime="application/json; charset=utf-8"):
        b = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        self.wfile.write(b)

    def authed(self):
        return secrets.compare_digest(self.headers.get("X-Key", "").encode(), KEY.encode())

    def do_GET(self):
        try:
            self.route()
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            self.out(502, {"error": str(e)})

    def route(self):
        u = urllib.parse.urlparse(self.path)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        if not u.path.startswith("/api/"):
            name = {"/": "index.html"}.get(u.path, u.path.lstrip("/"))
            if name not in ("index.html", "core.js", "charts.js", "app.js", "style.css"):
                return self.out(404, {"error": "找不到"})
            with open(os.path.join(WEB, name), "rb") as f:
                b = f.read()
            if name == "index.html":
                b = b.replace(b"/*LIVE*/", b"window.LIVE=true;")
            return self.out(200, b, MIME[os.path.splitext(name)[1]])
        if not self.authed():
            return self.out(401, {"error": "請用伺服器視窗顯示的完整網址開啟"})
        ids = [s for s in q.get("ids", q.get("id", "")).upper().split(",") if ID_RE.match(s)][:80]
        p = u.path[5:]
        if p == "quotes":
            return self.out(200, quotes(ids))
        if p == "market":
            return self.out(200, market())
        if p == "state":
            return self.out(200, STATE())
        if p == "log":
            return self.out(200, {"log": RUN["log"][:100], "fired": RUN["fired"]})
        if p == "news":
            return self.out(200, news(q.get("q", "台股")[:40]))
        if p in ("history", "intraday", "fund") and ids:
            return self.out(200, {"history": history, "intraday": intraday, "fund": fund}[p](ids[0]))
        self.out(404, {"error": "找不到"})

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 2_000_000:
            self.close_connection = True
            return self.out(413, {"error": "資料太大"})
        raw = self.rfile.read(n)
        if not self.authed():
            return self.out(401, {"error": "金鑰不符"})
        try:
            body = json.loads(raw)
            if not isinstance(body, dict):
                raise ValueError("格式錯誤")
            if self.path == "/api/state":
                store("state.json", body)
                return self.out(200, {"ok": True})
            if self.path == "/api/test-push":
                return self.out(200, push("看盤台測試", "收到這則訊息，代表推播設定成功。", body))
            self.out(404, {"error": "找不到"})
        except Exception as e:
            self.out(400, {"error": str(e)})


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    try:
        srv = ThreadingHTTPServer(("0.0.0.0", PORT), H)
    except OSError:
        print("連接埠 %d 已被使用：看盤台可能已經開著了。" % PORT)
        return
    srv.daemon_threads = True
    local = "http://localhost:%d/?k=%s" % (PORT, KEY)
    print("\n  看盤台已啟動\n\n  這台電腦：  %s\n  手機（同一個 Wi-Fi）：  http://%s:%d/?k=%s\n" % (local, lan_ip(), PORT, KEY))
    print("  網址裡的 k 是你的專屬鑰匙，不要分享給別人。\n  這個視窗開著，警示和推播才會運作。按 Ctrl+C 結束。\n")
    threading.Thread(target=loop, daemon=True).start()
    if "--no-browser" not in sys.argv:
        webbrowser.open(local)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\n已結束")


if __name__ == "__main__":
    main()
