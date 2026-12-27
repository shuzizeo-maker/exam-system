# 出題與審題系統

給老師使用的 AI 出題、審題與 Word 考卷工具。單一網頁，沒有伺服器與帳號。

- 每位老師使用自己的 Gemini API 金鑰，金鑰只存在自己的瀏覽器。
- 審題結果僅供參考，使用前請老師親自確認。
- 請勿上傳學生個資。

## 修改與發布

需要 Node.js 22 以上。`index.html` 由程式產生，請修改 `src/` 後重新建置。

```bash
npm install
npm test
npm run build
```

將更新後的 `index.html` 推送到 `main`，GitHub Pages 就會更新。設計說明見 `docs/`。

## 國小注音

國小（英語除外）可選「全部標注音」「只標難字」「不加注音」。直接列印或存 PDF 不需安裝字型；Word 檔需先安裝 `fonts/BpmfZihiKaiStd-Regular.ttf`。資料與字型授權見 [NOTICE.md](NOTICE.md)。

## 英語聽力

科目選「英語」後可加入「聽力題」。音檔使用 Gemini 語音模型，按下「產生音檔」才會使用額度；完成的音檔存在該瀏覽器，請下載 WAV 保存。

## 題庫抽題與使用說明

「題庫抽題」不需要 API 金鑰。給老師看的說明在 [guide.html](guide.html)。
