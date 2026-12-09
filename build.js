// src/imposition-calculator.jsx → index.html（GitHub Pages用の単一HTML）
// 使い方：node build.js
const fs = require("fs");
const path = require("path");
const src = fs.readFileSync(path.join(__dirname, "src", "imposition-calculator.jsx"), "utf8").replace(/\r\n/g, "\n");
const body = src
  .replace(/^import \{ useState, useMemo, useRef, useEffect \} from "react";/m, "const { useState, useMemo, useRef, useEffect } = React;")
  .replace(/^export default function App\(\)/m, "function App()");
if (/^import |^export /m.test(body)) { console.error("import/export が残っています。build.js の置換を確認してください"); process.exit(1); }
const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>面付け計算ツール</title>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.2.0/umd/react-dom.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.23.2/babel.min.js"></script>
</head>
<body style="margin:0;padding:0;background:#F8FAFC;">
<div id="root"></div>
<script type="text/babel">
${body}
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, "index.html"), html);
console.log("index.html を書き出しました（" + Buffer.byteLength(html) + " バイト）");
