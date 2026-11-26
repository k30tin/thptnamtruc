'use strict';
// GIÁM SÁT MÁY CHỦ: bật server.js và tự bật lại khi (1) có tệp máy chủ được cập nhật, (2) máy chủ gặp sự cố rồi dừng.
// Nhờ vậy cập nhật phần mềm không phải đóng/mở lại cửa sổ đen. Chỉ cần để cửa sổ này chạy.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const GOC = __dirname;
let con = null; let dangTat = false; let batLuc = 0; let nhanh = 0; let hen = null; let lanDau = true;
const gio = () => new Date().toLocaleTimeString('vi-VN');

function bat() {
  const env = { ...process.env };
  if (!lanDau) env.KHONG_SAO_LUU = '1'; // bật lại do cập nhật: không tạo thêm bản sao lưu mỗi lần
  lanDau = false; batLuc = Date.now();
  con = spawn(process.execPath, ['server.js'], { cwd: GOC, stdio: 'inherit', env });
  con.on('exit', (ma) => {
    con = null; if (dangTat) return;
    nhanh = Date.now() - batLuc < 8000 ? nhanh + 1 : 0; // dừng ngay sau khi bật = lỗi nặng: chờ lâu dần để khỏi quay vòng
    const cho = nhanh ? Math.min(30000, 1500 * 2 ** nhanh) : 600;
    console.log(`\n[${gio()}] [giám sát] máy chủ đã dừng (mã ${ma}), tự bật lại sau ${Math.round(cho / 100) / 10} giây…`);
    hen = setTimeout(bat, cho);
  });
}

function khoiDongLai(lyDo) {
  clearTimeout(khoiDongLai.h);
  khoiDongLai.h = setTimeout(() => { // gom nhiều tệp đổi cùng lúc thành một lần khởi động lại
    console.log(`\n[${gio()}] [giám sát] phát hiện cập nhật máy chủ (${lyDo}), đang khởi động lại…`);
    nhanh = 0;
    if (con) con.kill(); else { clearTimeout(hen); bat(); }
  }, 1200);
}

function theoDoi(thuMuc) {
  try {
    fs.watch(thuMuc, { recursive: true }, (loai, ten) => { if (ten && /\.(js|json|cjs|mjs)$/i.test(String(ten))) khoiDongLai(String(ten)); });
  } catch (e) { console.log('[giám sát] không theo dõi được', thuMuc, e.message); }
}
theoDoi(path.join(GOC, 'server'));
for (const f of ['server.js', 'package.json']) { try { fs.watch(path.join(GOC, f), () => khoiDongLai(f)); } catch { /* bỏ qua */ } }

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { dangTat = true; if (con) con.kill(); process.exit(0); });
process.on('exit', () => { dangTat = true; if (con) con.kill(); });
console.log(`[${gio()}] [giám sát] bật máy chủ; sẽ tự khởi động lại khi có cập nhật. Cứ để cửa sổ này chạy.`);
bat();
