import json,os,sys,tempfile,time
os.environ['KPT_DATA']=tempfile.mkdtemp();sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import sources as s,pro
s.STATE=lambda:{}
os.makedirs('d/us',exist_ok=True);st={}
def put(n,o):json.dump(o,open('d/'+n,'w'),ensure_ascii=False,separators=(',',':'))
def old(n,d=None):
    try:return json.load(open('d/'+n))
    except Exception:return d
def note(k,ok,m=''):st[k]=[bool(ok),str(m)];print(k,ok,m,flush=True)
pro.ctx.update(put=put,old=old,note=note);t=time.time();pro.run(['AAPL','NVDA','JPM','SPY'])
try:
    for u in ('https://data.sec.gov/api/xbrl/companyconcept/CIK0001045810/us-gaap/NetIncomeLoss.json',):st['sec']=len(s.get(u,30,{'User-Agent':'Audrey232323 stock-dashboard 192331613@users.noreply.github.com'}))
except Exception as e:st['sec']=str(e)
st['sec_t']=round(time.time()-t);put('st.json',st)
