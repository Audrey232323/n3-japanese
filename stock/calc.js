/* 進階計算：償債能力、總經、資產配置、情境模擬、財報健檢、行事曆。沒有任何畫面程式，可單獨測試。 */
const Calc = (() => {
  const C = typeof Core!=='undefined' ? Core : require('./core.js'), {mean,std,quant,rng} = C, last=a=>a[a.length-1];
  const day=(d,n)=>{ const x=new Date(d+'T00:00:00Z'); x.setUTCDate(x.getUTCDate()+n); return x.toISOString().slice(0,10); }, gap=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
  const mon=(m,n)=>{ let [y,k]=m.split('-').map(Number); k+=n; y+=Math.floor((k-1)/12); k=((k-1)%12+12)%12+1; return `${y}-${String(k).padStart(2,'0')}`; };
  const find=(a,d)=>{ let l=0,h=a.length-1,r=-1; while(l<=h){ const m=(l+h)>>1; if(a[m][0]<=d){ r=m; l=m+1; } else h=m-1; } return r; };

  /* ---------- 月資料 ---------- */
  const roll12=(rows,c=1)=>{ const m=new Map(rows.map(r=>[r[0],r[c]])), o=[]; for(const [k] of rows){ let s=0,n=0; for(let i=0;i<12;i++){ const v=m.get(mon(k,-i)); if(v!=null){ s+=v; n++; } } if(n===12) o.push([k,s]); } return o; };
  const yoy=(rows,c=1)=>{ const m=new Map(rows.map(r=>[r[0],r[c]])); return rows.map(r=>[r[0],m.get(mon(r[0],-12))?r[c]/m.get(mon(r[0],-12))-1:null]).filter(r=>r[1]!=null); };
  const diff=(rows,c=1)=>{ const m=new Map(rows.map(r=>[r[0],r[c]])); return rows.map(r=>[r[0],m.has(mon(r[0],-1))?r[c]-m.get(mon(r[0],-1)):null]).filter(r=>r[1]!=null); };
  /* 薩姆法則：失業率三個月平均，減去前 12 個月裡的最低三個月平均；達 0.5 視為衰退訊號 */
  const sahm=rows=>{ const a=rows.map((r,i)=>i<2?null:[r[0],(rows[i][1]+rows[i-1][1]+rows[i-2][1])/3]).filter(Boolean); return a.map((r,i)=>i<12?null:[r[0],r[1]-Math.min(...a.slice(i-12,i).map(x=>x[1]))]).filter(Boolean); };
  const phi=x=>{ const t=1/(1+.2316419*Math.abs(x)), d=.3989422804014327*Math.exp(-x*x/2), p=d*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429)))); return x>0?1-p:p; };
  const recess=sp=>phi(-.5333-.6330*sp);       // 紐約聯準會學者 Estrella、Trubin 的利差模型：10 年減 3 個月，推估 12 個月後

  /* ---------- 美國償債能力（單位：十億美元） ---------- */
  const fiscal=(f,y)=>{ const o={}, D=f.debt||[], d=last(D), ago=n=>D[find(D,day(d[0],-n))];
    if(d){ const a=ago(365), q=ago(90); o.debt=d[1]; o.held=d[2]; o.date=d[0]; if(a){ o.yr=d[1]-a[1]; o.yrp=d[1]/a[1]-1; o.heldp=d[2]/a[2]-1; } const h=ago(1826); if(h) o.held5=(d[2]/h[2])**(365.25/gap(h[0],d[0]))-1; if(q) o.perDay=(d[1]-q[1])/gap(q[0],d[0]); }
    const n=roll12(f.net||[]), r=roll12(f.bud||[],1), t=roll12(f.bud||[],2), R=new Map(r), T=new Map(t); o.net=n; o.rcpt=r; o.out=t; o.ratio=n.filter(x=>R.has(x[0])).map(x=>[x[0],x[1]/R.get(x[0])]); o.def=r.filter(x=>T.has(x[0])).map(x=>[x[0],T.get(x[0])-x[1]]);
    if(o.ratio.length){ o.ratio1=last(o.ratio)[1]; const k=mon(last(o.ratio)[0],-12), z=o.ratio.find(x=>x[0]===k); o.ratio0=z?z[1]:null; o.net1=last(n)[1]; o.rcpt1=last(r)[1]; const rz=r.find(x=>x[0]===mon(last(r)[0],-12)); o.rcptg=rz?last(r)[1]/rz[1]-1:null; const r5=r.find(x=>x[0]===mon(last(r)[0],-60)); o.rcpt5=r5?(last(r)[1]/r5[1])**.2-1:null; o.def1=last(o.def)[1]; }
    const g=(f.gdp||[])[0]; if(g&&d){ o.gdp=g[1]; o.gdpy=g[0]; o.debtgdp=d[1]/g[1]; o.heldgdp=d[2]/g[1]; }
    const L=f.limit||[], l=last(L); if(l){ o.lim=l[1]; o.used=l[2]; o.room=l[1]-l[2]; o.limd=l[0]; const p=L[find(L,day(l[0],-180))]||L[0]; const pace=(l[2]-p[2])/Math.max(1,gap(p[0],l[0])); o.pace=pace; o.hit=pace>0?day(l[0],Math.round(o.room/pace)):null; }
    const W=f.wall; if(W){ const amt=x=>x[1]+x[2]+x[3]; o.wall=W; o.w1=amt(W.y[0]||[0,0,0,0]); o.w1p=o.w1/W.tot; o.w3=W.y.filter(x=>x[0]<3).reduce((s,x)=>s+amt(x),0)/W.tot;
      /* 三年內到期的中長期公債如果用現在的 5 年期殖利率重新借，每年多付多少利息 */
      const now=y&&last(y)?.[6]; if(now){ const N=W.y.filter(x=>x[0]<3&&x[4]!=null); o.refiAmt=N.reduce((s,x)=>s+x[2],0); o.refiOld=N.reduce((s,x)=>s+x[2]*x[4],0)/o.refiAmt; o.refiNow=now; o.refi=N.reduce((s,x)=>s+x[2]*(now-x[4])/100,0); } }
    return o; };
  /* 十年利息負擔試算：每年約三分之一的公債要重新借，平均利率逐步靠向新的借款利率 */
  const debtSim=({held,net,rcpt,rate,gd,gr,turn=.33,years=10})=>{ let r=net/held, D=held, R=rcpt; const o=[{y:0,int:net,ratio:net/rcpt,r,D}]; for(let i=1;i<=years;i++){ r+=(rate-r)*turn; const D0=D; D*=1+gd; R*=1+gr; const int=(D0+D)/2*r; o.push({y:i,int,ratio:int/R,r,D}); } return o; };

  /* ---------- 資產配置回測 ---------- */
  /* 不同市場休市日不同：缺的日子沿用前一個交易日的價格 */
  const panel=(S,start,fx)=>{ const X=S.map(s=>{ const a=C.adjust(s.b); return {d:a.map(x=>x.d),c:a.map(x=>x.c),us:s.us}; }), F=fx&&{d:fx.map(x=>x.d),c:fx.map(x=>x.c)}, need=[...X.map(x=>x.d[0]),...(F&&X.some(x=>x.us)?[F.d[0]]:[])], s0=[start||'0000',...need].sort().at(-1), end=X.map(x=>last(x.d)).sort()[0];
    const dates=[...new Set(X.flatMap(x=>x.d))].filter(d=>d>=s0&&d<=end).sort(), walk=q=>{ let i=0; return dates.map(d=>{ while(i+1<q.d.length&&q.d[i+1]<=d) i++; return q.c[i]; }); }, fc=F&&walk(F); return {dates,p:X.map(x=>{ const v=walk(x); return x.us&&fc?v.map((z,i)=>z*fc[i]):v; })}; };
  const DD=e=>{ let pk=-1/0; return e.map(v=>(pk=Math.max(pk,v),v/pk-1)); };
  const stat=(e,dates,rf=.015)=>{ const y=Math.max(.1,gap(dates[0],last(dates))/365.25), r=C.rets(e), v=std(r)*Math.sqrt(250), dn=Math.sqrt(mean(r.map(x=>Math.min(0,x)**2)))*Math.sqrt(250), cagr=(last(e)/e[0])**(1/y)-1, dd=DD(e); let uw=0,st=null; dates.forEach((d,i)=>{ if(dd[i]<0){ st??=dates[i-1]; uw=Math.max(uw,gap(st,d)); } else st=null; });
    const yr={}; dates.forEach((d,i)=>{ const k=d.slice(0,4); (yr[k]??={a:e[Math.max(0,i-1)]}).b=e[i]; }); const Y=Object.entries(yr).map(([k,z])=>[k,z.b/z.a-1]); return {cagr,vol:v,mdd:Math.min(...dd),sharpe:v?(mean(r)*250-rf)/v:0,sortino:dn?(mean(r)*250-rf)/dn:0,calmar:Math.min(...dd)?cagr/-Math.min(...dd):0,uw,years:Y,dd,ret:last(e)/e[0]-1}; };
  const alloc=({dates,p},w,{init=1e6,add=0,reb='Y',cost=.0015}={})=>{ const sw=w.reduce((a,b)=>a+b,0), W=w.map(x=>x/sw), n=W.map((x,k)=>init*x*(1-cost)/p[k][0]), key={N:()=>'',Y:d=>d.slice(0,4),Q:d=>d.slice(0,4)+Math.floor((+d.slice(5,7)-1)/3),M:d=>d.slice(0,7)}[reb]; let put=init, idx=1, prev=init; const eq=[],twr=[],paid=[]; let turn=0;
    dates.forEach((d,i)=>{ let v=n.reduce((s,x,k)=>s+x*p[k][i],0); if(i){ idx*=v/prev; const pd=dates[i-1];
        if(add&&d.slice(0,7)!==pd.slice(0,7)){ W.forEach((x,k)=>n[k]+=add*x*(1-cost)/p[k][i]); put+=add; }
        if(reb!=='N'&&key(d)!==key(pd)){ v=n.reduce((s,x,k)=>s+x*p[k][i],0); let tr=0; W.forEach((x,k)=>tr+=Math.abs(v*x-n[k]*p[k][i])); const net=v-tr*cost; turn+=tr/2/v; idx*=net/v; W.forEach((x,k)=>n[k]=net*x/p[k][i]); }
        v=n.reduce((s,x,k)=>s+x*p[k][i],0); }
      prev=v; eq.push(v); twr.push(idx); paid.push(put); });
    return {dates,eq,twr,paid,put,val:last(eq),st:stat(twr,dates),turn}; };
  const cov=R=>{ const m=R.map(mean), n=R[0].length; return R.map((a,i)=>R.map((b,j)=>{ let s=0; for(let k=0;k<n;k++) s+=(a[k]-m[i])*(b[k]-m[j]); return s/(n-1)*250; })); };
  const riskShare=(w,V)=>{ const g=w.map((_,i)=>w.reduce((s,x,j)=>s+x*V[i][j],0)), t=w.reduce((s,x,i)=>s+x*g[i],0); return w.map((x,i)=>x*g[i]/t); };
  /* 隨機組合雲：只看過去這段期間 */
  const frontier=({p},N=1500,rf=.015)=>{ const R=p.map(C.rets), m=R.map(r=>mean(r)*250), V=cov(R), rnd=rng(p[0].length*7+p.length), k=p.length, o=[]; const pt=w=>{ const r=w.reduce((s,x,i)=>s+x*m[i],0), v=Math.sqrt(w.reduce((s,x,i)=>s+x*w.reduce((q,z,j)=>q+z*V[i][j],0),0)); return {w,r,v,s:v?(r-rf)/v:0}; };
    for(let i=0;i<k;i++) o.push(pt(p.map((_,j)=>+(i===j)))); for(let i=0;i<N;i++){ const e=p.map(()=>-Math.log(1-rnd())*(rnd()<.35?.05:1)), s=e.reduce((a,b)=>a+b,0); o.push(pt(e.map(x=>x/s))); } return {pts:o,best:o.reduce((a,x)=>x.s>a.s?x:a),low:o.reduce((a,x)=>x.v<a.v?x:a),V,m}; };
  /* 用過去的月報酬重新抽樣，推估未來資產的可能範圍（一次抽連續三個月，保留短期連動） */
  const monthly=(e,dates)=>{ const o=[]; let b=e[0]; dates.forEach((d,i)=>{ if(i+1===dates.length||dates[i+1].slice(0,7)!==d.slice(0,7)){ o.push(e[i]/b-1); b=e[i]; } }); return o.slice(1); };
  const boot=(m,{init,add=0,years=10,paths=1500,goal=0,adj=0})=>{ const rnd=rng(m.length*31+years), N=years*12, end=[], rows=Array.from({length:years+1},()=>[]); for(let k=0;k<paths;k++){ let v=init,j=0; rows[0].push(v); for(let i=0;i<N;i++){ if(i%3===0) j=Math.floor(rnd()*m.length); v=v*(1+m[(j+i%3)%m.length]+adj/12)+add; if(i%12===11) rows[(i+1)/12].push(v); } end.push(v); }
    const q=z=>rows.map(r=>quant(r,z)); return {p5:q(.05),p25:q(.25),p50:q(.5),p75:q(.75),p95:q(.95),put:Array.from({length:years+1},(_,i)=>init+add*12*i),hit:goal?end.filter(x=>x>=goal).length/paths:null,loss:end.filter(x=>x<init+add*N).length/paths}; };

  /* ---------- 策略參數最佳化：前 70% 找參數，後 30% 驗證 ---------- */
  const optimize=(b,key,opt)=>{ const st=C.STRATS[key], s=b.findIndex(x=>x.d>=opt.start), i0=Math.max(0,s), cut=i0+Math.floor((b.length-i0)*.7), G=st.p.map(([,,lo,hi],k)=>st.p.length===1?Array.from({length:12},(_,i)=>Math.round(lo+(hi-lo)*i/11)):({ma:[[5,10,20,30],[40,60,90,120,200]],rsi:[[20,25,30,35,40],[55,60,65,70,80]],kd:[[15,20,25,30,40],[60,70,75,80,85]],brk:[[20,40,60,120,200],[10,20,40,60]]}[key]?.[k]||[st.p[k][1]]));
    const combos=G.reduce((a,g)=>a.flatMap(x=>g.map(z=>[...x,z])),[[]]), A=b.slice(0,cut), mid=b[cut]?.d; if(!mid||cut-i0<250||b.length-cut<100) return null;
    const R=combos.map(p=>({p,a:C.backtest(A,key,p,opt)})).map(x=>({p:x.p,s:x.a.st.sharpe,r:x.a.st.cagr,n:x.a.trades.length})).sort((x,y)=>y.s-x.s), out=R.map(x=>{ const z=C.backtest(b,key,x.p,{...opt,start:mid}); return {...x,o:z.st.cagr,os:z.st.sharpe,om:z.st.mdd,bh:z.bs.cagr}; }); const rk=a=>{ const i=a.map((v,k)=>[v,k]).sort((x,y)=>x[0]-y[0]), o=[]; i.forEach(([,k],j)=>o[k]=j); return o; };
    return {mid,rows:out,bh:out[0].bh,rho:out.length>5?C.corr(rk(out.map(x=>x.s)),rk(out.map(x=>x.os))):null,better:out.filter(x=>x.o>x.bh).length/out.length}; };

  /* ---------- 財報健檢 ---------- */
  /* FinMind 逐列資料 → 每季一列；現金流量表是年初累計，要扣掉上一季還原成單季 */
  const fmFin=(I,B,F)=>{ const q={}, put=(rows,map)=>rows.forEach(r=>{ const k=map[r.type]; if(k) (q[r.date]??={d:r.date})[k]??=r.value; });
    put(I,{Revenue:'rev',GrossProfit:'gp',OperatingIncome:'op',IncomeAfterTaxes:'ni',IncomeAfterTax:'ni',EPS:'eps'}); put(B,{TotalAssets:'as',Liabilities:'li',Equity:'eq',CurrentAssets:'ca',CurrentLiabilities:'cl',CashAndCashEquivalents:'cash',Inventories:'inv',OrdinaryShare:'sh',NoncurrentLiabilities:'ncl'}); put(F,{CashFlowsFromOperatingActivities:'ocfY',NetCashInflowFromOperatingActivities:'ocfY',PropertyAndPlantAndEquipment:'capY'});
    const L=Object.values(q).sort((a,b)=>a.d<b.d?-1:1), by=new Map(L.map(x=>[x.d,x])), pre=d=>({'06':'03-31','09':'06-30','12':'09-30'}[d.slice(5,7)]); L.forEach(x=>{ for(const [y,k] of [['ocfY','ocf'],['capY','cap']]){ if(x[y]==null) continue; const p=pre(x.d); if(!p) x[k]=x[y]; else { const z=by.get(`${x.d.slice(0,4)}-${p}`); if(z?.[y]!=null) x[k]=x[y]-z[y]; } } if(x.ocf!=null&&x.cap!=null) x.fcf=x.ocf+x.cap; }); return L.filter(x=>x.rev!=null||x.eps!=null); };
  const usFin=j=>{ const f=a=>a.map(([d,x])=>({d,...x,li:x.as!=null&&x.eq!=null?x.as-x.eq:null})); return {q:f(j.q||[]),a:f(j.a||[]),t:j.t||{},cur:j.cur||'USD',seg:j.seg||{}}; };
  const ttm=(L,k,end=L.length)=>{ const a=L.slice(end-4,end); return end>=4&&a.length===4&&a.every(x=>x[k]!=null)&&gap(a[0].d,a[3].d)<290?a.reduce((s,x)=>s+x[k],0):null; };
  /* 皮氏 F 分數精神的九項檢查：獲利、現金、財務結構、效率 */
  const health=(L,annual=false,bank=false)=>{ if(L.length<2) return null; const n=L.length, T=(k,e)=>annual?L[e-1]?.[k]??null:ttm(L,k,e), e0=n, e1=annual?n-1:n-4, x=L[n-1], z=L[e1-1], o=[], has=(...a)=>a.every(v=>v!=null&&isFinite(v)), add=(g,t,ok,v)=>o.push({g,t,ok,v}), P=(v,d=1)=>v==null?'–':(v*100).toFixed(d)+'%';
    const ni=T('ni',e0),ni0=T('ni',e1),rv=T('rev',e0),rv0=T('rev',e1),ocf=T('ocf',e0),fcf=T('fcf',e0),gp=T('gp',e0),gp0=T('gp',e1), roa=has(ni,x.as)?ni/x.as:null, roa0=z&&has(ni0,z.as)?ni0/z.as:null, roe=has(ni,x.eq)?ni/x.eq:null, dr=has(x.li,x.as)?x.li/x.as:null, dr0=z&&has(z.li,z.as)?z.li/z.as:null, cr=has(x.ca,x.cl)?x.ca/x.cl:null, cr0=z&&has(z.ca,z.cl)?z.ca/z.cl:null, gm=has(gp,rv)?gp/rv:null, gm0=has(gp0,rv0)?gp0/rv0:null, at=has(rv,x.as)?rv/x.as:null, at0=z&&has(rv0,z.as)?rv0/z.as:null;
    if(ni!=null) add('獲利','近一年有賺錢',ni>0,P(roa)+' 資產報酬率'); if(has(roa,roa0)) add('獲利','資產報酬率比去年好',roa>roa0,`${P(roa0)} → ${P(roa)}`); if(roe!=null) add('獲利','股東權益報酬率超過 10%',roe>.1,P(roe));
    if(!bank){ if(ocf!=null) add('現金','本業有現金流入',ocf>0,short(ocf)); if(has(ocf,ni)&&ni>0) add('現金','賺到的是現金，不只是帳面',ocf>ni,`現金流是淨利的 ${(ocf/ni).toFixed(2)} 倍`); if(fcf!=null) add('現金','扣掉投資後還有剩',fcf>0,short(fcf)); }
    if(has(dr,dr0)) add('體質','負債比沒有上升',dr<=dr0+.005,`${P(dr0)} → ${P(dr)}`); if(has(cr,cr0)) add('體質','流動比率沒有變差',cr>=cr0-.02,`${P(cr0,0)} → ${P(cr,0)}`);
    if(has(gm,gm0)) add('效率','毛利率提高',gm>gm0,`${P(gm0)} → ${P(gm)}`); if(!bank&&has(at,at0)) add('效率','資產運用效率沒有變差',at>=at0*.985,`${at0.toFixed(2)} → ${at.toFixed(2)} 次`); if(has(rv,rv0)&&rv0>0) add('成長','營收成長',rv>rv0,P(rv/rv0-1));
    return {items:o,score:o.filter(i=>i.ok).length,n:o.length,roe,roa,dr,cr,gm,ni,rev:rv,ocf,fcf,eps:T('eps',e0)}; };
  const short=v=>{ const a=Math.abs(v); return (v<0?'−':'')+(a>=1e12?(a/1e12).toFixed(2)+' 兆':a>=1e8?(a/1e8).toFixed(a>=1e10?0:1)+' 億':(a/1e4).toFixed(0)+' 萬'); };
  /* 兩階段獲利折現：前十年成長 g，之後永續成長 gt，折現率 r；回傳每股價值 */
  const dcf=(eps,g,r=.09,gt=.025,pay=1)=>{ let v=0,e=eps; for(let i=1;i<=10;i++){ e*=1+g; v+=e*pay/(1+r)**i; } return v+e*(1+gt)*pay/(r-gt)/(1+r)**10; };
  const implied=(price,eps,r=.09,gt=.025)=>{ if(!(eps>0&&price>0)) return null; let lo=-.5,hi=1.5; for(let i=0;i<60;i++){ const m=(lo+hi)/2; dcf(eps,m,r,gt)>price?hi=m:lo=m; } return (lo+hi)/2; };

  /* ---------- 行事曆 ---------- */
  const nth=(y,m,wd,n)=>{ const f=new Date(Date.UTC(y,m-1,1)).getUTCDay(); return `${y}-${String(m).padStart(2,'0')}-${String(1+(wd-f+7)%7+(n-1)*7).padStart(2,'0')}`; };
  const lastWd=(y,m,wd)=>{ const e=new Date(Date.UTC(y,m,0)); return day(e.toISOString().slice(0,10),-((e.getUTCDay()-wd+7)%7)); };
  const obs=d=>{ const w=new Date(d+'T00:00:00Z').getUTCDay(); return w===6?day(d,-1):w===0?day(d,1):d; };
  const easter=y=>{ const a=y%19,b=Math.floor(y/100),c=y%100,d=b>>2,e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=c>>2,k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114; return `${y}-${String(Math.floor(n/31)).padStart(2,'0')}-${String(n%31+1).padStart(2,'0')}`; };
  const usHol=y=>{ const o=[[obs(`${y}-01-01`),'元旦'],[nth(y,1,1,3),'金恩紀念日'],[nth(y,2,1,3),'總統日'],[day(easter(y),-2),'耶穌受難日'],[lastWd(y,5,1),'陣亡將士紀念日'],[obs(`${y}-06-19`),'六月節'],[obs(`${y}-07-04`),'獨立紀念日'],[nth(y,9,1,1),'勞動節'],[nth(y,11,4,4),'感恩節'],[obs(`${y}-12-25`),'聖誕節']]; return o.filter(([d])=>d.startsWith(String(y))); };
  const fixed=(from,to)=>{ const o=[]; for(let y=+from.slice(0,4);y<=+to.slice(0,4);y++){ usHol(y).forEach(([d,n])=>o.push({d,k:'hol',t:`美股休市（${n}）`})); for(let m=1;m<=12;m++){ const mm=String(m).padStart(2,'0'); o.push({d:`${y}-${mm}-10`,k:'tw',t:`${m===1?12:m-1} 月營收公布截止`,s:'上市櫃公司每月 10 日前公布上月營收，遇假日順延'}); o.push({d:nth(y,m,3,3),k:'tw',t:'台指期與選擇權結算',s:'每月第三個星期三，尾盤波動可能加大；遇假日順延'}); if(m%3===0) o.push({d:nth(y,m,5,3),k:'us',t:'美股四巫日',s:'期貨與選擇權同時到期，成交量通常放大'}); }
      [['03-31','去年年報'],['05-15','第一季財報'],['08-14','第二季財報'],['11-14','第三季財報']].forEach(([d,n])=>o.push({d:`${y}-${d}`,k:'tw',t:`${n}公布截止`,s:'一般公司適用；金融業部分期限較晚'})); } return o.filter(x=>x.d>=from&&x.d<=to); };
  const ics=E=>{ const e=s=>String(s||'').replace(/[\\;,]/g,m=>'\\'+m).replace(/\n/g,'\\n'), z=d=>d.replace(/-/g,''); return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//KPT//TW','CALSCALE:GREGORIAN',...E.flatMap((x,i)=>['BEGIN:VEVENT',`UID:${z(x.d)}-${i}-${x.k}@kpt`,`DTSTAMP:${z(x.d)}T000000Z`,...(x.at?[`DTSTART;TZID=Asia/Taipei:${z(x.d)}T${x.at.replace(':','')}00`,`DTEND;TZID=Asia/Taipei:${z(x.d)}T${x.at.replace(':','')}00`]:[`DTSTART;VALUE=DATE:${z(x.d)}`,`DTEND;VALUE=DATE:${z(day(x.d,1))}`]),`SUMMARY:${e(x.t)}`,...(x.s?[`DESCRIPTION:${e(x.s)}`]:[]),'END:VEVENT']),'END:VCALENDAR'].join('\r\n'); };

  /* ---------- 投資組合 ---------- */
  /* 每次買賣的同一天，改買賣同金額的比較標的 */
  const versus=(tx,px,bx,fxOf)=>{ const D=[...new Set(tx.map(t=>t.d))].sort(), all=[...new Set(Object.values(px).flatMap(b=>b.map(x=>x.d)))].filter(d=>d>=D[0]).sort(); if(!all.length) return null; const I={}, at=(b,k,d)=>{ let i=I[k]??0; if(b[i]?.d>d) i=0; while(i+1<b.length&&b[i+1].d<=d) i++; I[k]=i; return b[i].d<=d?b[i].c:null; };
    const T=[...tx].sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0), n={}; let j=0,bn=0,put=0; const o={dates:[],v:[],b:[],put:[]}; for(const d of all){ while(j<T.length&&T[j].d<=d){ const t=T[j++], f=fxOf(t.id,d), amt=(t.k==='B'?t.n*t.p+t.fee:t.n*t.p-t.fee)*f, bp=at(bx,'_b',d); if(t.k==='B'){ n[t.id]=(n[t.id]||0)+t.n; put+=amt; bn+=amt/bp; } else { n[t.id]=(n[t.id]||0)-t.n; put-=amt; bn-=amt/bp; } }
      let v=0; for(const k in n) if(n[k]>0&&px[k]){ const c=at(px[k],k,d); if(c!=null) v+=n[k]*c*fxOf(k,d); } o.dates.push(d); o.v.push(v); o.b.push(Math.max(0,bn)*at(bx,'_b',d)); o.put.push(put); } return o; };
  const varOf=r=>({v95:-quant(r,.05),cv:-mean(r.filter(x=>x<=quant(r,.05)))});
  return {day,gap,mon,find,roll12,yoy,diff,sahm,phi,recess,fiscal,debtSim,panel,stat,alloc,cov,riskShare,frontier,monthly,boot,optimize,fmFin,usFin,health,ttm,dcf,implied,short,nth,usHol,fixed,ics,versus,varOf,DD};
})();
if(typeof module!=='undefined') module.exports=Calc;
