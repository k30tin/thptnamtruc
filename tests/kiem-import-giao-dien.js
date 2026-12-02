'use strict';
// KIỂM TRA GIAO DIỆN (1.67.0): mọi câu import trong public/js phải trỏ tới tệp có thật và tên được xuất ra; trang không import trực tiếp trang khác.
// Chạy: node tests/kiem-import-giao-dien.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'public', 'js');
const ds = []; (function quet(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? quet(p) : p.endsWith('.js') && ds.push(p); } })(root);
const xuat = {}; // tep -> Set ten xuat
for (const f of ds) {
  const t = fs.readFileSync(f, 'utf8'); const s = new Set();
  for (const m of t.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z0-9_$]+)/g)) s.add(m[1]);
  for (const m of t.matchAll(/export\s*\{([^}]*)\}(?!\s*from)/g)) m[1].split(',').map((x) => x.trim()).filter(Boolean).forEach((x) => s.add(x.split(/\s+as\s+/).pop()));
  for (const m of t.matchAll(/export\s*\{([^}]*)\}\s*from/g)) m[1].split(',').map((x) => x.trim()).filter(Boolean).forEach((x) => s.add(x.split(/\s+as\s+/).pop()));
  if (/export\s+default/.test(t)) s.add('default');
  xuat[path.resolve(f)] = s;
}
let loi = 0, soImport = 0;
for (const f of ds) {
  const t = fs.readFileSync(f, 'utf8');
  for (const m of t.matchAll(/import\s*\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
    soImport++;
    const tep = path.resolve(path.dirname(f), m[2]);
    if (!fs.existsSync(tep)) { loi++; console.log('THIEU TEP:', path.relative(root, f), '->', m[2]); continue; }
    const ten = m[1].split(',').map((x) => x.trim()).filter(Boolean).map((x) => x.split(/\s+as\s+/)[0]);
    for (const n of ten) if (!xuat[tep] || !xuat[tep].has(n)) { loi++; console.log('THIEU TEN:', path.relative(root, f), 'import', n, 'tu', m[2]); }
  }
}
// trang nao import trang khac (phu thuoc cheo)
const cheo = [];
for (const f of ds.filter((x) => x.includes('pages'))) { const t = fs.readFileSync(f, 'utf8'); for (const m of t.matchAll(/from\s*'\.\/([a-z0-9]+)\.js'/g)) cheo.push(path.basename(f) + ' -> ' + m[1] + '.js'); }
console.log(`Da kiem ${ds.length} tep giao dien, ${soImport} cau import: ${loi ? loi + ' LOI' : 'khong loi'}`);
console.log('Trang import truc tiep trang khac (khong phai tep dung chung _*.js):', cheo.filter((x) => !x.includes('-> _')).join('; ') || 'khong co');

process.exit(loi ? 1 : 0);

