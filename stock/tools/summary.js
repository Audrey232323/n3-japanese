/* 用和網頁相同的 core.js 先算好每一檔的評分、訊號與關鍵價位，手機只要讀結果 */
const fs=require('fs'),path=require('path'),C=require('../core.js'),O=process.argv[2];
const rd=(f,d)=>{try{return JSON.parse(fs.readFileSync(path.join(O,f),'utf8'))}catch{return d}};
const Q=rd('q.json',{q:{}}).q,mk=new Map(rd('m.json',[]).map(r=>[r[0],r])),out={};let bad=[];
for(const s of [...C.INDEX,...C.POOL]) try{
  const h=rd(`h/${s.id}.json`);if(!h){bad.push(s.id);continue}
  const b=C.merge(C.unpack(h.b),Q[s.id]),f=rd(`f/${s.id}.json`,{}),m=mk.get(s.id);if(m){f.pe??=m[6];f.pb??=m[7];f.yld??=m[8]}
  const t=C.compute(b),i=b.length-1,sc=C.score(b,t,f),pf=C.perf(b),lv=C.levels(b,t),p=C.plan(b,t,lv,x=>x),c=t.c,g=n=>i>=n?c[i]/c[i-n]-1:null;
  out[s.id]={sc:sc.tot,fs:sc.facets.map(x=>x.s),p:c[i],rsi:t.rsi[i],m20:t.ma20[i],m60:t.ma60[i],m240:t.ma240[i],vr:t.v20[i]?t.v5[i]/t.v20[i]:null,v20:t.v20[i],dh:c[i]/lv.hi-1,dl:c[i]/lv.lo-1,vol:pf.vol,y1:pf.y1,d5:g(5),d20:g(20),d60:g(60),pe:f.pe??null,pb:f.pb??null,yld:f.yld??null,fi:f.inst?.length?f.inst.slice(-5).reduce((a,x)=>a+x.f,0):null,ti:f.inst?.length?f.inst.slice(-5).reduce((a,x)=>a+x.t,0):null,yoy:f.rev?.length?f.rev.at(-1).yoy:null,sig:C.signals(b,t,3).slice(0,4),sp:c.slice(-62),r:p.r,s:p.s,d:b[i].d};
}catch(e){bad.push(s.id+':'+e.message)}
fs.writeFileSync(path.join(O,'s.json'),JSON.stringify(out,(k,v)=>typeof v==='number'?+v.toPrecision(7):v));
console.log('summary',Object.keys(out).length,'missing',bad);
