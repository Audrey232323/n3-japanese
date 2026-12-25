import json,ssl,urllib.request,urllib.parse,time,csv,io,re
from concurrent.futures import ThreadPoolExecutor
CTX=ssl.create_default_context()
if hasattr(ssl,'VERIFY_X509_STRICT'):CTX.verify_flags&=~ssl.VERIFY_X509_STRICT
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36"
F='https://api.fiscaldata.treasury.gov/services/api/fiscal_service/'
T='https://openapi.twse.com.tw/v1/';P='https://www.tpex.org.tw/openapi/v1/'
fm=lambda ds,i='',d='2026-12-01':'https://api.finmindtrade.com/api/v4/data?dataset=%s%s&start_date=%s'%(ds,'&data_id='+i if i else '',d)
gn=lambda q,h='zh-TW',g='TW',c='TW:zh-Hant':'https://news.google.com/rss/search?'+urllib.parse.urlencode(dict(q=q,hl=h,gl=g,ceid=c))
U={
'debt_penny':F+'v2/accounting/od/debt_to_penny?sort=-record_date&page[size]=2',
'avg_rates':F+'v2/accounting/od/avg_interest_rates?sort=-record_date&page[size]=18',
'int_exp':F+'v2/accounting/od/interest_expense?sort=-record_date&page[size]=4',
'mts1':F+'v1/accounting/mts/mts_table_1?sort=-record_date&page[size]=30',
'mts9':F+'v1/accounting/mts/mts_table_9?sort=-record_date&page[size]=40',
'cash':F+'v1/accounting/dts/operating_cash_balance?sort=-record_date&page[size]=5',
'mspd1':F+'v1/debt/mspd/mspd_table_1?sort=-record_date&page[size]=14',
'mspd3':F+'v1/debt/mspd/mspd_table_3_market?sort=-record_date&page[size]=3',
'tic5':'https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table5.txt',
'mfh':'https://ticdata.treasury.gov/Publish/mfh.txt',
'fred_multi':'https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCSL',
'ff_cal':'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
'cnn_fg':'https://production.dataviz.cnn.io/index/fearandgreed/graphdata',
'nasdaq_earn':'https://api.nasdaq.com/api/calendar/earnings?date=2027-01-28',
'sec_facts':'https://data.sec.gov/api/xbrl/companyconcept/CIK0001045810/us-gaap/NetIncomeLoss.json',
'tdcc':'https://opendata.tdcc.com.tw/getOD.ashx?id=1-5',
'taifex_inst':'https://openapi.taifex.com.tw/v1/MarketDataOfMajorInstitutionalTradersDetailsOfFuturesContractsBytheDate',
'taifex_pcr':'https://openapi.taifex.com.tw/v1/PutCallRatio',
'fed_rss':'https://www.federalreserve.gov/feeds/press_all.xml',
'wh_rss':'https://www.whitehouse.gov/presidential-actions/feed/',
'cbo_rss':'https://www.cbo.gov/publications/all/rss.xml',
'treas_rss':'https://home.treasury.gov/news/press-releases/feed',
'gn_trump':gn('川普 美債'),'gn_debt':gn('美國 國債 利息 赤字'),'gn_ceiling':gn('美國 債務上限 OR 政府關門'),'gn_rating':gn('美國 信用評等 穆迪 OR 惠譽 OR 標普 國債'),'gn_foreign':gn('中國 日本 減持美債'),'gn_fed':gn('聯準會 降息 OR 升息 主席'),'gn_en1':gn('Trump Treasury yields','en-US','US','US:en'),'gn_en2':gn('US national debt interest costs deficit','en-US','US','US:en'),
}
for k in 't187ap04_L t187ap05_L t187ap14_L t187ap03_L t187ap06_L_ci t187ap07_L_ci t187ap38_L t187ap17_L'.split():U['tw_'+k]=T+'opendata/'+k
for k in 'exchangeReport/TWT48U_ALL announcement/punish announcement/notetrans exchangeReport/MI_MARGN exchangeReport/MI_INDEX exchangeReport/FMTQIK fund/MI_QFIIS_sort_20 fund/MI_QFIIS_cat exchangeReport/STOCK_DAY_AVG_ALL news/newsList'.split():U['tw_'+k.replace('/','_')]=T+k
for k in 'mopsfin_t187ap04_O mopsfin_t187ap05_O mopsfin_t187ap14_O mopsfin_t187ap03_O mopsfin_t187ap06_O_ci mopsfin_t187ap07_O_ci tpex_3insti_daily_trading tpex_exright_prepost tpex_disposal_information tpex_trading_warning_information tpex_mainboard_margin_balance tpex_3insti_summary'.split():U['tp_'+k]=P+k
for ds,i in [('TaiwanStockBalanceSheet','2330'),('TaiwanStockCashFlowsStatement','2330'),('TaiwanStockFinancialStatements','2330'),('TaiwanStockShareholding','2330'),('TaiwanStockHoldingSharesPer','2330'),('TaiwanStockDividend','2330')]:U['fm_'+ds]=fm(ds,i,'2026-06-01')
for ds in 'TaiwanStockTotalInstitutionalInvestors TaiwanStockTotalMarginPurchaseShortSale CnnFearGreedIndex TaiwanBusinessIndicator'.split():U['fm_'+ds]=fm(ds,'','2026-12-15' if 'Business' not in ds else '2026-01-01')
U['fm_TaiwanFuturesInstitutionalInvestors']=fm('TaiwanFuturesInstitutionalInvestors','TX','2026-12-20')
def one(kv):
    k,u=kv;u=u.replace('[','%5B').replace(']','%5D').replace(' ','%20');t=time.time()
    try:
        h={'User-Agent':UA,'Accept':'*/*','Accept-Language':'en-US,en;q=0.9'}
        if 'sec.gov' in u:h['User-Agent']='personal research dashboard 192331613+Audrey232323@users.noreply.github.com'
        r=urllib.request.urlopen(urllib.request.Request(u,headers=h),timeout=60,context=CTX);b=r.read();s=b.decode('utf-8-sig','replace')
        o={'ok':1,'kb':len(b)//1024,'s':round(time.time()-t,1)}
        try:
            j=json.loads(s);d=j
            if isinstance(j,dict):
                o['keys']=list(j)[:12];d=j.get('data') if isinstance(j.get('data'),list) else next((v for v in j.values() if isinstance(v,list)),j)
            if isinstance(d,list):o['n']=len(d);o['first']=d[:2];o['last']=d[-1:]
            else:o['head']=s[:700]
            if k in('mts1','mts9','mspd1','avg_rates','ff_cal'):o['all']=d if len(json.dumps(d))<16000 else d[:12]
        except ValueError:
            if '<item>' in s or '<entry>' in s:o['items']=len(re.findall('<item>|<entry>',s));o['titles']=re.findall(r'<title>(.*?)</title>',s,re.S)[1:7]
            else:o['head']=s[:1200]
        return k,o
    except Exception as e:return k,{'ok':0,'err':'%s'%e,'s':round(time.time()-t,1)}
with ThreadPoolExecutor(5) as ex:R=dict(ex.map(one,U.items()))
FR='DFF DFEDTARU CPIAUCSL CPILFESL PCEPILFE UNRATE PAYEMS ICSA GFDEGDQ188S A091RC1Q027SBEA W006RC1Q027SBEA FGRECPT BAMLH0A0HYM2 BAMLC0A0CM WALCL RRPONTSYD T10YIE T5YIFR SAHMREALTIME UMCSENT FDHBFIN THREEFYTP10 NFCI GFDEBTN GDP M2SL INDPRO RSAFS HOUST MORTGAGE30US JTSJOL'.split()
def fr(i):
    try:
        b=urllib.request.urlopen(urllib.request.Request('https://fred.stlouisfed.org/graph/fredgraph.csv?id='+i,headers={'User-Agent':UA}),timeout=40,context=CTX).read().decode();L=b.strip().split('\n');return i,[len(L),L[0],L[1],L[-2],L[-1]]
    except Exception as e:return i,str(e)
with ThreadPoolExecutor(3) as ex:R['fred']=dict(ex.map(fr,FR))
json.dump(R,open('out.json','w'),ensure_ascii=False,indent=1)
