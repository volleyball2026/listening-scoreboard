// 이 PC에서 열어보기: node test/serve.js  ->  http://localhost:8765
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root + path.sep) || !T[path.extname(f)] || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': T[path.extname(f)], 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(s); }).listen(8765, '127.0.0.1');
