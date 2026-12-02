'use strict';
// XUẤT MỘT TỆP index.html ĐỘC LẬP (1.68.0): cả giao diện lẫn "máy chủ" (đã nén) nằm trong MỘT tệp, đưa lên bất kỳ host tĩnh miễn phí nào
// (GitHub Pages, Netlify, Cloudflare Pages, Firebase Hosting, InfinityFree…) là chạy. Dữ liệu lưu trong trình duyệt của từng máy.
// Chạy:  node tools/xuat-index-html.js [đường-dẫn-ra]      (mặc định: ban-len-host/index.html)
// Không đụng dữ liệu thật. Bỏ: ảnh .jpg ở gốc, du-lieu/, thư viện đọc chữ Tesseract 12 MB (chức năng đọc chữ từ ảnh cần máy chủ thật).
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const GOC = path.join(__dirname, '..');
const RA = path.resolve(process.argv[2] || path.join(GOC, 'ban-len-host', 'index.html'));
const doc = (p) => fs.readFileSync(path.join(GOC, p), 'utf8');
const phienBan = JSON.parse(doc('package.json')).version;

function duyet(thuMuc, loc, ra = {}) {
  for (const d of fs.readdirSync(path.join(GOC, thuMuc), { withFileTypes: true })) {
    const rel = `${thuMuc}/${d.name}`;
    if (d.isDirectory()) { if (!loc.boThuMuc.includes(d.name)) duyet(rel, loc, ra); } else if (loc.duoi.test(d.name) && !loc.boTep.includes(rel)) ra[rel] = doc(rel);
  }
  return ra;
}

// Đổi mọi đường dẫn tương đối trong import (tĩnh và động) thành địa chỉ ảo app-virt:///… để import map trỏ vào đúng tệp đã gói.
function doiImport(src, rel) {
  const dir = path.posix.dirname('/' + rel);
  return src.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"`])(\.{1,2}\/[^'"`]*)\2/g, (_, dau, q, spec) => {
    const sach = spec.replace(/\?v=.*$/, ''); // bỏ ?v=… (mã bản không cần khi mọi tệp nằm chung một gói)
    return `${dau}${q}app-virt://${path.posix.normalize(dir + '/' + sach)}${q}`;
  });
}

const js = {};
for (const [rel, src] of Object.entries(duyet('public/js', { duoi: /\.js$/, boThuMuc: [], boTep: [] }))) js[rel.replace(/^public/, '')] = doiImport(src, rel.replace(/^public\//, ''));
const tinh = { '/js/mau-chu-so.json': doc('public/js/mau-chu-so.json') };

const may = duyet('server', { duoi: /\.js$/, boThuMuc: ['ocr'], boTep: ['server/chungchi.js', 'server/banmoi.js'] });
may['package.json'] = doc('package.json');

const maBan = `doc-lap-${phienBan}`;
const gói = zlib.gzipSync(Buffer.from(JSON.stringify({ js, tinh, may, maBan }), 'utf8'), { level: 9 }).toString('base64');

let trang = doc('public/index.html');
const css = doc('public/css/app.css');
trang = trang
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${css}\n</style>`)
  .replace(/<script type="module" src="[^"]*"><\/script>/, '')
  .replace(/(<meta name="ban-dung" content=")[^"]*/, `$1${maBan}`)
  .replace('<title>Thi đua nề nếp</title>', '<title>Thi đua nề nếp</title>\n<meta name="generator" content="thi-dua-doc-lap ' + phienBan + '">');
if (!trang.includes('<style>') || /<script type="module"/.test(trang)) throw new Error('Không ghép được trang chính — kiểm tra public/index.html');

const nen = fs.readFileSync(path.join(__dirname, 'doc-lap', 'nen.js'), 'utf8');
const trinhDuyet = fs.readFileSync(path.join(__dirname, 'doc-lap', 'trinh-duyet.js'), 'utf8');
if (/<\/script/i.test(nen + trinhDuyet)) throw new Error('Mã nhúng chứa </script — không nhúng an toàn được');
const chen = `<script id="kho" type="application/octet-stream">${gói}</script>\n<script>\n${nen}\n</script>\n<script>\n${trinhDuyet}\n</script>\n`;
trang = trang.replace('</body>', () => chen + '</body>');

fs.mkdirSync(path.dirname(RA), { recursive: true });
fs.writeFileSync(RA, trang, 'utf8');
const kb = (n) => (n / 1024).toFixed(0) + ' KB';
console.log(`Đã xuất ${RA}\n  Bản ${phienBan} · ${Object.keys(js).length} tệp giao diện + ${Object.keys(may).length} tệp máy chủ · kích thước ${kb(Buffer.byteLength(trang))} (nén gói: ${kb(gói.length)})`);
