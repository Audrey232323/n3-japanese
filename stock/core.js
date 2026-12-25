/* 計算核心：指標、評分、回測、情境推估、示範資料。沒有任何畫面程式，可單獨測試。 */
const Core = (() => {
  const POOL = [
    // 代號, 名稱, 市場, 產業, 示範價位, 日波動, 本益比中樞, 殖利率
    ['2330','台積電','TW','半導體',1500,.019,24,1.4],['2454','聯發科','TW','半導體',1420,.022,19,4.1],
    ['2303','聯電','TW','半導體',52,.016,13,5.6],['3711','日月光投控','TW','半導體',215,.021,20,2.8],
    ['2379','瑞昱','TW','半導體',560,.019,18,4.6],['3034','聯詠','TW','半導體',405,.017,13,6.9],
    ['2317','鴻海','TW','電子代工',225,.021,16,2.9],['2382','廣達','TW','電子代工',285,.023,17,4.3],
    ['3231','緯創','TW','電子代工',142,.026,15,3.2],['6669','緯穎','TW','電子代工',4100,.027,17,2.7],
    ['2308','台達電','TW','電子零組件',980,.023,38,1.1],['2345','智邦','TW','電子零組件',1100,.026,28,1.5],
    ['3008','大立光','TW','電子零組件',2350,.018,14,3.9],['2412','中華電','TW','電信',134,.006,27,3.7],
    ['3045','台灣大','TW','電信',108,.007,23,4.2],['2881','富邦金','TW','金融',94,.012,10,4.6],
    ['2882','國泰金','TW','金融',68,.013,10,4.9],['2891','中信金','TW','金融',46,.012,12,4.8],
    ['2886','兆豐金','TW','金融',40,.008,17,4.1],['2603','長榮','TW','航運',190,.024,5,11.5],
    ['2615','萬海','TW','航運',82,.026,7,6.2],['1301','台塑','TW','傳產',41,.017,32,1.8],
    ['2002','中鋼','TW','傳產',19.5,.011,36,1.5],['1216','統一','TW','傳產',76,.009,20,4.3],
    ['0050','元大台灣50','TW','ETF',66,.012,null,2.2],['0056','元大高股息','TW','ETF',37,.009,null,7.4],
    ['00878','國泰永續高股息','TW','ETF',22,.009,null,7.6],['5274','信驊','TWO','半導體',6800,.027,60,.8],
    ['AAPL','Apple','US','美股科技',270,.016,33,.4],['NVDA','NVIDIA','US','美股半導體',185,.028,42,.02],
    ['MSFT','Microsoft','US','美股科技',500,.015,33,.7],['TSLA','Tesla','US','美股消費',420,.034,190,0],
    ...(typeof window!=='undefined'&&!window.SITE&&!window.LIVE?[]:[['3661','世芯-KY','TW','半導體',100,.02,20,2],
    ['3443','創意','TW','半導體',100,.02,20,2],
    ['3035','智原','TW','半導體',100,.02,20,2],
    ['2408','南亞科','TW','半導體',100,.02,20,2],
    ['2344','華邦電','TW','半導體',100,.02,20,2],
    ['2337','旺宏','TW','半導體',100,.02,20,2],
    ['6770','力積電','TW','半導體',100,.02,20,2],
    ['8299','群聯','TWO','半導體',100,.02,20,2],
    ['3105','穩懋','TWO','半導體',100,.02,20,2],
    ['6488','環球晶','TWO','半導體',100,.02,20,2],
    ['5347','世界','TWO','半導體',100,.02,20,2],
    ['2357','華碩','TW','電子代工',100,.02,20,2],
    ['2376','技嘉','TW','電子代工',100,.02,20,2],
    ['2377','微星','TW','電子代工',100,.02,20,2],
    ['2353','宏碁','TW','電子代工',100,.02,20,2],
    ['2356','英業達','TW','電子代工',100,.02,20,2],
    ['2395','研華','TW','電子代工',100,.02,20,2],
    ['2301','光寶科','TW','電子零組件',100,.02,20,2],
    ['2327','國巨','TW','電子零組件',100,.02,20,2],
    ['3037','欣興','TW','電子零組件',100,.02,20,2],
    ['2383','台光電','TW','電子零組件',100,.02,20,2],
    ['2368','金像電','TW','電子零組件',100,.02,20,2],
    ['3017','奇鋐','TW','電子零組件',100,.02,20,2],
    ['3324','雙鴻','TWO','電子零組件',100,.02,20,2],
    ['3653','健策','TW','電子零組件',100,.02,20,2],
    ['8069','元太','TWO','電子零組件',100,.02,20,2],
    ['2885','元大金','TW','金融',100,.02,20,2],
    ['2884','玉山金','TW','金融',100,.02,20,2],
    ['2892','第一金','TW','金融',100,.02,20,2],
    ['5880','合庫金','TW','金融',100,.02,20,2],
    ['2880','華南金','TW','金融',100,.02,20,2],
    ['2609','陽明','TW','航運',100,.02,20,2],
    ['2618','長榮航','TW','航運',100,.02,20,2],
    ['2610','華航','TW','航運',100,.02,20,2],
    ['1303','南亞','TW','傳產',100,.02,20,2],
    ['1326','台化','TW','傳產',100,.02,20,2],
    ['2912','統一超','TW','傳產',100,.02,20,2],
    ['1519','華城','TW','傳產',100,.02,20,2],
    ['1513','中興電','TW','傳產',100,.02,20,2],
    ['2207','和泰車','TW','傳產',100,.02,20,2],
    ['006208','富邦台50','TW','ETF',100,.02,null,2],
    ['0052','富邦科技','TW','ETF',100,.02,null,2],
    ['00919','群益台灣精選高息','TW','ETF',100,.02,null,2],
    ['00929','復華台灣科技優息','TW','ETF',100,.02,null,2],
    ['00940','元大台灣價值高息','TW','ETF',100,.02,null,2],
    ['GOOGL','Alphabet','US','美股科技',100,.02,20,2],
    ['AMZN','Amazon','US','美股消費',100,.02,20,2],
    ['META','Meta','US','美股科技',100,.02,20,2],
    ['AVGO','Broadcom','US','美股半導體',100,.02,20,2],
    ['AMD','AMD','US','美股半導體',100,.02,20,2],
    ['TSM','台積電ADR','US','美股半導體',100,.02,20,2],
    ['NFLX','Netflix','US','美股消費',100,.02,20,2],
    ['SPY','標普500ETF','US','美股ETF',100,.02,20,2],
    ['QQQ','那斯達克100ETF','US','美股ETF',100,.02,20,2],
    ['MU','美光','US','美股半導體',100,.02,20,2],
    ['INTC','英特爾','US','美股半導體',100,.02,20,2],
    ['QCOM','高通','US','美股半導體',100,.02,20,2],
    ['ASML','艾司摩爾','US','美股半導體',100,.02,20,2],
    ['ARM','安謀','US','美股半導體',100,.02,20,2],
    ['ORCL','甲骨文','US','美股科技',100,.02,20,2],
    ['CRM','Salesforce','US','美股科技',100,.02,20,2],
    ['PLTR','Palantir','US','美股科技',100,.02,20,2],
    ['JPM','摩根大通','US','美股金融',100,.02,20,2],
    ['V','Visa','US','美股金融',100,.02,20,2],
    ['BRK-B','波克夏','US','美股金融',100,.02,20,2],
    ['LLY','禮來','US','美股醫療',100,.02,20,2],
    ['JNJ','嬌生','US','美股醫療',100,.02,20,2],
    ['UNH','聯合健康','US','美股醫療',100,.02,20,2],
    ['KO','可口可樂','US','美股消費',100,.02,20,2],
    ['COST','好市多','US','美股消費',100,.02,20,2],
    ['WMT','沃爾瑪','US','美股消費',100,.02,20,2],
    ['XOM','埃克森美孚','US','美股能源',100,.02,20,2],
    ['VOO','標普500 VOO','US','美股ETF',100,.02,20,2],
    ['VT','全球股市 VT','US','美股ETF',100,.02,20,2],
    ['VTI','美國整體股市 VTI','US','美股ETF',100,.02,20,2],
    ['SMH','半導體 SMH','US','美股ETF',100,.02,20,2],
    ['SCHD','美國高股息 SCHD','US','美股ETF',100,.02,20,2],
    ['GLD','黃金 GLD','US','美股ETF',100,.02,20,2],
    ['00679B','元大美債20年','TWO','債券ETF',30,.008,null,4],
    ['00687B','國泰20年美債','TWO','債券ETF',30,.008,null,4],
    ['00795B','中信美國公債20年','TWO','債券ETF',30,.008,null,4],
    ['00764B','群益25年美債','TWO','債券ETF',30,.008,null,4],
    ['00931B','統一美債20年','TWO','債券ETF',30,.008,null,4],
    ['00696B','富邦美債20年','TWO','債券ETF',30,.008,null,4],
    ['00697B','元大美債7-10','TWO','債券ETF',30,.008,null,4],
    ['00719B','元大美債1-3','TWO','債券ETF',30,.008,null,4],
    ['00937B','群益ESG投等債20+','TWO','債券ETF',30,.008,null,4],
    ['00772B','中信高評級公司債','TWO','債券ETF',30,.008,null,4],
    ['00720B','元大投資級公司債','TWO','債券ETF',30,.008,null,4],
    ['00933B','國泰10Y+金融債','TWO','債券ETF',30,.008,null,4],
    ['SHY','美債1-3年','US','債券ETF',90,.01,null,4],
    ['IEF','美債7-10年','US','債券ETF',90,.01,null,4],
    ['TLT','美債20年以上','US','債券ETF',90,.01,null,4],
    ['EDV','美國零息長債','US','債券ETF',90,.01,null,4],
    ['TMF','三倍做多長債','US','債券ETF',90,.01,null,4],
    ['TIP','抗通膨債','US','債券ETF',90,.01,null,4],
    ['LQD','投資級公司債','US','債券ETF',90,.01,null,4],
    ['HYG','非投資級債','US','債券ETF',90,.01,null,4],
    ['SGOV','0-3 個月國庫券','US','債券ETF',100,.01,null,4],
    ['AGG','美國綜合債','US','債券ETF',100,.01,null,4]]),
  ].map(([id,name,mkt,sector,base,vol,pe,yld]) => ({id,name,mkt,sector,base,vol,pe,yld}));
  const INDEX = [
    {id:'TWII',name:'加權指數',mkt:'IDX',sector:'指數',base:28000,vol:.011},
    {id:'TWOII',name:'櫃買指數',mkt:'IDX',sector:'指數',base:270,vol:.012},
    {id:'GSPC',name:'S&P 500',mkt:'IDX',sector:'指數',base:6900,vol:.009},
    {id:'IXIC',name:'那斯達克',mkt:'IDX',sector:'指數',base:23500,vol:.012},
    {id:'SOX',name:'費城半導體',mkt:'IDX',sector:'指數',base:7200,vol:.02},
    {id:'USDTWD',name:'美元台幣',mkt:'IDX',sector:'匯率',base:32,vol:.003},
  ];

  /* 利率、波動、期貨、商品：只看走勢，不評分 */
  const RATES = [['US3M','美債3個月','利率'],['US5Y','美債5年','利率'],['US10Y','美債10年','利率'],['US30Y','美債30年','利率'],['MOVE','MOVE 債市波動','波動'],['VIX','VIX 股市波動','波動'],['DXY','美元指數','匯率'],['ESF','S&P 500 期貨','期貨'],['NQF','那斯達克期貨','期貨'],['XAU','黃金','商品'],['OIL','西德州原油','商品']].map(([id,name,sector])=>({id,name,mkt:'IDX',sector,rate:true}));
  /* ---------- 小工具 ---------- */
  const last = a => a[a.length-1];
  const mean = a => a.length ? a.reduce((s,x)=>s+x,0)/a.length : 0;
  const std = a => { if(a.length<2) return 0; const m=mean(a); return Math.sqrt(a.reduce((s,x)=>s+(x-m)*(x-m),0)/(a.length-1)); };
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  const quant = (a,q) => { const s=[...a].sort((x,y)=>x-y), i=(s.length-1)*q, k=Math.floor(i); return s[k]+(s[Math.min(k+1,s.length-1)]-s[k])*(i-k); };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const rng = seed => { let h=2166136261; for(const c of String(seed)) h=Math.imul(h^c.charCodeAt(0),16777619);
    return () => { h=h+0x6D2B79F5|0; let t=Math.imul(h^h>>>15,1|h); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; };
  const gauss = r => Math.sqrt(-2*Math.log(r()+1e-12))*Math.cos(6.283185307*r());
  const tick = p => p<10?.01:p<50?.05:p<100?.1:p<500?.5:p<1000?1:5;
  const roundTick = (p,mkt) => { if(mkt!=='TW'&&mkt!=='TWO') return +p.toFixed(2); const t=tick(p); return +(Math.round(p/t)*t).toFixed(2); };

  /* ---------- 指標 ---------- */
  const sma = (a,n) => { const o=Array(a.length).fill(null); let s=0; for(let i=0;i<a.length;i++){ s+=a[i]; if(i>=n) s-=a[i-n]; if(i>=n-1) o[i]=s/n; } return o; };
  const ema = (a,n) => { const k=2/(n+1), o=[]; a.forEach((x,i)=>o.push(i?o[i-1]+k*(x-o[i-1]):x)); return o; };
  const rsi = (c,n=14) => { const o=Array(c.length).fill(null); let g=0,l=0;
    for(let i=1;i<c.length;i++){ const d=c[i]-c[i-1], u=Math.max(d,0), w=Math.max(-d,0);
      if(i<=n){ g+=u/n; l+=w/n; } else { g=(g*(n-1)+u)/n; l=(l*(n-1)+w)/n; }
      if(i>=n) o[i]= g+l===0?50:100*g/(g+l); } return o; };
  const kd = (b,n=9) => { const K=Array(b.length).fill(null),D=Array(b.length).fill(null); let k=50,d=50;
    for(let i=n-1;i<b.length;i++){ let hi=-1/0,lo=1/0; for(let j=i-n+1;j<=i;j++){ hi=Math.max(hi,b[j].h); lo=Math.min(lo,b[j].l); }
      const v=hi===lo?50:(b[i].c-lo)/(hi-lo)*100; k=k*2/3+v/3; d=d*2/3+k/3; K[i]=k; D[i]=d; } return {K,D}; };
  const macd = c => { const a=ema(c,12), b=ema(c,26), dif=a.map((x,i)=>x-b[i]), sig=ema(dif,9); return {dif,sig,osc:dif.map((x,i)=>x-sig[i])}; };
  const boll = (c,n=20,k=2) => { const m=sma(c,n); const up=[],dn=[]; c.forEach((_,i)=>{ if(m[i]==null){up.push(null);dn.push(null);return;}
      let s=0; for(let j=i-n+1;j<=i;j++) s+=(c[j]-m[i])*(c[j]-m[i]); s=Math.sqrt(s/n); up.push(m[i]+k*s); dn.push(m[i]-k*s); }); return {mid:m,up,dn}; };
  const atr = (b,n=14) => { const o=Array(b.length).fill(null); let a=0; for(let i=1;i<b.length;i++){ const t=Math.max(b[i].h-b[i].l,Math.abs(b[i].h-b[i-1].c),Math.abs(b[i].l-b[i-1].c));
      if(i<=n) a+=t/n; else a=(a*(n-1)+t)/n; if(i>=n) o[i]=a; } return o; };
  const obv = b => { let s=0; return b.map((x,i)=> i? s+=Math.sign(x.c-b[i-1].c)*x.v : 0); };
  const compute = b => { const c=b.map(x=>x.c), v=b.map(x=>x.v);
    return {c,ma5:sma(c,5),ma10:sma(c,10),ma20:sma(c,20),ma60:sma(c,60),ma120:sma(c,120),ma240:sma(c,240),
      rsi:rsi(c),kd:kd(b),macd:macd(c),boll:boll(c),atr:atr(b),obv:obv(b),v5:sma(v,5),v20:sma(v,20)}; };

  const adjust = b => b.map(x => { const f=x.a&&x.c? x.a/x.c : 1; return {...x,o:x.o*f,h:x.h*f,l:x.l*f,c:x.c*f}; });
  const group = (b,iv) => { if(iv==='D') return b; const o=[]; let key='';
    for(const x of b){ let k=x.d.slice(0,7); if(iv==='W'){ const d=new Date(x.d+'T00:00:00'); d.setDate(d.getDate()-(d.getDay()+6)%7); k=iso(d); }
      if(k!==key){ o.push({...x}); key=k; } else { const y=last(o); y.h=Math.max(y.h,x.h); y.l=Math.min(y.l,x.l); y.c=x.c; y.a=x.a; y.v+=x.v; y.d=x.d; } } return o; };

  /* ---------- 績效 ---------- */
  const rets = c => c.slice(1).map((x,i)=>x/c[i]-1);
  const mdd = c => { let pk=-1/0,m=0; for(const x of c){ pk=Math.max(pk,x); m=Math.min(m,x/pk-1); } return m; };
  const since = (b,days) => { const d=new Date(last(b).d+'T00:00:00'); d.setDate(d.getDate()-days); const s=iso(d); let i=b.findIndex(x=>x.d>=s); return Math.max(0,i); };
  const perf = b0 => { const b=adjust(b0), e=last(b).c, o={};
    const at = days => b[0].d<=(()=>{const d=new Date(last(b).d+'T00:00:00');d.setDate(d.getDate()-days+7);return iso(d)})() ? e/b[since(b,days)].c-1 : null;
    o.d5=b.length>5?e/b[b.length-6].c-1:null; o.m1=at(30); o.m3=at(91); o.m6=at(182); o.y1=at(365); o.y3=at(1095); o.y5=at(1826);
    const y=last(b).d.slice(0,4), k=b.findIndex(x=>x.d.startsWith(y)); o.ytd=k>0?e/b[k-1].c-1:null;
    const c=b.slice(-250).map(x=>x.c), r=rets(c); o.vol=std(r)*Math.sqrt(250); o.mdd=mdd(c); o.sharpe=o.vol?(mean(r)*250-.015)/o.vol:0; return o; };
  const align = (a,b) => { const m=new Map(b.map(x=>[x.d,x.c])); const p=[],q=[],d=[]; for(const x of a) if(m.has(x.d)){ p.push(x.c); q.push(m.get(x.d)); d.push(x.d);} return {p,q,d}; };
  const corr = (x,y) => { const n=Math.min(x.length,y.length); if(n<3) return null; x=x.slice(-n);y=y.slice(-n); const a=mean(x),b=mean(y); let s=0,u=0,v=0; for(let i=0;i<n;i++){ s+=(x[i]-a)*(y[i]-b);u+=(x[i]-a)**2;v+=(y[i]-b)**2; } return u&&v? s/Math.sqrt(u*v):0; };
  const beta = (b,ix) => { const {p,q}=align(adjust(b).slice(-250),ix), x=rets(q), y=rets(p); if(x.length<60) return null; const mx=mean(x),my=mean(y); let s=0,v=0; x.forEach((_,i)=>{s+=(x[i]-mx)*(y[i]-my);v+=(x[i]-mx)**2}); return s/v; };

  /* ---------- 支撐壓力 ---------- */
  const levels = (b,ind) => { const s=b.slice(-160), p=last(b).c, w=4, pts=[];
    for(let i=w;i<s.length-w;i++){ const seg=s.slice(i-w,i+w+1); if(s[i].h===Math.max(...seg.map(x=>x.h))) pts.push(s[i].h); if(s[i].l===Math.min(...seg.map(x=>x.l))) pts.push(s[i].l); }
    pts.sort((x,y)=>x-y); const g=[]; for(const x of pts){ const l=last(g); if(l&&x/l.avg-1<.018){ l.n++; l.avg+=(x-l.avg)/l.n; } else g.push({avg:x,n:1}); }
    const i=b.length-1, extra=[['月線',ind.ma20[i]],['季線',ind.ma60[i]],['年線',ind.ma240[i]]].filter(x=>x[1]);
    const all=[...g.map(x=>({p:x.avg,why:`前波轉折 ${x.n} 次`,n:x.n})),...extra.map(([k,v])=>({p:v,why:k,n:2}))];
    const y=b.slice(-250), hi=Math.max(...y.map(x=>x.h)), lo=Math.min(...y.map(x=>x.l));
    all.push({p:hi,why:'近一年最高',n:2},{p:lo,why:'近一年最低',n:2});
    const pick=(arr)=>{ const o=[]; for(const x of arr){ if(o.every(y=>Math.abs(y.p/x.p-1)>.012)) o.push(x); if(o.length===3) break; } return o; };
    return {sup:pick(all.filter(x=>x.p<p*.997).sort((x,y)=>y.p-x.p)),res:pick(all.filter(x=>x.p>p*1.003).sort((x,y)=>x.p-y.p)),hi,lo}; };

  /* ---------- 訊號 ---------- */
  const crossUp=(a,b,i)=>a[i-1]!=null&&b[i-1]!=null&&a[i-1]<=b[i-1]&&a[i]>b[i];
  const crossDn=(a,b,i)=>a[i-1]!=null&&b[i-1]!=null&&a[i-1]>=b[i-1]&&a[i]<b[i];
  const EVENTS = {
    ma:   ['月線突破季線',1,(b,t,i)=>crossUp(t.ma20,t.ma60,i)],
    mad:  ['月線跌破季線',-1,(b,t,i)=>crossDn(t.ma20,t.ma60,i)],
    c20:  ['股價站上月線',1,(b,t,i)=>crossUp(t.c,t.ma20,i)],
    c20d: ['股價跌破月線',-1,(b,t,i)=>crossDn(t.c,t.ma20,i)],
    kd:   ['KD 低檔黃金交叉',1,(b,t,i)=>t.kd.K[i]<35&&crossUp(t.kd.K,t.kd.D,i)],
    kdd:  ['KD 高檔死亡交叉',-1,(b,t,i)=>t.kd.K[i]>65&&crossDn(t.kd.K,t.kd.D,i)],
    mac:  ['MACD 翻正',1,(b,t,i)=>i>35&&t.macd.osc[i-1]<=0&&t.macd.osc[i]>0],
    macd: ['MACD 翻負',-1,(b,t,i)=>i>35&&t.macd.osc[i-1]>=0&&t.macd.osc[i]<0],
    rs:   ['RSI 跌破 30',1,(b,t,i)=>t.rsi[i-1]!=null&&t.rsi[i-1]>=30&&t.rsi[i]<30],
    rsh:  ['RSI 突破 70',-1,(b,t,i)=>t.rsi[i-1]!=null&&t.rsi[i-1]<=70&&t.rsi[i]>70],
    hi:   ['帶量創 60 日新高',1,(b,t,i)=>{ if(i<61||t.v20[i]==null||b[i].v<t.v20[i]*1.3) return false; for(let j=i-60;j<i;j++) if(b[j].h>=b[i].c) return false; return true; }],
    gap:  ['爆量長黑',-1,(b,t,i)=>i>20&&b[i].v>t.v20[i]*1.8&&b[i].c/b[i-1].c-1<-.03],
  };
  const signals = (b,t,days=5) => { const o=[]; for(let i=b.length-1;i>=Math.max(1,b.length-days);i--) for(const k in EVENTS){ const e=EVENTS[k]; if(e[2](b,t,i)) o.push({k,name:e[0],dir:e[1],d:b[i].d,ago:b.length-1-i}); } return o; };
  /* 每個訊號過去出現後，接下來 n 天的真實統計 */
  const eventStats = (b0,n=20) => { const b=adjust(b0), t=compute(b), base=[]; for(let i=60;i<b.length-n;i++) base.push(b[i+n].c/b[i].c-1);
    const rows=Object.entries(EVENTS).map(([k,e])=>{ const r=[]; for(let i=60;i<b.length-n;i++) if(e[2](b,t,i)) r.push(b[i+n].c/b[i].c-1);
      return {k,name:e[0],dir:e[1],n:r.length,win:r.length?r.filter(x=>x>0).length/r.length:null,avg:r.length?mean(r):null}; });
    return {rows,base:{n:base.length,win:base.length?base.filter(x=>x>0).length/base.length:0,avg:mean(base)}}; };

  /* ---------- 綜合評分：每一分都附理由 ---------- */
  const score = (b,t,f) => { const i=b.length-1,p=t.c[i],F=[]; const pc=x=>(x*100).toFixed(1)+'%';
    const facet=(k,w,tests)=>{ const u=tests.filter(x=>x&&x[0]!=null); if(!u.length){F.push({k,w,s:null,why:[]});return;} F.push({k,w,s:Math.round(mean(u.map(x=>clamp(x[0],0,1)))*100),why:u.map(x=>({ok:x[0]>=.6?1:x[0]<=.4?-1:0,t:x[1]}))}); };
    const m20=t.ma20[i],m60=t.ma60[i],m240=t.ma240[i];
    facet('趨勢',30,[
      m20&&[p>m20?1:.1,`股價在月線${p>m20?'之上':'之下'} ${pc(Math.abs(p/m20-1))}`],
      m60&&[p>m60?1:.1,`股價在季線${p>m60?'之上':'之下'} ${pc(Math.abs(p/m60-1))}`],
      m240&&[p>m240?1:0,`股價在年線${p>m240?'之上，長線偏多':'之下，長線偏空'}`],
      m60&&t.ma60[i-10]&&[m60>t.ma60[i-10]?1:.2,`季線正在${m60>t.ma60[i-10]?'上彎':'下彎'}`]]);
    const r=t.rsi[i],K=t.kd.K[i],D=t.kd.D[i],o=t.macd.osc[i],o1=t.macd.osc[i-1];
    facet('動能',20,[
      r!=null&&[r>75?.35:r>=50?.6+(r-50)/62:r<25?.35:.2+(r-25)/70,`RSI ${r.toFixed(0)}${r>70?'，短線過熱':r<30?'，短線超賣':''}`],
      K!=null&&[K>D?.8:.3,`KD 為 ${K.toFixed(0)} / ${D.toFixed(0)}，K 值在 D 值${K>D?'之上':'之下'}`],
      i>35&&[o>0?(o>o1?1:.65):(o>o1?.4:.1),`MACD 柱狀體${o>0?'為正':'為負'}，正在${Math.abs(o)>Math.abs(o1)?'擴大':'收斂'}`]]);
    const vr=t.v20[i]?t.v5[i]/t.v20[i]:null, up5=i>5?p/t.c[i-5]-1:0, inst=f&&f.inst&&f.inst.length>=5?f.inst.slice(-5):null;
    const nf=inst?inst.reduce((s,x)=>s+x.f,0):0, nt=inst?inst.reduce((s,x)=>s+x.t,0):0, mg=f&&f.margin&&f.margin.length>10?last(f.margin).m/f.margin[f.margin.length-11].m-1:null;
    facet('籌碼量能',20,[
      vr&&[up5>=0?clamp(.5+(vr-1)*.6,.3,1):clamp(.5-(vr-1)*.6,0,.6),`近 5 日均量是月均量的 ${vr.toFixed(2)} 倍，同期股價${up5>=0?'上漲':'下跌'} ${pc(Math.abs(up5))}`],
      inst&&[nf>0?.9:.2,`外資近 5 日${nf>0?'買超':'賣超'} ${Math.abs(Math.round(nf)).toLocaleString()} 張`],
      inst&&[nt>0?.9:nt<0?.25:.5,`投信近 5 日${nt>0?'買超':nt<0?'賣超':'持平'} ${Math.abs(Math.round(nt)).toLocaleString()} 張`],
      mg!=null&&[mg>.08?.25:mg<-.03?.8:.55,`融資餘額近 10 日${mg>=0?'增加':'減少'} ${pc(Math.abs(mg))}`]]);
    const ph=f&&f.per?f.per.map(x=>x.pe).filter(x=>x>0):[], rank=f&&f.pe>0&&ph.length>30?ph.filter(x=>x<f.pe).length/ph.length:null, rv=f&&f.rev&&f.rev.length?last(f.rev).yoy:null;
    facet('價值成長',15,[
      rank!=null&&[1-rank,`本益比 ${f.pe.toFixed(1)}，比過去 ${Math.round(rank*100)}% 的時間貴`],
      f&&f.yld!=null&&[clamp(f.yld/6,0,1),`殖利率 ${f.yld.toFixed(2)}%`],
      rv!=null&&[clamp(.5+rv*1.6,0,1),`最近一個月營收年${rv>=0?'增':'減'} ${pc(Math.abs(rv))}`]]);
    const q=perf(b);
    facet('穩定度',15,[[clamp(1-(q.vol-.12)/.45,0,1),`年化波動 ${pc(q.vol)}`],[clamp(1+q.mdd/.45,0,1),`近一年最大回檔 ${pc(q.mdd)}`]]);
    const u=F.filter(x=>x.s!=null), W=u.reduce((s,x)=>s+x.w,0), tot=Math.round(u.reduce((s,x)=>s+x.s*x.w,0)/W);
    return {tot,facets:F,label:tot>=70?'偏強':tot>=55?'略偏多':tot>=45?'中性':tot>=30?'略偏空':'偏弱'}; };

  /* ---------- 小建議 ---------- */
  const tips = (b,t,sc,lv,f,fmt) => { const i=b.length-1,p=t.c[i],o=[]; const m20=t.ma20[i], bias=m20?p/m20-1:0, a=t.atr[i]||p*.02, r=t.rsi[i];
    if(bias>.1) o.push(['留意追高',`股價已高出月線 ${(bias*100).toFixed(1)}%。過大的乖離常會拉回，想進場可以分批，或等回到 ${fmt(m20)} 附近再看。`]);
    else if(bias<-.1) o.push(['急跌不急接',`股價低於月線 ${(-bias*100).toFixed(1)}%。反彈可能很快，但先等止跌訊號（收紅、量縮、站回 5 日線 ${fmt(t.ma5[i])}）比較穩。`]);
    else if(m20) o.push([p>m20?'以月線當防線':'先看能否站回月線',p>m20?`目前乖離 ${(bias*100).toFixed(1)}%，屬正常範圍。月線 ${fmt(m20)} 沒跌破前，趨勢還算完整。`:`站回 ${fmt(m20)} 並守住 2 到 3 天，才算短線轉強。`]);
    if(lv.res[0]) o.push(['上方第一道壓力',`${fmt(lv.res[0].p)}（${lv.res[0].why}），距離 ${((lv.res[0].p/p-1)*100).toFixed(1)}%。突破時成交量最好大於月均量 1.3 倍。`]);
    else o.push(['上方沒有明顯壓力','股價在近一年高點附近，改用移動停利比猜高點實際。']);
    const s=lv.sup[0]; const stop=p-2*a; o.push(['先想好停損',`以 2 倍平均波幅計算，參考停損約 ${fmt(stop)}（-${((1-stop/p)*100).toFixed(1)}%）${s?`；最近支撐在 ${fmt(s.p)}`:''}。`]);
    if(r>75) o.push(['短線過熱',`RSI 到 ${r.toFixed(0)}。強勢股可以持續過熱，已持有的人可考慮分批停利，空手的人別急。`]);
    if(r<28) o.push(['短線超賣',`RSI 只有 ${r.toFixed(0)}。看看下方「訊號勝率」，這檔過去超賣後的實際表現如何。`]);
    if(t.v20[i]&&b[i].v>t.v20[i]*2) o.push(['今天爆量',`成交量是月均量的 ${(b[i].v/t.v20[i]).toFixed(1)} 倍，先查有沒有法說、營收或新聞。`]);
    const q=perf(b); if(q.vol>.45) o.push(['波動偏大',`年化波動 ${(q.vol*100).toFixed(0)}%，同樣的金額風險比大盤高很多，部位可以縮小。`]);
    return o; };

  /* 三種情境的看盤計畫 */
  const plan = (b,t,lv,fmt) => { const i=b.length-1,p=t.c[i],a=t.atr[i]||p*.02,near=(L,from,dir,d)=>{ const x=L.find(z=>(z.p-from)*dir>=a*.8&&(z.p-from)*dir<=a*6); return x?x.p:from+dir*d*a; },r=near(lv.res,p,1,2),s=near(lv.sup,p,-1,2),r2=near(lv.res,r,1,2),s2=near(lv.sup,s,-1,2),v=t.v20[i];
    return {r,s,rows:[
      ['轉強情境',1,`收盤站上 ${fmt(r)}，且量大於 ${Math.round(v*1.3).toLocaleString()}`,`下一個觀察價位 ${fmt(r2)}。若隔天又跌回 ${fmt(r)} 之下，視為假突破。`],
      ['整理情境',0,`在 ${fmt(s)} 到 ${fmt(r)} 之間來回`,`區間寬 ${((r/s-1)*100).toFixed(1)}%。靠近下緣看有沒有守住，靠近上緣看有沒有出量，中間少動作。`],
      ['轉弱情境',-1,`收盤跌破 ${fmt(s)}`,`下一個觀察價位 ${fmt(s2)}。先執行原本設好的停損，不要攤平。`]]}; };

  /* ---------- 情境推估：打散重抽過去的漲跌，方向設為中性 ---------- */
  const cone = (b0,days=60,paths=800) => { const b=adjust(b0).slice(-500), r=rets(b.map(x=>x.c)).map(x=>Math.log(1+x)), m=mean(r), R=rng(last(b).d+b.length), p=last(b0).c;
    const grid=Array.from({length:days+1},()=>[]); for(let k=0;k<paths;k++){ let x=0; grid[0].push(p); let j=0; for(let d=1;d<=days;d++){ if((d-1)%5===0) j=Math.floor(R()*(r.length-5)); x+=r[j+(d-1)%5]-m; grid[d].push(p*Math.exp(x)); } }
    const q=v=>grid.map(g=>quant(g,v)); return {p5:q(.05),p25:q(.25),p50:q(.5),p75:q(.75),p95:q(.95)}; };

  const season = b0 => { const m=group(adjust(b0),'M'), o={}; for(let i=1;i<m.length;i++){ const [y,k]=m[i].d.split('-'); (o[y]??=Array(12).fill(null))[k-1]=m[i].c/m[i-1].c-1; }
    const ys=Object.keys(o).sort().reverse(); return {years:ys,rows:o,avg:Array.from({length:12},(_,k)=>{ const v=ys.map(y=>o[y][k]).filter(x=>x!=null); return v.length?mean(v):null; }),win:Array.from({length:12},(_,k)=>{ const v=ys.map(y=>o[y][k]).filter(x=>x!=null); return v.length?v.filter(x=>x>0).length/v.length:null; })}; };

  /* ---------- 回測：收盤出訊號，隔天開盤成交，計入手續費與稅 ---------- */
  const STRATS = {
    ma:{name:'均線交叉',p:[['短均線',20,2,120],['長均線',60,5,250]],desc:'短均線向上穿過長均線買進，向下穿過賣出',f:(b,[x,y])=>{const c=b.map(z=>z.c),a=sma(c,x),d=sma(c,y);return i=>crossUp(a,d,i)?1:crossDn(a,d,i)?-1:0}},
    rsi:{name:'RSI 低買高賣',p:[['買進低於',30,5,50],['賣出高於',65,50,95]],desc:'RSI 跌破低標買進，升破高標賣出',f:(b,[x,y])=>{const r=rsi(b.map(z=>z.c));return i=>r[i]==null?0:r[i]<x?1:r[i]>y?-1:0}},
    kd:{name:'KD 交叉',p:[['低檔門檻',30,10,50],['高檔門檻',70,50,95]],desc:'低檔黃金交叉買進，高檔死亡交叉賣出',f:(b,[x,y])=>{const {K,D}=kd(b);return i=>K[i]<x&&crossUp(K,D,i)?1:K[i]>y&&crossDn(K,D,i)?-1:0}},
    macd:{name:'MACD 翻轉',p:[],desc:'柱狀體翻正買進，翻負賣出',f:b=>{const o=macd(b.map(z=>z.c)).osc;return i=>i<35?0:o[i-1]<=0&&o[i]>0?1:o[i-1]>=0&&o[i]<0?-1:0}},
    brk:{name:'突破新高',p:[['創幾日新高',60,10,250],['跌破幾日新低',20,5,120]],desc:'收盤創 N 日新高買進，創 M 日新低賣出',f:(b,[x,y])=>i=>{ if(i<x) return 0; let h=-1/0,l=1/0; for(let j=i-x;j<i;j++) h=Math.max(h,b[j].c); for(let j=i-y;j<i;j++) l=Math.min(l,b[j].c); return b[i].c>h?1:b[i].c<l?-1:0; }},
    bb:{name:'布林通道回歸',p:[['天數',20,10,60]],desc:'跌破下軌買進，回到中軌賣出',f:(b,[n])=>{const z=boll(b.map(q=>q.c),n);return i=>z.dn[i]==null?0:b[i].c<z.dn[i]?1:b[i].c>z.mid[i]?-1:0}},
  };
  const stats = (eq,dates) => { const y=Math.max(.1,(new Date(last(dates))-new Date(dates[0]))/31557600000), r=rets(eq), v=std(r)*Math.sqrt(250), cagr=(last(eq)/eq[0])**(1/y)-1; return {ret:last(eq)/eq[0]-1,cagr,mdd:mdd(eq),vol:v,sharpe:v?(mean(r)*250-.015)/v:0}; };
  const backtest = (b0,key,params,opt={}) => { const {start='0000',cash=1e6,fee=.001425,tax=.003,stop=0}=opt, b=adjust(b0), sig=STRATS[key].f(b,params); let s=Math.max(1,b.findIndex(x=>x.d>=start)); if(s<0) s=1;
    let c=cash,n=0,en=null,todo=0; const eq=[],bh=[],dates=[],trades=[]; const bn=cash/(b[s].o*(1+fee));
    for(let i=s;i<b.length;i++){ const x=b[i];
      if(todo===1&&!n){ n=c/(x.o*(1+fee)); c=0; en={d:x.d,p:x.o,i}; }
      else if(todo===-1&&n){ c=n*x.o*(1-fee-tax); trades.push({in:en.d,out:x.d,pi:en.p,po:x.o,days:i-en.i,ret:x.o*(1-fee-tax)/(en.p*(1+fee))-1}); n=0; en=null; }
      todo=sig(i); if(stop&&n&&x.c/en.p-1<-stop) todo=-1;
      eq.push(c+n*x.c); bh.push(bn*x.c); dates.push(x.d); }
    const w=trades.filter(t=>t.ret>0), l=trades.filter(t=>t.ret<=0), gl=-l.reduce((a,t)=>a+t.ret,0);
    return {eq,bh,dates,trades,open:en&&{...en,ret:last(b).c/en.p-1},st:stats(eq,dates),bs:stats(bh,dates),win:trades.length?w.length/trades.length:null,pf:gl?w.reduce((a,t)=>a+t.ret,0)/gl:null,avgDays:trades.length?mean(trades.map(t=>t.days)):null}; };
  const dca = (b0,amt,start,fee=.001425) => { const b=adjust(b0).filter(x=>x.d>=start); let n=0,put=0,m=''; const eq=[],cost=[],dates=[],cf=[]; for(const x of b){ const k=x.d.slice(0,7); if(k!==m){ m=k; n+=amt/(x.o*(1+fee)); put+=amt; cf.push([x.d,-amt]); } eq.push(n*x.c); cost.push(put); dates.push(x.d); }
    const e=last(eq); cf.push([last(dates),e]); const t0=new Date(cf[0][0]), npv=r=>cf.reduce((s,[d,v])=>s+v/(1+r)**((new Date(d)-t0)/31557600000),0); let lo=-.95,hi=5; for(let i=0;i<80;i++){ const z=(lo+hi)/2; if(npv(z)>0) lo=z; else hi=z; } return {eq,cost,dates,put,val:e,ret:e/put-1,irr:(lo+hi)/2}; };

  /* ---------- 庫存：移動平均成本 ---------- */
  const positions = tx => { const m={}; for(const t of [...tx].sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0)){ const p=m[t.id]??={id:t.id,n:0,cost:0,real:0}; const g=t.n*t.p;
      if(t.k==='B'){ p.n+=t.n; p.cost+=g+t.fee; } else { const q=Math.min(t.n,p.n), av=p.n?p.cost/p.n:0; p.real+=g-t.fee-av*q; p.cost-=av*q; p.n-=q; } } return Object.values(m); };

  /* ---------- CSV 匯入（支援民國年） ---------- */
  const parseCSV = s => { const o=[]; for(const l of s.split(/\r?\n/)){ const c=(l.match(/("([^"]*)"|[^,\t]+)/g)||[]).map(x=>x.replace(/"/g,'').replace(/,/g,'').trim()); if(c.length<5) continue;
      const m=c[0].match(/^(\d{2,4})[\/\-.年](\d{1,2})[\/\-.月](\d{1,2})/)||c[0].match(/^(\d{4})(\d{2})(\d{2})$/); if(!m) continue; let y=+m[1]; if(y<1000) y+=1911; const d=`${y}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
      let n=c.slice(1).map(parseFloat); if(c.length>=8&&n[0]>1000&&n[1]>1000&&n[2]<n[1]/10) n=[n[2],n[3],n[4],n[5],n[0]/1000]; const [O,H,L,C,V]=n; if([O,H,L,C].every(x=>x>0)&&H>=L) o.push({d,o:O,h:H,l:L,c:C,v:V||0}); }
    const u=new Map(o.map(x=>[x.d,x])); return [...u.values()].sort((a,b)=>a.d<b.d?-1:1); };

  /* ---------- 示範資料（模擬） ---------- */
  const DAYS = (()=>{ const o=[], now=new Date(), d=new Date(now.getFullYear()-6,now.getMonth(),1), end=new Date(now); if(now.getHours()<9) end.setDate(end.getDate()-1); for(;d<=end;d.setDate(d.getDate()+1)) if(d.getDay()%6) o.push(iso(d)); return o; })();
  let MK=null; const cache={};
  const simBars = s => { if(cache[s.id]) return cache[s.id]; if(!MK){ const r=rng('market-v3'); let g=.0004; MK=DAYS.map(()=>{ if(r()<.012) g=(r()-.42)*.0032; return g+gauss(r)*.0085; }); }
    const r=rng('sim'+s.id), be=s.mkt==='US'?.7:s.vol<.01?.35:s.id==='TWII'?1:.95, id=Math.sqrt(Math.max(s.vol**2-(be*.0085)**2,.00001)); let g=0,x=0; const X=DAYS.map((_,i)=>{ if(r()<.014) g=(r()-.46)*s.vol*.17; return x+=be*MK[i]+g+gauss(r)*(s.id==='TWII'?.002:id); });
    const goal=(s.vol<.01?.15:.35)+r()*(s.vol<.01?.3:.9), tilt=goal-last(X); X.forEach((_,i)=>X[i]+=tilt*i/(X.length-1));
    const k=Math.log(s.base)-last(X), rd=p=>roundTick(p,s.mkt), bv=s.mkt==='IDX'?3.2e5:s.mkt==='US'?5e7:clamp(9e6/s.base,300,9e4); let pc=Math.exp(X[0]+k);
    const out=DAYS.map((d,i)=>{ const c=rd(Math.exp(X[i]+k)), o=rd(pc*(1+gauss(r)*s.vol*.3)), hi=rd(Math.max(o,c)*(1+Math.abs(gauss(r))*s.vol*.35)), lo=rd(Math.min(o,c)*(1-Math.abs(gauss(r))*s.vol*.35)), v=Math.round(bv*Math.exp(gauss(r)*.35)*(1+Math.abs(c/pc-1)/s.vol*.55)); pc=c; return {d,o,h:Math.max(hi,o,c),l:Math.min(lo,o,c),c,v}; });
    const dy=(s.yld||0)/100; let f=1; for(let i=out.length-1;i>=0;i--){ out[i].a=out[i].c*f; if(i&&out[i].d.slice(5,7)==='07'&&out[i-1].d.slice(5,7)!=='07') f*=1-dy; } return cache[s.id]=out; };
  const simFund = s => { if(s.mkt==='IDX') return null; const b=simBars(s), r=rng('fund'+s.id), W=group(b,'W'), n=W.length, etf=!s.pe; const ph=Math.log(1+r()*.4);
    const per=etf?[]:(()=>{ const ma=W.map((_,i)=>mean(W.slice(Math.max(0,i-60),i+1).map(x=>x.c))); return W.map((x,i)=>{ const pe=s.pe*Math.exp((Math.log(x.c/ma[i]))*.75+Math.sin(i/45+ph*9)*.1); return {d:x.d,pe:+pe.toFixed(2),pb:+(pe*.14).toFixed(2)}; }); })();
    const now=new Date(), rev=[]; let R=s.base*(20+r()*40), gr=.05+r()*.2; if(!etf&&s.mkt!=='US') for(let k=30;k>=1;k--){ const d=new Date(now.getFullYear(),now.getMonth()-k,1); gr+=gauss(r)*.03; gr=clamp(gr,-.25,.5); rev.push({m:iso(d).slice(0,7),v:+(R/100*(1+Math.sin(d.getMonth()/2)*.08+gauss(r)*.04)).toFixed(1),yoy:null}); R*=1+gr/12; } rev.forEach((x,i)=>{ if(i>=12) x.yoy=x.v/rev[i-12].v-1; });
    const eps=[]; if(!etf){ const e=last(b).c/last(per).pe/4; for(let k=12;k>=1;k--){ const d=new Date(now.getFullYear(),now.getMonth()-k*3+(now.getMonth()%3===0?0:0),1); eps.push({q:`${d.getFullYear()}Q${Math.floor(d.getMonth()/3)+1}`,v:+(e*(1-k*.022+gauss(r)*.07)).toFixed(2)}); } }
    const t=b.slice(-60), inst=[], margin=[]; let mb=mean(t.map(x=>x.v))*1.6; if(s.mkt!=='US') t.forEach((x,i)=>{ const q=i?x.c/t[i-1].c-1:0; inst.push({d:x.d,f:Math.round(x.v*(q*6+gauss(r)*.09)),t:Math.round(x.v*(q*1.2+gauss(r)*.02)),s:Math.round(x.v*(q*1.4+gauss(r)*.03))}); mb*=1-q*.3+gauss(r)*.008; margin.push({d:x.d,m:Math.round(mb),s:Math.round(mb*.06)}); });
    const divs=[]; const y=now.getFullYear(); for(let k=5;k>=0;k--){ const z=b.find(x=>x.d.startsWith(`${y-k}-07`)); if(z&&s.yld) divs.push({d:z.d,v:+(z.c*s.yld/100*(.9+r()*.2)).toFixed(2)}); }
    return {pe:etf?null:last(per).pe,pb:etf?null:last(per).pb,yld:s.yld,per,rev,eps,inst,margin,divs}; };
  const simDay = (s,q) => { const r=rng('day'+s.id+q.d), n=54, w=[0]; for(let i=1;i<=n;i++) w.push(w[i-1]+gauss(r)); const o=[]; for(let i=0;i<=n;i++){ const f=i/n, br=(w[i]-f*w[n])*(q.h-q.l)*.09; const m=540+i*5; o.push({t:`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`,p:clamp(q.o+(q.p-q.o)*f+br,q.l,q.h),v:Math.round(q.v/n*(.4+r()+(i<5||i>n-4?1.6:0)))}); } o[n].p=q.p; return o; };

  /* 台股單日漲跌有 10% 上限；出現 -45% 以上的落差代表股票分割沒還原，把分割前的價格換算過來 */
  const fixSplit = b => { for(let i=b.length-1;i>0;i--){ const q=b[i].c/b[i-1].c; if(q>.55) continue; const n=Math.round(1/q); if(n<2||Math.abs(q*n-1)>.12) continue; for(let j=0;j<i;j++){ const x=b[j]; x.o/=n;x.h/=n;x.l/=n;x.c/=n;x.a/=n;x.v*=n; } } return b; };
  const unpack = (r,tw) => { const b=r.map(([d,o,h,l,c,v,a])=>({d,o,h,l,c,v,a})); return tw?fixSplit(b):b; };
  /* 近一年現金股利 ÷ 現價（給沒有官方殖利率的 ETF 與美股用） */
  const ttmYield = (v,p) => { const d=new Date(); d.setFullYear(d.getFullYear()-1); const s=iso(d); return p?v.filter(x=>x[0]>=s).reduce((a,x)=>a+x[1],0)/p*100:null; };
  /* 每次除息後，幾個交易日回到除息前收盤價 */
  const fillDays = (b,v) => v.map(([d,a])=>{ const i=b.findIndex(x=>x.d>=d); if(i<1) return null; const t=b[i-1].c; let k=-1; for(let j=i;j<b.length;j++) if(b[j].h>=t){k=j-i+1;break;} return {d:b[i].d,a,pre:t,y:a/t,n:k<0?null:k,wait:b.length-i}; }).filter(Boolean);
  /* 市場溫度：站上均線的比例、平均 RSI、大盤位置，四項平均 */
  const heatOf = (R,ix) => { const f=g=>mean(R.map(g)), a=f(r=>r.p>r.m20?1:0), b=f(r=>r.p>r.m60?1:0), c=clamp((f(r=>r.rsi)-30)/40,0,1), d=ix?((ix.p>ix.m20?1:0)+(ix.p>ix.m60?1:0)+(ix.p>ix.m240?1:0))/3:.5, t=Math.round((a+b+c+d)*25); return {t,a,b,rsi:f(r=>r.rsi),d,label:t>=80?'過熱':t>=60?'偏熱':t>=40?'中性':t>=20?'偏冷':'冰冷'}; };
  /* ---------- 美債 ---------- */
  const TEN = ['3個月','6個月','1年','2年','3年','5年','7年','10年','20年','30年'];
  /* y：財政部殖利率 [[日期,3月,6月,1,2,3,5,7,10,20,30],...]；回傳某天（含）以前最近一筆的索引 */
  const yAt = (y,d,strict) => { let lo=0,hi=y.length-1,k=-1; while(lo<=hi){ const m=lo+hi>>1; if(strict?y[m][0]<d:y[m][0]<=d){k=m;lo=m+1;}else hi=m-1; } return k; };
  /* 用近兩年每週資料實測：殖利率上升 1 個百分點，ETF 價格平均變動多少。台灣掛牌的對應前一天美國收盤，並扣除匯率影響 */
  const sens = (b,y,col,fx) => { const a=adjust(b).slice(-505), P=[]; for(let i=a.length-1;i>=5;i-=5){ const p=a[i],q=a[i-5],m=yAt(y,p.d,!!fx),n=yAt(y,q.d,!!fx); if(m<0||n<0||y[m][col]==null||y[n][col]==null) continue; let z=0; if(fx){ const f=d=>{let k=fx.length-1;while(k>0&&fx[k].d>d)k--;return fx[k].c}; z=f(p.d)/f(q.d)-1; } P.push([y[m][col]-y[n][col],z,p.c/q.c-1]); }
    if(P.length<40) return null; const M=[0,1,2].map(k=>mean(P.map(x=>x[k]))), s=(i,j)=>P.reduce((t,x)=>t+(x[i]-M[i])*(x[j]-M[j]),0), A=s(0,0),B=s(0,1),C=s(1,1),D=s(0,2),E=s(1,2),V=s(2,2); let b1,b2=0; if(fx&&C>0){ const det=A*C-B*B; b1=(D*C-E*B)/det; b2=(A*E-B*D)/det; } else b1=D/A; const res=P.reduce((t,x)=>t+((x[2]-M[2])-b1*(x[0]-M[0])-b2*(x[1]-M[1]))**2,0); return {k:b1,r2:1-res/V,n:P.length}; };
  /* 10 年期單日大幅變動時，市場當天（台灣為下一個交易日）的平均表現 */
  const react = (y,col,b,next,th=.08) => { const m=new Map(b.map((x,i)=>[x.d,i])), up=[],dn=[],X=[],Y=[]; for(let i=1;i<y.length;i++){ const dy=y[i][col]-y[i-1][col]; let k; if(next){ let lo=0,hi=b.length-1; k=-1; while(lo<=hi){const q=lo+hi>>1; if(b[q].d>y[i][0]){k=q;hi=q-1;}else lo=q+1;} } else k=m.get(y[i][0]); if(!(k>0)) continue; const r=b[k].c/b[k-1].c-1; X.push(dy);Y.push(r); if(dy>=th-1e-9) up.push(r); else if(dy<=-th+1e-9) dn.push(r); }
    const g=a=>({n:a.length,avg:a.length?mean(a):null,win:a.length?a.filter(x=>x>0).length/a.length:null}); return {up:g(up),dn:g(dn),c60:corr(X.slice(-60),Y.slice(-60)),c250:corr(X.slice(-250),Y.slice(-250))}; };
  const summary = (s,b,f) => { const t=compute(b),i=b.length-1,sc=score(b,t,f||{}),pf=perf(b),lv=levels(b,t),p=plan(b,t,lv,x=>x),c=t.c,g=n=>i>=n?c[i]/c[i-n]-1:null; f=f||{};
    return {sc:sc.tot,fs:sc.facets.map(x=>x.s),p:c[i],rsi:t.rsi[i],m20:t.ma20[i],m60:t.ma60[i],m240:t.ma240[i],vr:t.v20[i]?t.v5[i]/t.v20[i]:null,v20:t.v20[i],dh:c[i]/lv.hi-1,dl:c[i]/lv.lo-1,vol:pf.vol,y1:pf.y1,d5:g(5),d20:g(20),d60:g(60),pe:f.pe??null,pb:f.pb??null,yld:f.yld??null,fi:f.inst?.length?f.inst.slice(-5).reduce((a,x)=>a+x.f,0):null,ti:f.inst?.length?f.inst.slice(-5).reduce((a,x)=>a+x.t,0):null,yoy:f.rev?.length?last(f.rev).yoy:null,sig:signals(b,t,3).slice(0,4),sp:c.slice(-62),r:p.r,s:p.s,d:b[i].d}; };
  /* 把最新報價併進日線：同一天就更新，新的一天就接上 */
  const merge = (h,q) => { const b=h.slice(), l=b[b.length-1]; if(!q||!q.p||q.est||!l) return b; const n={d:q.d,o:q.o||q.p,h:Math.max(q.h||q.p,q.p),l:Math.min(q.l||q.p,q.p),c:q.p,v:q.v||l.v,a:q.p}; if(q.d===l.d) b[b.length-1]={...n,o:q.o||l.o,v:Math.max(q.v||0,l.v||0)}; else if(q.d>l.d&&q.o) b.push(n); return b; };
  return {RATES,TEN,yAt,sens,react,unpack,merge,ttmYield,fillDays,heatOf,summary,POOL,INDEX,EVENTS,STRATS,last,mean,std,clamp,quant,iso,rng,gauss,roundTick,sma,ema,rsi,kd,macd,boll,atr,obv,compute,adjust,group,rets,mdd,perf,align,corr,beta,levels,signals,eventStats,score,tips,plan,cone,season,backtest,dca,positions,parseCSV,simBars,simFund,simDay,since};
})();
if(typeof module!=='undefined') module.exports=Core;
