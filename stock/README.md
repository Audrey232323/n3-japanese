# 看盤台

手機直接開：https://audrey232323.github.io/n3-japanese/stock/

- 網頁檔在這個資料夾；`tools/update.py` 由 `.github/workflows/stock.yml` 定時執行，把行情寫到 `stock-data` 分支。
- `core.js` 是指標、評分與回測，`calc.js` 是償債、資產配置與財報計算，`pro.js`、`pro2.js` 是進階頁面。
- 資料來源：證交所、櫃買中心、期交所、集保結算所、Yahoo Finance、FinMind、美國財政部、勞工統計局、紐約聯準會、聯準會、白宮、國會預算處、世界銀行、CNN、Forex Factory、Google 新聞。多數免費來源只允許個人、非商業使用。僅供個人研究，不是投資建議。
- 收錄的股票清單在 `core.js` 的 `POOL`。不在清單內的台股，開啟時會直接向 FinMind 查詢。
- 自選股、庫存、警示與筆記只存在使用者自己的瀏覽器，不會上傳。
