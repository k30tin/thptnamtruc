'use strict';
// Lớp truy cập CSDL SQLite (node:sqlite có sẵn trong Node 22+, không cần cài thêm gì).
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'du-lieu', 'thi-dua.sqlite');
fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });

const sqlite = new DatabaseSync(DB_FILE);
sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

const db = {
  file: DB_FILE,
  raw: sqlite,
  all: (sql, ...p) => sqlite.prepare(sql).all(...p),
  get: (sql, ...p) => sqlite.prepare(sql).get(...p),
  run: (sql, ...p) => sqlite.prepare(sql).run(...p),
  exec: (sql) => sqlite.exec(sql),
  tx(fn) {
    sqlite.exec('BEGIN');
    try { const r = fn(); sqlite.exec('COMMIT'); return r; }
    catch (e) { sqlite.exec('ROLLBACK'); throw e; }
  },
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS cau_hinh (khoa TEXT PRIMARY KEY, gia_tri TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS nguoi_dung (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ten_dang_nhap TEXT NOT NULL UNIQUE, mat_khau TEXT NOT NULL,
  ho_ten TEXT NOT NULL, vai_tro TEXT NOT NULL CHECK (vai_tro IN ('admin','bgh','bch','gvcn')),
  lop_id TEXT, hoat_dong INTEGER NOT NULL DEFAULT 1, doi_mat_khau INTEGER NOT NULL DEFAULT 1,
  tao_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS phien (ma TEXT PRIMARY KEY, nguoi_dung_id INTEGER NOT NULL, het_han INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS lop (
  id TEXT PRIMARY KEY, khoi INTEGER NOT NULL, ten TEXT NOT NULL, nhom TEXT NOT NULL DEFAULT '',
  lop_chon INTEGER NOT NULL DEFAULT 0, gvcn TEXT NOT NULL DEFAULT '', si_so INTEGER NOT NULL DEFAULT 0,
  thu_tu INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS tuan (
  id INTEGER PRIMARY KEY AUTOINCREMENT, so_tuan INTEGER NOT NULL UNIQUE, hoc_ky INTEGER NOT NULL CHECK (hoc_ky IN (1,2)),
  tu_ngay TEXT NOT NULL, den_ngay TEXT NOT NULL, lop_truc TEXT, tinh_diem INTEGER NOT NULL DEFAULT 1,
  che_do TEXT NOT NULL DEFAULT 'thuong', cong_bo INTEGER NOT NULL DEFAULT 0, khoa INTEGER NOT NULL DEFAULT 0, ghi_chu TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS danh_muc_loi (
  ma TEXT PRIMARY KEY, nhom TEXT NOT NULL, ten TEXT NOT NULL, diem REAL NOT NULL DEFAULT 0,
  don_vi TEXT NOT NULL DEFAULT 'hs', kieu TEXT NOT NULL DEFAULT 'don', tham_so TEXT, ghi_chu TEXT DEFAULT '',
  muc_do INTEGER NOT NULL DEFAULT 1, ky_luat INTEGER NOT NULL DEFAULT 0, dien_thoai INTEGER NOT NULL DEFAULT 0,
  phap_luat INTEGER NOT NULL DEFAULT 0, thu_tu INTEGER NOT NULL DEFAULT 0, hoat_dong INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS ghi_nhan (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tuan_id INTEGER NOT NULL, lop_id TEXT NOT NULL, ma_loi TEXT NOT NULL,
  so_luong REAL NOT NULL DEFAULT 1, hs_ma TEXT, ngay TEXT NOT NULL, ghi_chu TEXT DEFAULT '',
  nguoi_ghi INTEGER, tao_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')), da_xoa INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS ix_gn_tuan ON ghi_nhan(tuan_id, lop_id, da_xoa);
CREATE INDEX IF NOT EXISTS ix_gn_hs ON ghi_nhan(hs_ma, da_xoa);
CREATE TABLE IF NOT EXISTS hoc_tap_tuan (
  tuan_id INTEGER NOT NULL, lop_id TEXT NOT NULL, tong_gio REAL NOT NULL DEFAULT 0,
  gio_tot REAL NOT NULL DEFAULT 0, gio_kha REAL NOT NULL DEFAULT 0, gio_tb REAL NOT NULL DEFAULT 0, gio_yeu REAL NOT NULL DEFAULT 0,
  nop_so_dung_han INTEGER NOT NULL DEFAULT 1, ke_khai_sai INTEGER NOT NULL DEFAULT 0, ghi_chu TEXT DEFAULT '',
  PRIMARY KEY (tuan_id, lop_id));
CREATE TABLE IF NOT EXISTS ghi_de_tuan (
  tuan_id INTEGER NOT NULL, lop_id TEXT NOT NULL, nenep REAL, hoctap REAL, ly_do TEXT DEFAULT '',
  PRIMARY KEY (tuan_id, lop_id));
CREATE TABLE IF NOT EXISTS ve_sinh (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tuan_id INTEGER NOT NULL, lop_id TEXT NOT NULL, ngay TEXT NOT NULL,
  noi_dung TEXT NOT NULL, diem_tru REAL NOT NULL DEFAULT 1, ghi_nhan_id INTEGER, nguoi_kt TEXT DEFAULT '',
  nguoi_ghi INTEGER, tao_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')), da_xoa INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS lao_dong (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ngay TEXT NOT NULL, hoc_ky INTEGER NOT NULL, lop_id TEXT NOT NULL,
  noi_dung TEXT NOT NULL, dung_cu TEXT DEFAULT '', phu_trach TEXT DEFAULT '', ket_qua TEXT NOT NULL DEFAULT 'chua',
  ghi_chu TEXT DEFAULT '', da_xoa INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS hoat_dong (
  id INTEGER PRIMARY KEY AUTOINCREMENT, hoc_ky INTEGER NOT NULL, lop_id TEXT NOT NULL, noi_dung TEXT NOT NULL,
  ket_qua TEXT NOT NULL DEFAULT 'tham_gia', ghi_chu TEXT DEFAULT '', nguoi_ghi INTEGER,
  tao_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')), da_xoa INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS tieu_chi_gvcn (
  ma TEXT PRIMARY KEY, muc TEXT NOT NULL, ten TEXT NOT NULL, diem REAL NOT NULL, theo_doi TEXT NOT NULL,
  cam_quy_doi INTEGER NOT NULL DEFAULT 0, tu_dong INTEGER NOT NULL DEFAULT 0, thu_tu INTEGER NOT NULL DEFAULT 0, hoat_dong INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS gvcn_ghi (
  id INTEGER PRIMARY KEY AUTOINCREMENT, hoc_ky INTEGER NOT NULL, lop_id TEXT NOT NULL, ma_tieu_chi TEXT NOT NULL,
  so_lan REAL NOT NULL DEFAULT 1, ngay TEXT NOT NULL, ghi_chu TEXT DEFAULT '', nguoi_ghi INTEGER,
  tao_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')), da_xoa INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS ket_qua_hk (
  hoc_ky INTEGER NOT NULL, lop_id TEXT NOT NULL, cong_tac_doan TEXT NOT NULL DEFAULT '', tl_hk_tot REAL, tl_hk_cd REAL,
  tl_hl_tot_kha REAL, hs_ky_luat_them INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (hoc_ky, lop_id));
CREATE TABLE IF NOT EXISTS chat_luong (loai TEXT NOT NULL, lop_id TEXT NOT NULL, diem_tb REAL, PRIMARY KEY (loai, lop_id));
-- điểm TB từng MÔN của từng lớp theo mốc (moc/hk1/hk2); điểm TB lớp = trung bình các môn có điểm (1.52.0)
CREATE TABLE IF NOT EXISTS diem_mon (loai TEXT NOT NULL, lop_id TEXT NOT NULL, mon TEXT NOT NULL, diem REAL NOT NULL, PRIMARY KEY (loai, lop_id, mon));
CREATE TABLE IF NOT EXISTS hs (
  ma TEXT PRIMARY KEY, lop_id TEXT NOT NULL, ho_ten TEXT NOT NULL DEFAULT '', pin TEXT, hoat_dong INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS ix_hs_lop ON hs(lop_id);
CREATE TABLE IF NOT EXISTS khieu_nai (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tuan_id INTEGER, lop_id TEXT NOT NULL, ghi_nhan_id INTEGER, noi_dung TEXT NOT NULL,
  nguoi_gui TEXT NOT NULL DEFAULT '', gui_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  trang_thai TEXT NOT NULL DEFAULT 'moi', tra_loi TEXT DEFAULT '', xu_ly_boi TEXT DEFAULT '', xu_ly_luc TEXT);
CREATE TABLE IF NOT EXISTS thong_bao (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tieu_de TEXT NOT NULL, noi_dung TEXT NOT NULL DEFAULT '', ghim INTEGER NOT NULL DEFAULT 0,
  luc TEXT NOT NULL DEFAULT (datetime('now','localtime')), nguoi TEXT DEFAULT '', da_xoa INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS tai_lieu_anh (
  id INTEGER PRIMARY KEY AUTOINCREMENT, loai TEXT NOT NULL CHECK (loai IN ('hoi_thi','ve_sinh','lao_dong')),
  mime TEXT NOT NULL, du_lieu BLOB NOT NULL, trang_thai TEXT NOT NULL DEFAULT 'nhap', ban_nhap TEXT, canh_bao TEXT DEFAULT '',
  tao_boi INTEGER, tao_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS lan_kiem_tra (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ngay TEXT NOT NULL, buoi TEXT NOT NULL DEFAULT '', nguoi_kt TEXT NOT NULL DEFAULT '',
  anh_id INTEGER, ghi_chu TEXT NOT NULL DEFAULT '', tao_boi INTEGER, tao_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')), da_xoa INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS nhat_ky (
  id INTEGER PRIMARY KEY AUTOINCREMENT, luc TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  nguoi_dung_id INTEGER, ten TEXT DEFAULT '', hanh_dong TEXT NOT NULL, doi_tuong TEXT DEFAULT '', chi_tiet TEXT DEFAULT '');
`;

db.exec(SCHEMA);

// Thêm cột cho CSDL đã có từ bản trước (CREATE IF NOT EXISTS không tự thêm cột).
function themCot(bang, cot, kieu) {
  if (!db.all(`PRAGMA table_info(${bang})`).some((c) => c.name === cot)) db.exec(`ALTER TABLE ${bang} ADD COLUMN ${cot} ${kieu}`);
}
for (const b of ['hoat_dong', 've_sinh', 'lao_dong']) themCot(b, 'anh_id', 'INTEGER');
db.exec(`CREATE TABLE IF NOT EXISTS anh_nen_nep (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tuan_id INTEGER NOT NULL, mime TEXT NOT NULL, du_lieu BLOB NOT NULL, ban_nhap TEXT, canh_bao TEXT DEFAULT '',
  tao_boi INTEGER, tao_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')), da_xoa INTEGER NOT NULL DEFAULT 0)`);
themCot('anh_nen_nep', 'khoi', 'INTEGER'); // ảnh của khối nào (10/11/12) để đối chiếu khi nhập theo danh sách (1.48.3)
themCot('ghi_nhan', 'anh_nn_id', 'INTEGER'); // dòng ghi nhận sinh ra từ một ảnh bảng tổng hợp nề nếp (để hoàn tác cả lô)
// sổ học sinh vi phạm quy chế thi / thái độ sai trong kỳ thi chung theo từng kỳ thi (1.53.0); trừ vào tổng điểm học kỳ
db.exec(`CREATE TABLE IF NOT EXISTS vi_pham_thi (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ky_thi TEXT NOT NULL, lop_id TEXT NOT NULL, hs_ma TEXT, ho_ten TEXT NOT NULL, loai TEXT NOT NULL DEFAULT 'quy_che',
  noi_dung TEXT NOT NULL DEFAULT '', tao_boi INTEGER, tao_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')), da_xoa INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS anh_vi_pham_thi (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ky_thi TEXT NOT NULL, mime TEXT NOT NULL, du_lieu BLOB NOT NULL, ghi_chu TEXT NOT NULL DEFAULT '',
  tao_boi INTEGER, tao_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')), da_xoa INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS ix_vpt_ky ON vi_pham_thi(ky_thi, da_xoa);`);
themCot('ghi_nhan', 'ngay_chua_ro', 'INTEGER NOT NULL DEFAULT 0'); // 1 = bảng tổng hợp không ghi rõ ngày: ngày lưu tạm là ngày đầu tuần, KHÔNG hiển thị (1.50.1)
themCot('lop', 'mon', "TEXT NOT NULL DEFAULT ''"); // môn GVCN đang dạy
themCot('ve_sinh', 'lan_id', 'INTEGER');
themCot('nguoi_dung', 'nhiem_vu', "TEXT NOT NULL DEFAULT ''"); // nhiệm vụ được giao (1.23.0): 'duyet' (duyệt thi đua tuần), 'ldvs_cl' (nhập lao động – vệ sinh, chất lượng thi); cách nhau bằng dấu phẩy // mỗi biên bản = một lần kiểm tra (một ngày có thể kiểm tra nhiều lần)

module.exports = db;
