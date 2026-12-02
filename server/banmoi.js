'use strict';
// MÃ BẢN: thay đổi mỗi khi có tệp nào của giao diện (public/) hoặc máy chủ (server/, server.js) được cập nhật.
// Trình duyệt so mã này để tự tải lại trang; tệp giao diện gắn mã này vào địa chỉ nên không bao giờ dính bản cũ trong bộ nhớ đệm.
const fs = require('node:fs');
const path = require('node:path');

const GOC = path.join(__dirname, '..');
let nho = { luc: 0, ma: '0' };

function quet(thuMuc, tong) {
  let ds; try { ds = fs.readdirSync(thuMuc, { withFileTypes: true }); } catch { return; }
  for (const d of ds) {
    if (d.name === 'node_modules' || d.name.startsWith('.')) continue;
    const p = path.join(thuMuc, d.name);
    if (d.isDirectory()) { if (d.name !== 'vendor') quet(p, tong); continue; }
    try { const st = fs.statSync(p); tong.so++; tong.moi = Math.max(tong.moi, Math.round(st.mtimeMs)); tong.dung += st.size; } catch { /* tệp vừa bị xoá */ }
  }
}

function maBan() {
  if (Date.now() - nho.luc < 2000) return nho.ma;
  const tong = { so: 0, moi: 0, dung: 0 };
  quet(path.join(GOC, 'public'), tong); quet(path.join(GOC, 'server'), tong);
  for (const f of ['server.js', 'package.json']) { try { const st = fs.statSync(path.join(GOC, f)); tong.so++; tong.moi = Math.max(tong.moi, Math.round(st.mtimeMs)); tong.dung += st.size; } catch { /* bỏ qua */ } }
  nho = { luc: Date.now(), ma: (tong.moi.toString(36) + tong.so.toString(36) + tong.dung.toString(36)).slice(-14) };
  return nho.ma;
}
module.exports = { maBan };
