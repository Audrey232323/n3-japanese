/* 雲端版資料來源：讀取 GitHub 自動更新的真實行情；不在預載清單裡的台股直接向 FinMind 查詢 */
const Site = (() => {
  const REPO='Audrey232323/n3-japanese', BR='stock-data', RAW=`https://raw.githubusercontent.com/${REPO}/${BR}/`, API=`https://api.github.com/repos/${REPO}/contents/`;
  const get=async(u,o={})=>{ const c=new AbortController(), t=setTimeout(()=>c.abort(),15000); try{ const r=await fetch(u,{...o,signal:c.signal}); if(!r.ok) throw Error(r.status===404?'找不到資料':'連線失敗 '+r.status); return await r.json(); }finally{ clearTimeout(t); } };
  const mem={}, file=(f,ttl)=>{ const m=mem[f]; if(m&&Date.now()-m.t<ttl) return m.p; const p=get(RAW+f+'?t='+Math.floor(Date.now()/6e4)); mem[f]={t:Date.now(),p}; p.catch(()=>{ if(mem[f]?.p===p){ if(m) mem[f]={t:Date.now()-ttl+2e4,p:m.p}; else delete mem[f]; } }); return p.catch(e=>{ if(m) return m.p; throw e; }); };
  const now=()=>{ const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value])); return {d:`${p.year}-${p.month}-${p.day}`,wd:p.weekday,m:+p.hour*60+ +p.minute}; };
  const open=()=>{ const {wd,m}=now(), wk=!/Sat|Sun/.test(wd); return (wk&&m>=535&&m<=820)||(m>=1290&&wk)||(m<=305&&!/Sun|Mon/.test(wd)); };
  /* 盤中走 GitHub API（沒有五分鐘快取），每小時免費 60 次；失敗就退回一般檔案 */
  let Q=null, qt=0, qp=null, noApi=0;
  const quotes=(force)=>{ if(qp) return qp; if(Q&&!force&&Date.now()-qt<(open()?75e3:3e5)) return Promise.resolve(Q);
    qp=(async()=>{ let r=null; if((open()||force)&&Date.now()>noApi) try{ r=await get(API+'q.json?ref='+BR,{headers:{Accept:'application/vnd.github.raw+json'}}); if(!r.q) r=null; }catch{ noApi=Date.now()+6e5; } if(!r) r=await get(RAW+'q.json?t='+Math.floor(Date.now()/6e4)).catch(e=>{ if(Q) return Q; throw e; }); if(!Q||r.at>=Q.at) Q=r; qt=Date.now(); return Q; })().finally(()=>qp=null); return qp; };
  const market=()=>file('m.json',36e5).then(a=>a.map(([id,name,mkt,p,ch,v,pe,pb,yld])=>({id,name,mkt,p,ch,v,pe,pb,yld})));
  const fm=async(ds,id,days)=>{ const d=new Date(Date.now()-days*864e5); const j=await get(`https://api.finmindtrade.com/api/v4/data?dataset=${ds}&data_id=${encodeURIComponent(id)}&start_date=${Core.iso(d)}`); return j.data||[]; };
  const known=()=>new Set([...Core.POOL,...Core.INDEX,...Core.RATES].map(s=>s.id)), hs={};
  const history=async id=>{ if(known().has(id)){ const h=await file(`h/${id}.json`,18e5); return {bars:Core.unpack(h.b,/^\d/.test(id)),divs:h.v}; }
    if(!/^\d/.test(id)) throw Error('雲端版目前只收錄清單內的美股');
    return hs[id]??=(async()=>{ const [p,d]=await Promise.all([fm('TaiwanStockPrice',id,3650),fm('TaiwanStockDividendResult',id,3650).catch(()=>[])]); const r=p.filter(x=>x.close>0&&x.open>0).map(x=>[x.date,x.open,x.max,x.min,x.close,Math.round(x.Trading_Volume/1000),x.close]); if(r.length<30) throw Error('這檔股票的歷史資料不足');
      const ev=new Map(d.filter(x=>x.before_price>0&&x.after_price>0).map(x=>[x.date,x.after_price/x.before_price])); let f=1; for(let i=r.length-1;i>=0;i--){ r[i][6]=+(r[i][4]*f).toFixed(4); if(ev.has(r[i][0])) f*=ev.get(r[i][0]); }
      return {bars:Core.unpack(r,true),divs:d.filter(x=>x.stock_and_cache_dividend>0&&/息/.test(x.stock_or_cache_dividend||'')).map(x=>[x.date,x.stock_and_cache_dividend])}; })().catch(e=>{ delete hs[id]; throw e; }); };
  const fs={}, fund=id=>fs[id]??=(async()=>{ let f=known().has(id)?await file(`f/${id}.json`,36e5).catch(()=>null):null;
    if(!f&&/^\d/.test(id)){ const S=(p)=>p.catch(()=>[]), [per,rev,fin,ins,mar]=await Promise.all([S(fm('TaiwanStockPER',id,1825)),S(fm('TaiwanStockMonthRevenue',id,1200)),S(fm('TaiwanStockFinancialStatements',id,1200)),S(fm('TaiwanStockInstitutionalInvestorsBuySell',id,95)),S(fm('TaiwanStockMarginPurchaseShortSale',id,95))]);
      const m={}; rev.forEach(r=>m[`${r.revenue_year}-${String(r.revenue_month).padStart(2,'0')}`]=r.revenue/1e8); const D={}; ins.forEach(r=>{ const k=/^Foreign/.test(r.name)?'f':r.name==='Investment_Trust'?'t':'s'; (D[r.date]??={d:r.date,f:0,t:0,s:0})[k]+=(r.buy-r.sell)/1000; });
      f={per:per.filter((_,i)=>i%5===0||i===per.length-1).map(r=>({d:r.date,pe:r.PER,pb:r.PBR})),pe:per.at(-1)?.PER||null,pb:per.at(-1)?.PBR||null,yld:per.at(-1)?.dividend_yield??null,rev:Object.keys(m).sort().slice(-30).map(k=>{ const y=`${+k.slice(0,4)-1}${k.slice(4)}`; return {m:k,v:m[k],yoy:m[y]?m[k]/m[y]-1:null}; }),eps:fin.filter(r=>r.type==='EPS').slice(-12).map(r=>({q:`${r.date.slice(0,4)}Q${Math.ceil(+r.date.slice(5,7)/3)}`,v:r.value})),inst:Object.keys(D).sort().slice(-60).map(k=>({...D[k],f:Math.round(D[k].f),t:Math.round(D[k].t),s:Math.round(D[k].s)})),margin:mar.slice(-60).map(r=>({d:r.date,m:r.MarginPurchaseTodayBalance,s:r.ShortSaleTodayBalance}))}; }
    f={...(f||{})}; const mk=(await market().catch(()=>[])).find(r=>r.id===id); if(mk){ f.pe??=mk.pe; f.pb??=mk.pb; f.yld??=mk.yld; } const h=await history(id).catch(()=>null); if(h){ f.divs=h.divs.map(([d,v])=>({d,v})); if(f.yld==null&&h.divs.length) f.yld=Core.ttmYield(h.divs,h.bars.at(-1).c); } return f; })().catch(e=>{ delete fs[id]; return {}; });
  const api=async p=>{ const [k,qs='']=p.split('?'), a=new URLSearchParams(qs), id=a.get('id');
    if(k==='quotes'){ const {q}=await quotes(), o={}, miss=[]; for(const i of (a.get('ids')||'').split(',')) q[i]?o[i]=q[i]:i&&miss.push(i); if(miss.length){ const m=new Map((await market().catch(()=>[])).map(r=>[r.id,r])); miss.forEach(i=>{ const r=m.get(i); if(r) o[i]={p:r.p,prev:r.p-r.ch,h:null,l:null,v:r.v,d:'最近收盤',t:'',est:true,day:true}; }); } return o; }
    if(k==='market') return market(); if(k==='history') return history(id); if(k==='fund') return fund(id);
    if(k==='intraday') return file(`i/${id}.json`,3e5).then(a=>a.map(([t,p,v])=>({t,p,v})));
    if(k==='news') return file(`n/${id||'market'}.json`,18e5); throw Error('不支援'); };
  /* 這個網址和「日文N3」共用網域；它的離線快取可能誤存到本頁，開啟時自動復原 */
  const heal=async()=>{ try{ for(const k of await caches.keys()) if(/^n3-[0-9a-f]+$/.test(k)){ const c=await caches.open(k), u=new URL('../index.html',location.href).href, hit=await c.match(u); if(hit&&/<title>看盤台/.test(await hit.text())){ const r=await fetch(u+'?heal='+Date.now(),{cache:'reload'}); if(r.ok&&!/<title>看盤台/.test(await r.clone().text())) await c.put(u,r); else await c.delete(u); } } }catch{} };
  return {finmind:fm,api,quotes,open,now,file,status:()=>file('status.json',6e4),summary:()=>file('s.json',3e5),at:()=>Q?.at,heal};
})();
