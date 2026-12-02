'use strict';
// Tạo CSDL DEMO (dữ liệu giả hoàn toàn) để thầy cô dùng thử. Không đụng tới dữ liệu thật.
// Chạy: node tools/du-lieu-mau.js   (hoặc bấm chay-demo.bat)
const path = require('node:path');
process.env.DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'du-lieu', 'demo.sqlite');
const fs = require('node:fs');
if (fs.existsSync(process.env.DB_FILE)) for (const s of ['', '-wal', '-shm']) fs.rmSync(process.env.DB_FILE + s, { force: true });
const db = require('../server/db');
const { seed } = require('../server/seed');
const A = require('../server/auth');

seed();
let x = 12345; const rnd = () => (x = (x * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = (a) => a[Math.floor(rnd() * a.length)];

const mk = A.bamMatKhau('Demo12345');
const them = (u, ten, vt, lop) => db.run('INSERT INTO nguoi_dung (ten_dang_nhap,mat_khau,ho_ten,vai_tro,lop_id,doi_mat_khau) VALUES (?,?,?,?,?,0)', u, mk, ten, vt, lop || null);
them('admin', 'Quản trị viên (demo)', 'admin'); them('bch1', 'Uỷ viên BCH Đoàn (demo)', 'bch'); them('bgh1', 'Ban giám hiệu (demo)', 'bgh');
for (const l of db.all('SELECT id FROM lop')) { them(`gvcn${l.id.toLowerCase()}`, `GVCN lớp ${l.id} (demo)`, 'gvcn', l.id); db.run('UPDATE lop SET gvcn = ? WHERE id = ?', `GVCN lớp ${l.id} (demo)`, l.id); }
for (const id of ['11A1', '11A2', '11A3', '11A4', '11A5', '11A6', '12A1', '12A2', '12A3', '12A4', '12A5', '12A6', '10A1', '10A2', '10A3']) db.run("UPDATE lop SET nhom = 'A' WHERE id = ?", id);
db.run("UPDATE lop SET nhom = 'B' WHERE nhom = ''");

// 30 tuần, bắt đầu 2026-09-07 (thứ Hai), 18 tuần HK I
const lops = db.all('SELECT * FROM lop ORDER BY thu_tu');
const d0 = new Date('2026-09-07T00:00:00');
const f = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
for (let i = 0; i < 30; i++) {
  const t = new Date(d0); t.setDate(d0.getDate() + i * 7); const c = new Date(t); c.setDate(t.getDate() + 6);
  db.run('INSERT INTO tuan (so_tuan,hoc_ky,tu_ngay,den_ngay,lop_truc,cong_bo,khoa) VALUES (?,?,?,?,?,?,?)', i + 1, i < 18 ? 1 : 2, f(t), f(c), lops[i % 33].id, i < 8 ? 1 : 0, i < 6 ? 1 : 0);
}
// Học sinh giả: 6 em/lớp, mã tra cứu demo 123456
const pin = A.bamMatKhau('123456');
for (const l of lops) for (let i = 1; i <= 6; i++) db.run('INSERT INTO hs (ma,lop_id,ho_ten,pin) VALUES (?,?,?,?)', `${l.id}-${String(i).padStart(2, '0')}`, l.id, '', pin);
db.run('UPDATE lop SET si_so = 6');

const loiHs = db.all("SELECT ma FROM danh_muc_loi WHERE nhom='nenep_tru' AND don_vi='hs' AND ma IN ('MUON_KP','MUON_CP','TRANG_PHUC','NGHI_KP','DI_XE_SAN','THAI_DO')").map((r) => r.ma);
const loiLop = ['TRUC_NHAT', 'KE_BAN_GHE', 'KHONG_TAT_DIEN', 'LOP_VAO_MUON'];
const ht = ['BO_GIO', 'DIEN_THOAI', 'DIEM_KEM', 'THAI_DO_KT'];
const tuans = db.all('SELECT * FROM tuan WHERE so_tuan <= 8');
for (const t of tuans) for (const l of lops) {
  const base = (l.id.charCodeAt(2) + l.khoi) % 5; // mỗi lớp một "tính cách"
  const nLoi = Math.floor(rnd() * (base + 3));
  for (let k = 0; k < nLoi; k++) {
    const ngay = f(new Date(new Date(t.tu_ngay + 'T00:00:00').getTime() + Math.floor(rnd() * 5) * 86400e3));
    if (rnd() < 0.2) db.run('INSERT INTO ghi_nhan (tuan_id,lop_id,ma_loi,so_luong,ngay) VALUES (?,?,?,?,?)', t.id, l.id, pick(loiLop), 1, ngay);
    else db.run('INSERT INTO ghi_nhan (tuan_id,lop_id,ma_loi,so_luong,hs_ma,ngay) VALUES (?,?,?,?,?,?)', t.id, l.id, pick(loiHs), 1, `${l.id}-0${1 + Math.floor(rnd() * 6)}`, ngay);
  }
  if (rnd() < 0.3) db.run('INSERT INTO ghi_nhan (tuan_id,lop_id,ma_loi,so_luong,ngay) VALUES (?,?,?,?,?)', t.id, l.id, pick(ht), 1 + Math.floor(rnd() * 3), t.tu_ngay);
  if (rnd() < 0.5) db.run("INSERT INTO ghi_nhan (tuan_id,lop_id,ma_loi,so_luong,ngay) VALUES (?,?,'DIEM_10',?,?)", t.id, l.id, 1 + Math.floor(rnd() * 8), t.tu_ngay);
  const tong = 30 + Math.floor(rnd() * 6); const tot = Math.floor(rnd() * 18) + 8; const kha = Math.min(tong - tot, Math.floor(rnd() * 12)); const tb = Math.min(tong - tot - kha, Math.floor(rnd() * 4));
  db.run('INSERT INTO hoc_tap_tuan (tuan_id,lop_id,tong_gio,gio_tot,gio_kha,gio_tb,gio_yeu) VALUES (?,?,?,?,?,?,0)', t.id, l.id, tong, tot, kha, tb);
  if (rnd() < 0.12) db.run('INSERT INTO ve_sinh (tuan_id,lop_id,ngay,noi_dung,diem_tru) VALUES (?,?,?,?,1)', t.id, l.id, t.tu_ngay, 'Không vệ sinh lớp, không đổ rác');
}
// Hội thi, chất lượng thi (giả)
const kqs = ['nhat', 'nhi', 'ba', 'kk', 'tren_tb', 'tham_gia', 'tham_gia'];
for (const l of lops) {
  db.run('INSERT INTO hoat_dong (hoc_ky,lop_id,noi_dung,ket_qua) VALUES (1,?,?,?)', l.id, 'Hội thi phòng chống ma tuý (demo)', pick(kqs));
  const moc = 5 + rnd() * 2.5; db.run("INSERT INTO chat_luong VALUES ('moc',?,?)", l.id, +moc.toFixed(2)); db.run("INSERT INTO chat_luong VALUES ('hk1',?,?)", l.id, +(moc + (rnd() - 0.4)).toFixed(2));
  db.run('INSERT INTO ket_qua_hk VALUES (1,?,?,?,?,?,0)', l.id, rnd() < 0.8 ? 'A' : 'B', +(88 + rnd() * 12).toFixed(1), 0, +(40 + rnd() * 55).toFixed(1));
}
db.run("INSERT INTO thong_bao (tieu_de, noi_dung, ghim, nguoi) VALUES ('Đây là bản DEMO với dữ liệu giả', 'Mọi số liệu trong bản này là dữ liệu mẫu để thầy cô làm quen. Tài khoản demo: admin, bch1, bgh1, gvcn10a1… mật khẩu Demo12345. Học sinh tra cứu thử: Mã 10A1-01, mã tra cứu 123456.', 1, 'Hệ thống')");
console.log('Đã tạo demo tại', process.env.DB_FILE);
