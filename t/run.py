import json,os,sys,tempfile
os.environ['KPT_DATA']=tempfile.mkdtemp();sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import sources as s
s.STATE=lambda:{}
o={}
def t(k,f):
    try:o[k]=f()
    except Exception as e:o[k]=str(e)
for i in('2330','2881','1101'):
    for d in('TaiwanStockFinancialStatements','TaiwanStockBalanceSheet','TaiwanStockCashFlowsStatement'):
        t(i+d[11:],lambda:[[r['date'],r['type'],r['value'],r['origin_name']] for r in s.finmind(d,i,760)])
for u in('https://openapi.twse.com.tw/v1/holidaySchedule/holidaySchedule','https://openapi.twse.com.tw/v1/opendata/t187ap38_L'):
    t(u[-20:],lambda:json.loads(s.get(u,40).decode('utf-8-sig'))[:60])
json.dump(o,open('out.json','w'),ensure_ascii=False)
