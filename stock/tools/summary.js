/* 用和網頁相同的 core.js 先算好每一檔的評分、訊號與關鍵價位，手機只要讀結果 */
const fs=require('fs'),path=require('path'),C=require('../core.js'),O=process.argv[2];
const rd=(f,d)=>{try{return JSON.parse(fs.readFileSync(path.join(O,f),'utf8'))}catch{return d}};
const Q=rd('q.json',{q:{}}).q,mk=new Map(rd('m.json',[]).map(r=>[r[0],r])),out={},bad=[];
for(const s of [...C.INDEX,...C.POOL]) try{
  const h=rd(`h/${s.id}.json`);if(!h){bad.push(s.id);continue}
  const b=C.merge(C.unpack(h.b,s.mkt==='TW'||s.mkt==='TWO'),Q[s.id]),f=rd(`f/${s.id}.json`,{}),m=mk.get(s.id);
  if(m){f.pe??=m[6];f.pb??=m[7];f.yld??=m[8]} if(f.yld==null&&s.mkt!=='IDX') f.yld=C.ttmYield(h.v,b.at(-1).c);
  out[s.id]=C.summary(s,b,f);
}catch(e){bad.push(s.id+':'+e.message)}
fs.writeFileSync(path.join(O,'s.json'),JSON.stringify(out,(k,v)=>typeof v==='number'?+v.toPrecision(7):v));
console.log('summary',Object.keys(out).length,'missing',bad);
