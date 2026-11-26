'use strict';
// ĐIỂM KHỞI CHẠY: node server.js  (hoặc bấm chay-web.bat)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const db = require('./server/db');
const { seed } = require('./server/seed');
const A = require('./server/auth');
const { taoRouter, taoMayChu, mayChuChuyenHuong } = require('./server/http');
const { layChungChi, THU_MUC } = require('./server/chungchi');

const PORT = Number(process.env.PORT) || 3000;
const router = taoRouter();

// Mỗi module nghiệp vụ là một tệp riêng, tự đăng ký các đường dẫn API của mình.
const MODULES = ['taikhoan', 'danhmuc', 'tuan', 'nhaplieu', 'baocaolop', 'hosolop', 'hoithi', 'laodongvs', 'gvcnds', 'anh', 'nennep', 'tonghop', 'hocsinh', 'khieunai', 'congkhai', 'hethong'];
for (const m of MODULES) require(`./server/modules/${m}`).register(router);

// Lần chạy đầu: nạp tiêu chí từ QĐ 174 và tạo tài khoản quản trị với mật khẩu ngẫu nhiên.
const moi = seed();
if (db.get("SELECT COUNT(*) n FROM nguoi_dung WHERE vai_tro = 'admin'").n === 0) {
  const mk = A.taoMatKhauNgauNhien(10);
  db.run('INSERT INTO nguoi_dung (ten_dang_nhap, mat_khau, ho_ten, vai_tro) VALUES (?,?,?,?)', 'admin', A.bamMatKhau(mk), 'Quản trị viên', 'admin');
  const f = path.join(path.dirname(db.file), 'TAI-KHOAN-ADMIN-LAN-DAU.txt');
  fs.writeFileSync(f, `Tài khoản quản trị lần đầu\r\nTên đăng nhập: admin\r\nMật khẩu: ${mk}\r\n\r\nĐăng nhập xong hệ thống sẽ yêu cầu đổi mật khẩu. Đổi xong hãy XOÁ file này.\r\n`, 'utf8');
  console.log(`\n>>> Đã tạo tài khoản admin. Mật khẩu lần đầu nằm trong file: ${f}\n`);
}
if (moi) console.log('>>> Đã nạp 33 lớp, danh mục lỗi và tiêu chí GVCN theo QĐ 174/QĐ-THPT NT.');

// HTTPS (mã hoá đường truyền) nếu có chứng chỉ; cổng HTTP cũ chỉ chuyển người dùng sang HTTPS.
const tls = layChungChi();
A.dungHttps.bat = !!tls;
const srv = taoMayChu({ router, publicDir: path.join(__dirname, 'public'), xacThuc: A.xacThuc, tls });
const CONG_HTTPS = Number(process.env.HTTPS_PORT) || 3443;
const dsIp = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
if (tls) {
  srv.listen(CONG_HTTPS, '0.0.0.0', () => {
    console.log(`THI ĐUA NỀ NẾP – đang chạy HTTPS tại https://localhost:${CONG_HTTPS}`);
    for (const ip of dsIp) console.log(`  Các máy trong trường mở: https://${ip}:${CONG_HTTPS}`);
    console.log(`  (Cổng cũ ${PORT} tự chuyển sang HTTPS. Chứng chỉ tự ký: lần đầu trình duyệt sẽ cảnh báo, xem ${THU_MUC})`);
  });
  mayChuChuyenHuong(CONG_HTTPS).listen(PORT, '0.0.0.0');
} else {
  console.warn('!!! CHƯA CÓ HTTPS (không tìm thấy OpenSSL để tạo chứng chỉ) – đang chạy HTTP, dữ liệu đi không mã hoá.');
  srv.listen(PORT, '0.0.0.0', () => {
    console.log(`THI ĐUA NỀ NẾP – đang chạy tại http://localhost:${PORT}`);
    for (const ip of dsIp) console.log(`  Các máy trong trường mở: http://${ip}:${PORT}`);
  });
}

// Sao lưu tự động mỗi ngày (và một lần lúc khởi động).
const { taoBanSaoLuu } = require('./server/modules/hethong');
const sl = () => { try { taoBanSaoLuu(); } catch (e) { console.error('Sao lưu lỗi:', e.message); } };
if (!process.env.KHONG_SAO_LUU) { sl(); setInterval(sl, 24 * 3600e3).unref(); }
