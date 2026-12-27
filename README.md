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
