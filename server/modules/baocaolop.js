'use strict';
// MODULE LỚP TỰ BÁO CÁO: GVCN giao một (vài) học sinh làm CÁN SỰ NỀ NẾP → cán sự nhập số liệu tuần của lớp + tải ảnh sổ theo dõi / sổ đầu bài
// → BCH Đoàn trường đối chiếu với ảnh, sửa nếu cần rồi DUYỆT (mới ghi vào điểm thi đua) hoặc TRẢ LẠI. Chưa duyệt thì không ảnh hưởng điểm.
// Cán sự không có tài khoản: đăng nhập bằng Mã học sinh + MÃ NHẬP LIỆU (8 ký tự, GVCN cấp, khác mã tra cứu).
const crypto = require('node:crypto');
const db = require('../db');
const A = require('../auth');
const { HttpError } = require('../http');
const { nhanDangAnh, TOI_DA } = require('../anhchung');
const { ghiNhatKy, kiemTraNhapTuan, layTuan, bat, batLop, batSo, batNgay, homNay, chuoi, hanTuan, moTaHan, batNhiemVu, nguoiCoNv } = require('../tienich');
const { layCauHinh, layQuyTac } = require('../engine');
const { phieuHocTap } = require('../phieu');
const TX = require('../trichxuat');
const MAY = require('../ocr/may-doc');

db.exec(`CREATE TABLE IF NOT EXISTS can_su_lop (
  hs_ma TEXT PRIMARY KEY, lop_id TEXT NOT NULL, ma_nhap TEXT NOT NULL, giao_boi INTEGER,
  giao_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS bao_cao_lop (
  id INTEGER PRIMARY KEY AUTOINCREMENT, tuan_id INTEGER NOT NULL, lop_id TEXT NOT NULL, hs_ma TEXT NOT NULL DEFAULT '',
  dong TEXT NOT NULL DEFAULT '[]', gio TEXT, ghi_chu TEXT NOT NULL DEFAULT '', trang_thai TEXT NOT NULL DEFAULT 'nhap',
  ly_do TEXT NOT NULL DEFAULT '', sua_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')), gui_luc TEXT,
  duyet_boi INTEGER, duyet_luc TEXT, gio_cu TEXT, UNIQUE (tuan_id, lop_id));
CREATE TABLE IF NOT EXISTS anh_bao_cao (
  id INTEGER PRIMARY KEY AUTOINCREMENT, bao_cao_id INTEGER NOT NULL, mime TEXT NOT NULL, du_lieu BLOB NOT NULL,
  tao_luc TEXT NOT NULL DEFAULT (datetime('now','localtime')), da_xoa INTEGER NOT NULL DEFAULT 0)`);
// ten = tên tệp ảnh gốc (VD "tuần 1.3.jpg") để biết ảnh nào là trang có ô "Tổng hợp chung" của sổ đầu bài (bản 1.24.0)
if (!db.all('PRAGMA table_info(anh_bao_cao)').some((c) => c.name === 'ten')) db.exec("ALTER TABLE anh_bao_cao ADD COLUMN ten TEXT NOT NULL DEFAULT ''");
if (!db.all('PRAGMA table_info(anh_bao_cao)').some((c) => c.name === 'loai')) db.exec("ALTER TABLE anh_bao_cao ADD COLUMN loai TEXT NOT NULL DEFAULT ''"); // 1.33.0: máy nhận ra ảnh là trang ngày ('so') hay Tổng hợp chung ('tong_hop') theo nội dung, không theo tên tệp
if (!db.all('PRAGMA table_info(ghi_nhan)').some((c) => c.name === 'bao_cao_id')) db.exec('ALTER TABLE ghi_nhan ADD COLUMN bao_cao_id INTEGER');
// chi_truc = 1: lỗi CHỈ lớp trực tuần / BCH ghi (ở Nhập số liệu tuần), cán sự lớp không tự nhập — tránh một lỗi bị ghi hai lần (sếp chốt 05/11/2026)
// (giá trị mặc định đặt một lần trong seed.js → datMacDinhChiTruc)
// Lớp trực tuần KIỂM TRA báo cáo học tập của các lớp (1.23.0): kt_ket_qua 'dung' (khớp ảnh sổ đầu bài) | 'sai' (có sai sót, kèm ghi chú)
for (const [c, k] of [['kt_ket_qua', 'TEXT'], ['kt_ghi_chu', "TEXT NOT NULL DEFAULT ''"], ['kt_boi', "TEXT NOT NULL DEFAULT ''"], ['kt_luc', 'TEXT']]) {
  if (!db.all('PRAGMA table_info(bao_cao_lop)').some((x) => x.name === c)) db.exec(`ALTER TABLE bao_cao_lop ADD COLUMN ${c} ${k}`);
}
if (!db.all('PRAGMA table_info(danh_muc_loi)').some((c) => c.name === 'chi_truc')) db.exec('ALTER TABLE danh_muc_loi ADD COLUMN chi_truc INTEGER NOT NULL DEFAULT 0');

const TOI_DA_CAN_SU = 3; const TOI_DA_ANH = 6; const SO_TUAN_LUI = 2;
const TRANG_THAI = { nhap: 'Đang soạn', cho_duyet: 'Chờ lớp trực duyệt', tra_lai: 'Bị trả lại', da_duyet: 'Đã duyệt' };

// ---- Phiên của cán sự: giữ trong bộ nhớ 3 giờ (máy chủ khởi động lại thì cán sự đăng nhập lại)
const PHIEN = new Map();
setInterval(() => { for (const [k, v] of PHIEN) if (v.het < Date.now()) PHIEN.delete(k); }, 600e3).unref();
function canSu(req, query) {
  const t = String(req.headers['x-can-su'] || query.t || '');
  const p = t && PHIEN.get(t);
  if (!p || p.het < Date.now()) throw new HttpError(401, 'Phiên nhập liệu đã hết, em đăng nhập lại bằng Mã học sinh và mã nhập liệu nhé');
  if (p.thu) return { ...p, nguoi: { id: p.admin_id, ho_ten: `${p.admin_ten} (nhập thử thay lớp)`, ten_dang_nhap: p.admin_ten } };
  if (!db.get('SELECT 1 FROM can_su_lop WHERE hs_ma = ? AND lop_id = ?', p.hs_ma, p.lop_id)) { PHIEN.delete(t); throw new HttpError(403, 'Em không còn được giao nhiệm vụ nhập nề nếp của lớp'); }
  return { ...p, nguoi: { id: null, ho_ten: `Cán sự ${p.hs_ma}`, ten_dang_nhap: p.hs_ma } };
}
const xoaPhienCua = (hsMa) => { for (const [k, v] of PHIEN) if (v.hs_ma === hsMa) PHIEN.delete(k); };

/** Mục học sinh được tự nhập: lỗi/điểm tốt nhập tay (không gồm mục hệ thống tự tính, giờ học, nhiệm vụ lớp trực).
 *  Từ 1.23.0 (sếp chốt 07/11/2026): cán sự các lớp CHỈ nhập HỌC TẬP (sổ đầu bài); nề nếp, việc làm tốt do lớp trực tuần nhập.
 *  tatCa = true (BCH sửa / duyệt): mọi mục, để báo cáo cũ có dòng nề nếp vẫn duyệt được. */
const loiChoCanSu = (tatCa = false) => db.all(`SELECT ma, nhom, ten, diem, don_vi, kieu FROM danh_muc_loi WHERE hoat_dong = 1 AND kieu NOT IN ('tu_dong','gio') AND don_vi != 'nv' ${tatCa ? '' : "AND chi_truc = 0 AND nhom LIKE 'hoctap%'"} ORDER BY nhom, thu_tu`);
/** Hạn của cán sự: trước hạn nhập (17h thứ Sáu). Bị BCH trả lại thì được sửa, gửi lại đến hạn duyệt (21h). Admin nhập thử không bị hạn. */
function kiemHanCanSu(tuan, bc, cs) {
  if (cs.thu) return;
  const han = hanTuan(tuan);
  if (bc && bc.trang_thai === 'tra_lai' && !han.qua_han_duyet) return;
  if (han.qua_han_nhap) throw new HttpError(400, `Đã quá hạn nhập của tuần ${tuan.so_tuan} (${moTaHan(han)}). Cần sửa thì em báo GVCN hoặc BCH Đoàn trường.`);
}
const laLopTruc = (user, tuan) => !!(user && tuan && user.vai_tro === 'gvcn' && tuan.lop_truc && tuan.lop_truc === user.lop_id);
/** Ai được DUYỆT / TRẢ LẠI / SỬA báo cáo học tập (sếp chốt 14/11/2026): LỚP TRỰC TUẦN (GVCN hoặc cán sự lớp trực) duyệt báo cáo của các lớp KHÁC, trước hạn duyệt;
 *  báo cáo của chính lớp trực do BCH Đoàn (đ/c được giao) hoặc quản trị viên duyệt. Admin luôn làm được. */
function batQuyenDuyet(user, tuan, bc) {
  if (user.vai_tro === 'admin') return;
  if (user.vai_tro === 'gvcn') {
    if (!laLopTruc(user, tuan)) throw new HttpError(403, `Chỉ lớp trực tuần ${tuan.so_tuan} (${tuan.lop_truc || 'chưa chọn'}) được duyệt số liệu học tập của tuần này`);
    if (bc.lop_id === user.lop_id) throw new HttpError(403, 'Báo cáo của chính lớp trực do BCH Đoàn duyệt');
    if (tuan.khoa) throw new HttpError(403, 'Tuần này đã khoá số liệu, chỉ quản trị viên được sửa');
    const han = hanTuan(tuan);
    if (han.qua_han_duyet) throw new HttpError(403, `Đã quá hạn duyệt của tuần ${tuan.so_tuan} (${moTaHan(han, 'duyet')}). Cần duyệt thì báo BCH Đoàn trường.`);
    return;
  }
  batNhiemVu(user, 'duyet', ['bch']);
  kiemTraNhapTuan(user, tuan);
}
/** Tuần mà lớp này đang là lớp trực (chưa khoá) — để cán sự lớp trực vào nhập nề nếp, kiểm tra học tập các lớp. */
const tuanTrucCua = (lopId) => db.all('SELECT * FROM tuan WHERE lop_truc = ? AND khoa = 0 AND tu_ngay <= ? ORDER BY so_tuan DESC', lopId, homNay())
  .slice(0, SO_TUAN_LUI + 1).map((t) => ({ id: t.id, so_tuan: t.so_tuan, tu_ngay: t.tu_ngay, den_ngay: t.den_ngay, ...hanTuan(t) }));
/** Tuần cán sự được nhập: đã bắt đầu, chưa khoá, trong vòng 2 tuần gần nhất. Từng DÒNG thì chỉ nhập được ngày đã đến (xem chuanDong). */
function tuanMo(thu = false) {
  const ds = db.all('SELECT id, so_tuan, hoc_ky, tu_ngay, den_ngay FROM tuan WHERE tu_ngay <= ? AND khoa = 0 ORDER BY so_tuan DESC', homNay());
  return (thu ? ds : ds.slice(0, SO_TUAN_LUI + 1)).map((t) => ({ ...t, ...hanTuan(t) })); // admin nhập thử: mọi tuần đã bắt đầu, chưa khoá
}

/** Kiểm tra và chuẩn hoá các dòng ghi nhận (dùng khi cán sự lưu và khi BCH duyệt). */
function chuanDong(tuan, lop, dong, tatCa = false) {
  if (!Array.isArray(dong)) dong = [];
  if (dong.length > 400) throw new HttpError(400, 'Tối đa 400 dòng mỗi tuần');
  const loi = new Map(loiChoCanSu(tatCa).map((l) => [l.ma, l]));
  return dong.map((d, i) => {
    const rule = loi.get(d.ma_loi);
    if (!rule) throw new HttpError(400, `Dòng ${i + 1}: chưa chọn nội dung, hoặc nội dung này do lớp trực tuần / BCH Đoàn ghi (lớp không tự nhập)`);
    const ngay = batNgay(d.ngay, `Ngày ở dòng ${i + 1}`);
    if (ngay < tuan.tu_ngay || ngay > tuan.den_ngay) throw new HttpError(400, `Dòng ${i + 1}: ngày ${ngay.split('-').reverse().join('/')} nằm ngoài tuần ${tuan.so_tuan}`);
    if (!tatCa && ngay > homNay()) throw new HttpError(400, `Dòng ${i + 1}: ngày ${ngay.split('-').reverse().join('/')} chưa đến, đến ngày nào nhập ngày đó.`);
    let stt = Array.isArray(d.stt) ? [...new Set(d.stt.map(Number))] : [];
    if (stt.some((n) => !Number.isInteger(n) || n < 1 || n > 99)) throw new HttpError(400, `Dòng ${i + 1}: số thứ tự học sinh phải là số nguyên từ 1 đến 99`);
    if (rule.don_vi !== 'hs') stt = [];
    // so_lan: số lượt của MỖI học sinh trong dòng (bảng tích theo ngày cho gõ số lượt, VD bị ghi tên SĐB 4 lượt)
    const soLan = stt.length ? Math.round(batSo(d.so_lan ?? 1, `Số lượt ở dòng ${i + 1}`, { min: 1, max: 50 })) : 1;
    const soLuong = stt.length ? stt.length * soLan : batSo(d.so_luong ?? 1, `Số lượng ở dòng ${i + 1}`, { min: 1, max: 100 });
    return { ma_loi: rule.ma, ngay, stt, so_lan: soLan, so_luong: soLuong, ghi_chu: chuoi(d.ghi_chu, 200) };
  });
}
function chuanGio(g) {
  if (!g || g.tong_gio === '' || g.tong_gio == null) return null;
  const o = { tong_gio: batSo(g.tong_gio, 'Tổng số giờ thực học', { min: 0, max: 80 }) };
  for (const [k, t] of [['gio_tot', 'Giờ Tốt'], ['gio_kha', 'Giờ Khá'], ['gio_tb', 'Giờ Đạt (Đ)'], ['gio_yeu', 'Giờ Chưa đạt (CĐ)']]) o[k] = batSo(g[k] || 0, t, { min: 0, max: 80 });
  if (o.gio_tot + o.gio_kha + o.gio_tb + o.gio_yeu > o.tong_gio) throw new HttpError(400, 'Tổng giờ Tốt + Khá + Đ + CĐ đang lớn hơn tổng số giờ thực học');
  return o;
}

/** Ảnh trang "Tổng hợp chung" (ô số tiết Tốt/Khá/Đạt/CĐ) của sổ đầu bài: ảnh máy đã nhận ra theo NỘI DUNG (cột loai); chưa nhận ra ảnh nào thì ảnh thứ 3 (chưa phải trang ngày đã nhận ra); ít hơn thì ảnh cuối. KHÔNG dựa vào tên tệp (1.33.0). */
function anhTongHop(ds) {
  if (!ds.length) return null;
  const th = ds.find((a) => a.loai === 'tong_hop'); if (th) return th.id;
  const ung = ds.filter((a) => a.loai !== 'so');
  return (ung[2] || ung[ung.length - 1] || ds[ds.length - 1]).id;
}
const docBc = (bc) => {
  if (!bc) return bc;
  const ds = db.all('SELECT id, ten, loai FROM anh_bao_cao WHERE bao_cao_id = ? AND da_xoa = 0 ORDER BY id', bc.id);
  return { ...bc, dong: JSON.parse(bc.dong || '[]'), gio: bc.gio ? JSON.parse(bc.gio) : null, gio_cu: undefined,
    anh: ds.map((a) => a.id), anh_loai: Object.fromEntries(ds.map((a) => [a.id, a.loai || ''])), anh_tong_hop: anhTongHop(ds) };
};
/** Đọc trang sổ đầu bài (cột Tên HS nghỉ, Kiểm tra đánh giá) qua dịch vụ đọc ảnh. Chưa bật → { bat: false }. */
async function docSdbTuAnh(anhId, lopId, nguoi) {
  const a = db.get('SELECT a.id, a.mime, a.du_lieu, b.lop_id, b.tuan_id FROM anh_bao_cao a JOIN bao_cao_lop b ON b.id = a.bao_cao_id WHERE a.id = ? AND a.da_xoa = 0', Number(anhId));
  if (!a || (lopId && a.lop_id !== lopId)) throw new HttpError(404, 'Không tìm thấy ảnh');
  let kq; let nguon;
  if (TX.trangThai().bat) { kq = await TX.trichXuat('so_dau_bai', Buffer.from(a.du_lieu).toString('base64'), a.mime, new Set()); nguon = 'ai'; }
  else if (MAY.coSan()) {
    // Đọc ngay trên máy (miễn phí, ảnh không gửi đi): cần tên gọi của lớp để chọn tên trong danh sách
    const ten = [...new Set(db.all("SELECT ho_ten FROM hs WHERE lop_id = ? AND ho_ten <> '' AND hoat_dong = 1", a.lop_id).map((h) => String(h.ho_ten).trim().split(/\s+/).pop()))];
    if (!ten.length) throw new HttpError(400, 'Lớp chưa có họ tên học sinh nên máy không ghép được tên. GVCN nạp họ tên ở mục Học sinh trước.');
    // thứ của ngày đầu trang (dự phòng khi không đọc được chữ in "Thứ…"): ảnh thứ nhất → Thứ Hai, ảnh thứ hai → Thứ Năm
    const cac = db.all('SELECT id FROM anh_bao_cao WHERE bao_cao_id = (SELECT bao_cao_id FROM anh_bao_cao WHERE id = ?) AND da_xoa = 0 ORDER BY id', a.id).map((x) => x.id);
    let doc;
    try { doc = await MAY.docTrang(Buffer.from(a.du_lieu), ten, cac.indexOf(a.id) === 1 ? 5 : 2); }
    catch (e) { throw new HttpError(502, e.message); }
    kq = { ...TX.chuanHoaSoDauBai(doc), dong: (doc.dong || []).map((d) => ({ thu: d.thu, cot: d.cot, chu: chuoi(d.chu, 120), khuon: chuoi(d.khuon, 200),
      ...(typeof d.anh === 'string' && d.anh.startsWith('data:image/jpeg;base64,') && d.anh.length < 300000 ? { anh: d.anh } : {}) })) };
    nguon = 'may';
  } else return { bat: false };
  const soMuc = kq.ngay.reduce((t, n) => t + n.muc.length, 0);
  ghiNhatKy(nguoi, 'Đọc tên HS, điểm từ ảnh sổ đầu bài', `Tuần ${layTuan(a.tuan_id)?.so_tuan ?? ''} · ${a.lop_id}`, `ảnh #${a.id}: ${soMuc} mục (${nguon === 'ai' ? 'dịch vụ đọc ảnh' : 'máy trường'})`); // không ghi tên HS vào nhật ký
  return { bat: true, nguon, anh_id: a.id, ...kq };
}
/** Ảnh cắt cột 5–6 của từng ngày (1.29.0) — giữ trong bộ nhớ theo id ảnh (ảnh không đổi nội dung). */
const CAT_NHO = new Map();
async function catSdbTuAnh(a) {
  if (!MAY.coSan()) return { bat: false };
  if (CAT_NHO.has(a.id)) return CAT_NHO.get(a.id);
  const cac = db.all('SELECT id FROM anh_bao_cao WHERE bao_cao_id = (SELECT bao_cao_id FROM anh_bao_cao WHERE id = ?) AND da_xoa = 0 ORDER BY id', a.id).map((x) => x.id);
  let r;
  try { r = await MAY.catNgay(Buffer.from(a.du_lieu), cac.indexOf(a.id) === 1 ? 5 : 2); }
  catch (e) { throw new HttpError(422, 'Ảnh này không cắt được theo ngày (có thể là trang Tổng hợp hoặc chụp chưa đủ trang): ' + e.message); }
  const kq = { bat: true, anh_id: a.id, loai: r.loai || '', ngay: (r.ngay || []).filter((n) => Number.isInteger(n.thu) && typeof n.anh === 'string' && n.anh.startsWith('data:image/jpeg;base64,') && n.anh.length < 600000).map((n) => ({ thu: n.thu, anh: n.anh, chac: n.chac !== false })) };
  if (r.loai) db.run('UPDATE anh_bao_cao SET loai = ? WHERE id = ?', r.loai, a.id);
  if (CAT_NHO.size > 300) CAT_NHO.delete(CAT_NHO.keys().next().value);
  CAT_NHO.set(a.id, kq);
  return kq;
}
/** Đọc ô "Tổng hợp chung" trong ảnh sổ đầu bài → số giờ mục 3. Chưa bật đọc ảnh tự động thì trả { bat: false } (trình duyệt tự cắt ô cho người nhập xem). */
async function docGioTuAnh(anhId, lopId, nguoi) {
  const a = db.get('SELECT a.id, a.mime, a.du_lieu, b.lop_id, b.tuan_id FROM anh_bao_cao a JOIN bao_cao_lop b ON b.id = a.bao_cao_id WHERE a.id = ? AND a.da_xoa = 0', Number(anhId));
  if (!a || (lopId && a.lop_id !== lopId)) throw new HttpError(404, 'Không tìm thấy ảnh');
  if (!TX.trangThai().bat) return { bat: false };
  const kq = await TX.trichXuat('gio_hoc', Buffer.from(a.du_lieu).toString('base64'), a.mime, new Set());
  ghiNhatKy(nguoi, 'Đọc giờ học từ ảnh sổ đầu bài', `Tuần ${layTuan(a.tuan_id)?.so_tuan ?? ''} · ${a.lop_id}`, kq.co ? `tổng ${kq.tong_gio ?? '?'} · T ${kq.gio_tot ?? '?'} · K ${kq.gio_kha ?? '?'} · Đ ${kq.gio_tb ?? '?'} · CĐ ${kq.gio_yeu ?? '?'}` : 'không thấy ô tổng hợp');
  return { bat: true, anh_id: a.id, ...kq };
}
const layBc = (tuanId, lopId) => db.get('SELECT * FROM bao_cao_lop WHERE tuan_id = ? AND lop_id = ?', tuanId, lopId);
function taoHoacLay(tuan, cs) {
  let bc = layBc(tuan.id, cs.lop_id);
  if (!bc) { db.run('INSERT INTO bao_cao_lop (tuan_id, lop_id, hs_ma) VALUES (?,?,?)', tuan.id, cs.lop_id, cs.hs_ma); bc = layBc(tuan.id, cs.lop_id); }
  if (bc.trang_thai === 'da_duyet') throw new HttpError(400, 'Báo cáo tuần này đã được BCH Đoàn duyệt, không sửa được nữa. Nếu có sai sót, em báo GVCN hoặc BCH Đoàn.');
  return bc;
}
function tuanCuaCanSu(id, thu = false) {
  const t = tuanMo(thu).find((x) => x.id === Number(id));
  if (!t) throw new HttpError(400, 'Tuần này chưa mở, đã khoá hoặc đã quá hạn nhập');
  return layTuan(t.id);
}

/** Đổi dòng báo cáo (chưa duyệt, có thể còn dở) thành bản ghi để tính phiếu tạm — bỏ qua dòng chưa hợp lệ. */
function banGhiTuDong(lopId, dong) {
  const loi = new Map(loiChoCanSu(true).map((l) => [l.ma, l]));
  const out = [];
  for (const d of Array.isArray(dong) ? dong.slice(0, 400) : []) {
    const r = loi.get(d && d.ma_loi); if (!r) continue;
    const stt = Array.isArray(d.stt) ? [...new Set(d.stt.map(Number))].filter((n) => Number.isInteger(n) && n >= 1 && n <= 99) : [];
    const lan = Math.min(Math.max(Math.round(Number(d.so_lan) || 1), 1), 50);
    if (r.don_vi === 'hs' && stt.length) stt.forEach((n) => out.push({ ma_loi: r.ma, so_luong: lan, hs_ma: `${lopId}-${String(n).padStart(2, '0')}` }));
    else { const n = Math.min(Math.max(Math.round(Number(d.so_luong) || 1), 1), 100); out.push({ ma_loi: r.ma, so_luong: n }); }
  }
  return out;
}
function gioMem(g) { try { return chuanGio(g); } catch { return null; } }
/** Tính phiếu thống kê giờ học tuần cho một lớp. */
function tinhPhieu(lopId, records, gio) {
  const cfg = layCauHinh(); const lop = db.get('SELECT id, ten, lop_chon FROM lop WHERE id = ?', lopId);
  const heSo = lop && lop.lop_chon ? cfg.he_so_lop_chon : cfg.he_so_dai_tra;
  const p = phieuHocTap({ rules: layQuyTac(), records, gio, heSo, goc: cfg.diem_goc, nhan: cfg.nhan_hoc_tap });
  const ten = new Map(db.all('SELECT ma, ho_ten FROM hs WHERE lop_id = ?', lopId).map((h) => [h.ma, h.ho_ten]));
  for (const h of [...p.hs_vi_pham, ...p.hs_tuyen_duong]) h.ho_ten = ten.get(h.ma) || '';
  return { lop: lop && lop.ten, lop_chon: !!(lop && lop.lop_chon), ...p };
}

/** Các tuần đã nhập của một lớp (hoặc mọi lớp): báo cáo có ít nhất một dòng, bảng giờ học hoặc ảnh. */
function cacTuanDaNhap(lopId) {
  return db.all(`SELECT b.lop_id, b.tuan_id, t.so_tuan, t.tu_ngay, t.den_ngay, b.trang_thai, b.dong, b.gio, b.sua_luc,
      (SELECT COUNT(*) FROM anh_bao_cao a WHERE a.bao_cao_id = b.id AND a.da_xoa = 0) AS so_anh
    FROM bao_cao_lop b JOIN tuan t ON t.id = b.tuan_id ${lopId ? 'WHERE b.lop_id = ?' : ''} ORDER BY b.lop_id, t.so_tuan`, ...(lopId ? [lopId] : []))
    .map(({ dong, gio, ...b }) => ({ ...b, so_dong: JSON.parse(dong || '[]').length, co_gio: !!gio }))
    .filter((b) => b.so_dong || b.co_gio || b.so_anh);
}

const quyenLop = (user, lopId) => { if (user.vai_tro === 'gvcn' && user.lop_id !== lopId) throw new HttpError(403, 'GVCN chỉ quản lý lớp mình'); };

/** Cán sự của LỚP TRỰC TUẦN dùng như một "tài khoản tạm" (vai GVCN của lớp mình) cho các chức năng đánh dấu truc: true
 *  (nhập nề nếp các lớp, tải ảnh tổng hợp nề nếp, kiểm tra học tập các lớp). Chỉ khi lớp em đang trực một tuần chưa khoá. (1.23.0) */
function tuCanSuTruc(req) {
  let t = String(req.headers['x-can-su'] || '');
  if (!t) { try { t = new URL(req.url, 'http://x').searchParams.get('t') || ''; } catch { t = ''; } }
  const p = t && PHIEN.get(t);
  if (!p || p.het < Date.now() || p.thu) return null;
  if (!db.get('SELECT 1 FROM can_su_lop WHERE hs_ma = ? AND lop_id = ?', p.hs_ma, p.lop_id)) return null;
  if (!tuanTrucCua(p.lop_id).length) return null;
  return { id: null, vai_tro: 'gvcn', lop_id: p.lop_id, ho_ten: `Cán sự ${p.hs_ma} (lớp trực ${p.lop_id})`, ten_dang_nhap: p.hs_ma, hs_ma: p.hs_ma, doi_mat_khau: 0, hoat_dong: 1, nhiem_vu: '', can_su: true };
}
A.xacThuc.tuCanSuTruc = tuCanSuTruc;

/** Ghi các dòng báo cáo vào số liệu chính thức (dùng khi duyệt và khi BCH/admin sửa sau duyệt). Gọi trong db.tx. Trả danh sách mã HS mới tạo. */
function ghiDongBaoCao(tuan, lop, dong, user, bc) {
  const nhan = `Lớp tự báo cáo tuần ${tuan.so_tuan}`;
  const sql = 'INSERT INTO ghi_nhan (tuan_id,lop_id,ma_loi,so_luong,hs_ma,ngay,ghi_chu,nguoi_ghi,bao_cao_id) VALUES (?,?,?,?,?,?,?,?,?)';
  const moi = [];
  for (const d of dong) {
    const gc = d.ghi_chu ? `${nhan} · ${d.ghi_chu}` : nhan;
    if (!d.stt.length) { db.run(sql, tuan.id, lop.id, d.ma_loi, d.so_luong, null, d.ngay, gc, user.id, bc.id); continue; }
    for (const n of d.stt) {
      const m = `${lop.id}-${String(n).padStart(2, '0')}`;
      if (!db.get('SELECT 1 FROM hs WHERE ma = ?', m)) { db.run("INSERT INTO hs (ma, lop_id, ho_ten, pin) VALUES (?,?,'',NULL)", m, lop.id); moi.push(m); }
      // mỗi lượt một bản ghi (so_luong 1) để lịch sử vi phạm, cảnh báo xử lý… đếm đúng số lần
      for (let l = 0; l < (d.so_lan || 1); l++) db.run(sql, tuan.id, lop.id, d.ma_loi, 1, m, d.ngay, gc, user.id, bc.id);
    }
  }
  if (moi.length) db.run('UPDATE lop SET si_so = (SELECT COUNT(*) FROM hs WHERE lop_id = ? AND hoat_dong = 1) WHERE id = ?', lop.id, lop.id);
  return moi;
}

function register(r) {
  // ================= GVCN / BCH: giao nhiệm vụ cán sự nề nếp
  r.get('/api/can-su', { roles: ['bch', 'gvcn', 'bgh'] }, ({ user, query }) => {
    const lopId = user.vai_tro === 'gvcn' ? user.lop_id : chuoi(query.lop_id, 10);
    return db.all(`SELECT c.hs_ma, c.lop_id, c.giao_luc, n.ho_ten AS giao_boi_ten FROM can_su_lop c LEFT JOIN nguoi_dung n ON n.id = c.giao_boi
      ${lopId ? 'WHERE c.lop_id = ?' : ''} ORDER BY c.lop_id, c.hs_ma`, ...(lopId ? [lopId] : []));
  });

  /** Giao (hoặc cấp lại mã nhập liệu cho) một học sinh. Mã chỉ hiện một lần. */
  r.post('/api/can-su', { roles: ['bch', 'gvcn'] }, ({ user, body }) => {
    const ma = chuoi(body.hs_ma, 30).toUpperCase();
    const h = db.get('SELECT ma, lop_id FROM hs WHERE ma = ? AND hoat_dong = 1', ma);
    if (!h) throw new HttpError(400, `Mã học sinh "${ma}" chưa có trong danh sách lớp`);
    quyenLop(user, h.lop_id);
    const cu = db.get('SELECT 1 FROM can_su_lop WHERE hs_ma = ?', ma);
    if (!cu && db.get('SELECT COUNT(*) n FROM can_su_lop WHERE lop_id = ?', h.lop_id).n >= TOI_DA_CAN_SU) throw new HttpError(400, `Mỗi lớp giao tối đa ${TOI_DA_CAN_SU} học sinh. Hãy thôi giao một em trước.`);
    const maNhap = A.taoMatKhauNgauNhien(8);
    db.run(`INSERT INTO can_su_lop (hs_ma, lop_id, ma_nhap, giao_boi) VALUES (?,?,?,?)
      ON CONFLICT(hs_ma) DO UPDATE SET ma_nhap = excluded.ma_nhap, giao_boi = excluded.giao_boi, giao_luc = datetime('now','localtime')`, ma, h.lop_id, A.bamMatKhau(maNhap), user.id);
    xoaPhienCua(ma);
    ghiNhatKy(user, cu ? 'Cấp lại mã nhập liệu cán sự' : 'Giao cán sự nề nếp', h.lop_id, ma);
    return { hs_ma: ma, lop_id: h.lop_id, ma_nhap: maNhap };
  });

  r.del('/api/can-su/:ma', { roles: ['bch', 'gvcn'] }, ({ user, params }) => {
    const c = db.get('SELECT * FROM can_su_lop WHERE hs_ma = ?', params.ma);
    if (!c) throw new HttpError(404, 'Học sinh này không phải cán sự nề nếp');
    quyenLop(user, c.lop_id);
    db.run('DELETE FROM can_su_lop WHERE hs_ma = ?', c.hs_ma); xoaPhienCua(c.hs_ma);
    ghiNhatKy(user, 'Thôi giao cán sự nề nếp', c.lop_id, c.hs_ma);
    return { ok: true };
  });

  // ================= CÁN SỰ (học sinh): đăng nhập, nhập, tải ảnh, gửi
  r.post('/api/can-su/dang-nhap', { public: true }, ({ body, ip }) => {
    const ma = chuoi(body.ma, 30).toUpperCase(); const khoa = `cs|${ip}`;
    A.kiemTraKhoa(khoa, 8, 10);
    const c = db.get('SELECT c.*, l.ten AS lop_ten FROM can_su_lop c JOIN lop l ON l.id = c.lop_id JOIN hs h ON h.ma = c.hs_ma AND h.hoat_dong = 1 WHERE c.hs_ma = ?', ma);
    if (!c || !A.kiemMatKhau(String(body.ma_nhap || '').trim(), c.ma_nhap)) { A.ghiThatBai(khoa, 10); throw new HttpError(401, 'Mã học sinh hoặc mã nhập liệu chưa đúng. Mã nhập liệu do GVCN cấp khi giao nhiệm vụ (8 ký tự, khác mã tra cứu).'); }
    A.xoaThatBai(khoa);
    const t = crypto.randomBytes(24).toString('hex');
    PHIEN.set(t, { hs_ma: c.hs_ma, lop_id: c.lop_id, het: Date.now() + 3 * 3600e3 });
    ghiNhatKy({ id: null, ho_ten: `Cán sự ${c.hs_ma}`, ten_dang_nhap: c.hs_ma }, 'Cán sự đăng nhập nhập liệu', c.lop_id);
    return { t, hs_ma: c.hs_ma, lop_id: c.lop_id, lop: c.lop_ten, tuans: tuanMo(), truc: tuanTrucCua(c.lop_id), loi: loiChoCanSu(), si_so: db.get('SELECT COUNT(*) n FROM hs WHERE lop_id = ? AND hoat_dong = 1', c.lop_id).n };
  });

  /** GIAI ĐOẠN CHẠY THỬ: admin mở trang nhập của một lớp như cán sự (không cần mã nhập liệu, không bắt buộc ảnh, nhập được mọi tuần chưa khoá).
   *  Báo cáo ghi người gửi là "ADMIN-THU" để BCH phân biệt; vẫn phải duyệt mới tính điểm. */
  r.post('/api/can-su/nhap-thu', { roles: ['admin'] }, ({ user, body }) => {
    const lop = batLop(chuoi(body.lop_id, 10));
    const t = crypto.randomBytes(24).toString('hex');
    PHIEN.set(t, { hs_ma: 'ADMIN-THU', lop_id: lop.id, het: Date.now() + 3 * 3600e3, thu: true, admin_id: user.id, admin_ten: user.ho_ten || user.ten_dang_nhap });
    ghiNhatKy(user, 'Admin mở nhập thử thay lớp', lop.id);
    return { t, thu: true, hs_ma: 'ADMIN-THU', lop_id: lop.id, lop: lop.ten, tuans: tuanMo(true), loi: loiChoCanSu(), si_so: db.get('SELECT COUNT(*) n FROM hs WHERE lop_id = ? AND hoat_dong = 1', lop.id).n };
  });

  /** Danh sách lớp (mã HS; họ tên nếu trường có lưu) cho bảng tích theo ngày. */
  r.get('/api/can-su/danh-sach', { public: true }, ({ req, query }) => {
    const cs = canSu(req, query);
    return db.all('SELECT ma, ho_ten FROM hs WHERE lop_id = ? AND hoat_dong = 1 ORDER BY ma', cs.lop_id);
  });

  r.get('/api/can-su/bao-cao', { public: true }, ({ req, query }) => {
    const cs = canSu(req, query); const tuan = tuanCuaCanSu(query.tuan_id, cs.thu);
    const bc = docBc(layBc(tuan.id, cs.lop_id));
    return { bao_cao: bc, trang_thai_ten: TRANG_THAI, han: hanTuan(tuan), truc: cs.thu ? [] : tuanTrucCua(cs.lop_id), loi: loiChoCanSu() };
  });

  /** Lưu nháp (gui = false) hoặc lưu & gửi BCH (gui = true, cần ít nhất một ảnh để đối chiếu). */
  r.put('/api/can-su/bao-cao', { public: true }, ({ req, query, body }) => {
    const cs = canSu(req, query); const tuan = tuanCuaCanSu(body.tuan_id, cs.thu); const lop = batLop(cs.lop_id);
    const dong = chuanDong(tuan, lop, body.dong); const gio = chuanGio(body.gio);
    const bc = taoHoacLay(tuan, cs);
    kiemHanCanSu(tuan, bc, cs);
    const soAnh = db.get('SELECT COUNT(*) n FROM anh_bao_cao WHERE bao_cao_id = ? AND da_xoa = 0', bc.id).n;
    if (body.gui && !soAnh && !cs.thu) throw new HttpError(400, 'Em cần tải lên ít nhất một ảnh sổ đầu bài của tuần để lớp trực tuần và BCH Đoàn đối chiếu rồi mới gửi được');
    // số liệu đổi sau khi lớp trực đã kiểm tra → phải kiểm tra lại
    const doi = bc.dong !== JSON.stringify(dong) || (bc.gio || null) !== (gio ? JSON.stringify(gio) : null);
    if (doi && bc.kt_ket_qua) db.run("UPDATE bao_cao_lop SET kt_ket_qua = NULL, kt_ghi_chu = '', kt_boi = '', kt_luc = NULL WHERE id = ?", bc.id);
    if (body.gui && !dong.length && !gio) throw new HttpError(400, 'Báo cáo đang trống. Nếu cả tuần lớp không có vi phạm, em vẫn nhập bảng giờ học từ sổ đầu bài rồi gửi.');
    // giu = true (nút "Lưu" ở từng mục): lưu số liệu, GIỮ trạng thái hiện tại (đã gửi thì vẫn chờ duyệt, BCH thấy bản mới nhất)
    const trangThai = body.gui ? 'cho_duyet' : body.giu ? bc.trang_thai : 'nhap';
    db.run(`UPDATE bao_cao_lop SET dong = ?, gio = ?, ghi_chu = ?, hs_ma = ?, trang_thai = ?, sua_luc = datetime('now','localtime'), gui_luc = CASE WHEN ? THEN datetime('now','localtime') ELSE gui_luc END WHERE id = ?`,
      JSON.stringify(dong), gio ? JSON.stringify(gio) : null, chuoi(body.ghi_chu, 500), cs.hs_ma, trangThai, body.gui ? 1 : 0, bc.id);
    ghiNhatKy(cs.nguoi, body.gui ? 'Cán sự gửi báo cáo tuần' : body.giu ? `Cán sự lưu mục ${chuoi(body.muc, 20) || ''}`.trim() : 'Cán sự lưu nháp báo cáo', `Tuần ${tuan.so_tuan} · ${cs.lop_id}`, `${dong.length} dòng${gio ? ', có giờ học' : ''}, ${soAnh} ảnh`);
    return docBc(layBc(tuan.id, cs.lop_id));
  });

  /** Các tuần lớp đã nhập (đã có báo cáo có số liệu, giờ học hoặc ảnh) — hiện "Đã nhập tuần 1, 2, 3…" trên trang cán sự. */
  r.get('/api/can-su/cac-tuan', { public: true }, ({ req, query }) => {
    const cs = canSu(req, query);
    return cacTuanDaNhap(cs.lop_id);
  });

  r.post('/api/can-su/anh', { public: true, bodyMax: 12 * 1024 * 1024 }, async ({ req, query, body }) => {
    const cs = canSu(req, query); const tuan = tuanCuaCanSu(body.tuan_id, cs.thu);
    const buf = Buffer.from(String(body.anh || ''), 'base64');
    if (buf.length < 200) throw new HttpError(400, 'Ảnh rỗng hoặc quá nhỏ');
    if (buf.length > TOI_DA) throw new HttpError(400, 'Ảnh lớn hơn 8 MB, hãy chụp lại ở độ phân giải thấp hơn');
    const mime = nhanDangAnh(buf);
    if (!mime) throw new HttpError(400, 'Chỉ nhận ảnh JPG, PNG hoặc WebP');
    const bc = taoHoacLay(tuan, cs);
    kiemHanCanSu(tuan, bc, cs);
    if (db.get('SELECT COUNT(*) n FROM anh_bao_cao WHERE bao_cao_id = ? AND da_xoa = 0', bc.id).n >= TOI_DA_ANH) throw new HttpError(400, `Mỗi tuần tối đa ${TOI_DA_ANH} ảnh. Xoá bớt ảnh mờ trước khi thêm.`);
    // 1.33.0: không lưu tên tệp (chỉ lấy dữ liệu trong ảnh)
    const id = Number(db.run('INSERT INTO anh_bao_cao (bao_cao_id, mime, du_lieu, ten) VALUES (?,?,?,?)', bc.id, mime, buf, '').lastInsertRowid);
    ghiNhatKy(cs.nguoi, 'Cán sự tải ảnh báo cáo', `Tuần ${tuan.so_tuan} · ${cs.lop_id}`, `#${id}`);
    let loai = '';
    if (MAY.coSan()) { try { loai = (await MAY.phanLoai(buf)).loai || ''; if (loai) db.run('UPDATE anh_bao_cao SET loai = ? WHERE id = ?', loai, id); } catch { /* máy chưa nhận ra: để trống, nhận lúc cắt ngày */ } }
    return { id, loai };
  });

  /** Cán sự: đọc số giờ học (mục 3) từ ảnh trang "Tổng hợp chung" của lớp mình. Kết quả là bản nháp, em đối chiếu rồi mới lưu. */
  r.post('/api/can-su/doc-gio', { public: true }, async ({ req, query, body }) => {
    const cs = canSu(req, query);
    return docGioTuAnh(body.anh_id, cs.lop_id, cs.nguoi);
  });

  r.del('/api/can-su/anh/:id', { public: true }, ({ req, query, params }) => {
    const cs = canSu(req, query);
    const a = db.get('SELECT a.id, b.trang_thai, b.lop_id, b.tuan_id FROM anh_bao_cao a JOIN bao_cao_lop b ON b.id = a.bao_cao_id WHERE a.id = ? AND a.da_xoa = 0', params.id);
    if (!a || a.lop_id !== cs.lop_id) throw new HttpError(404, 'Không tìm thấy ảnh');
    if (a.trang_thai === 'da_duyet') throw new HttpError(400, 'Báo cáo đã được duyệt, không xoá ảnh được');
    kiemHanCanSu(layTuan(a.tuan_id), a, cs);
    db.run("UPDATE bao_cao_lop SET kt_ket_qua = NULL, kt_ghi_chu = '', kt_boi = '', kt_luc = NULL WHERE lop_id = ? AND tuan_id = ?", a.lop_id, a.tuan_id);
    db.run('UPDATE anh_bao_cao SET da_xoa = 1 WHERE id = ?', a.id);
    return { ok: true };
  });

  /** Phiếu tạm tính từ số liệu cán sự đang nhập (chưa lưu cũng được) — để lớp tự kiểm tra trước khi gửi. Không ghi gì vào điểm. */
  r.post('/api/can-su/tam-tinh', { public: true }, ({ req, query, body }) => {
    const cs = canSu(req, query); const tuan = tuanCuaCanSu(body.tuan_id, cs.thu);
    return { tuan, tam_tinh: true, ...tinhPhieu(cs.lop_id, banGhiTuDong(cs.lop_id, body.dong), gioMem(body.gio)) };
  });

  // ================= Ảnh báo cáo: BCH, BGH, quản trị; GVCN lớp đó; cán sự lớp đó (qua ?t=)
  r.get('/api/bao-cao-lop/anh/:id', { public: true }, ({ req, user, query, params }) => {
    const a = db.get('SELECT a.mime, a.du_lieu, b.lop_id, b.tuan_id FROM anh_bao_cao a JOIN bao_cao_lop b ON b.id = a.bao_cao_id WHERE a.id = ?', params.id);
    if (!a) throw new HttpError(404, 'Không tìm thấy ảnh');
    const tuan = layTuan(a.tuan_id);
    let duoc = false;
    if (user && !user.doi_mat_khau) duoc = ['admin', 'bch', 'bgh'].includes(user.vai_tro) || (user.vai_tro === 'gvcn' && (user.lop_id === a.lop_id || laLopTruc(user, tuan)));
    if (!duoc && query.t) duoc = canSu(req, query).lop_id === a.lop_id || laLopTruc(tuCanSuTruc(req), tuan); // cán sự lớp mình, hoặc cán sự lớp trực tuần đó
    if (!duoc) throw new HttpError(403, 'Không có quyền xem ảnh này');
    return { __raw: { type: a.mime, body: Buffer.from(a.du_lieu) } };
  });

  // 1.34.0: bỏ đọc ảnh sổ đầu bài tự tích theo ngày (máy đọc chữ viết tay chưa chuẩn, tích linh tinh) — chỉ còn cắt ảnh theo ngày.
  /** Ảnh cắt theo ngày cho bảng tích mục 2 (ai được xem ảnh báo cáo thì được xem ảnh cắt). */
  r.post('/api/bao-cao-lop/cat-sdb', { public: true }, async ({ req, user, query, body }) => {
    const a = db.get('SELECT a.id, a.du_lieu, b.lop_id, b.tuan_id FROM anh_bao_cao a JOIN bao_cao_lop b ON b.id = a.bao_cao_id WHERE a.id = ? AND a.da_xoa = 0', Number(body.anh_id));
    if (!a) throw new HttpError(404, 'Không tìm thấy ảnh');
    const tuan = layTuan(a.tuan_id);
    let duoc = false;
    if (user && !user.doi_mat_khau) duoc = ['admin', 'bch', 'bgh'].includes(user.vai_tro) || (user.vai_tro === 'gvcn' && (user.lop_id === a.lop_id || laLopTruc(user, tuan)));
    if (!duoc && (req.headers['x-can-su'] || query.t)) duoc = canSu(req, query).lop_id === a.lop_id || laLopTruc(tuCanSuTruc(req), tuan);
    if (!duoc) throw new HttpError(403, 'Không có quyền xem ảnh này');
    return catSdbTuAnh(a);
  });

  /** BCH Đoàn / quản trị: đọc số giờ học từ ảnh sổ đầu bài của một báo cáo (khi sửa trước khi duyệt). */
  r.post('/api/bao-cao-lop/doc-gio', { roles: ['bch', 'gvcn'], truc: true }, async ({ user, body }) => {
    if (user.vai_tro === 'gvcn') { // GVCN / cán sự: chỉ lớp trực của tuần đó mới đọc giờ học từ ảnh của lớp khác
      const a = db.get('SELECT b.tuan_id FROM anh_bao_cao a JOIN bao_cao_lop b ON b.id = a.bao_cao_id WHERE a.id = ?', Number(body.anh_id));
      if (!a || !laLopTruc(user, layTuan(a.tuan_id))) throw new HttpError(403, 'Chỉ lớp trực tuần được đọc giờ học từ ảnh của các lớp');
    }
    return docGioTuAnh(body.anh_id, null, user);
  });

  // ================= BCH Đoàn: danh sách, xem chi tiết, duyệt, trả lại, hoàn tác
  r.get('/api/bao-cao-lop', { roles: ['bch', 'bgh', 'gvcn'], truc: true }, ({ user, query }) => {
    const tuan = bat(layTuan(query.tuan_id), query.tuan_id);
    const chiLopMinh = user.vai_tro === 'gvcn' && !laLopTruc(user, tuan); // lớp trực tuần xem được báo cáo mọi lớp để kiểm tra
    const ds = db.all(`SELECT b.id, b.lop_id, b.hs_ma, b.trang_thai, b.ly_do, b.sua_luc, b.gui_luc, b.duyet_luc, b.dong, b.gio,
      b.kt_ket_qua, b.kt_ghi_chu, b.kt_boi, b.kt_luc,
      (SELECT COUNT(*) FROM anh_bao_cao a WHERE a.bao_cao_id = b.id AND a.da_xoa = 0) AS so_anh, n.ho_ten AS duyet_boi_ten
      FROM bao_cao_lop b LEFT JOIN nguoi_dung n ON n.id = b.duyet_boi WHERE b.tuan_id = ? ${chiLopMinh ? 'AND b.lop_id = ?' : ''}`, tuan.id, ...(chiLopMinh ? [user.lop_id] : []));
    return ds.map(({ dong, gio, ...b }) => ({ ...b, so_dong: JSON.parse(dong).length, co_gio: !!gio }));
  });

  /** Mỗi lớp đã nhập những tuần nào (cho mục Duyệt số liệu các lớp). */
  r.get('/api/bao-cao-lop/cac-tuan', { roles: ['bch', 'bgh', 'gvcn'] }, ({ user }) => {
    const out = {};
    for (const x of cacTuanDaNhap(user.vai_tro === 'gvcn' ? user.lop_id : null)) (out[x.lop_id] ||= []).push(x);
    return out;
  });

  /** Tiến độ một tuần (1.23.0): hạn nhập/duyệt, số lớp đã gửi / đã được lớp trực kiểm tra / đã duyệt, ảnh tổng hợp nề nếp của lớp trực, người duyệt. */
  r.get('/api/bao-cao-lop/tien-do', { roles: ['bch', 'bgh', 'gvcn'], truc: true }, ({ query }) => {
    const tuan = bat(layTuan(query.tuan_id), query.tuan_id);
    const ds = db.all('SELECT trang_thai, kt_ket_qua FROM bao_cao_lop WHERE tuan_id = ?', tuan.id);
    const dem = (f) => ds.filter(f).length;
    return {
      tuan: { id: tuan.id, so_tuan: tuan.so_tuan, lop_truc: tuan.lop_truc, khoa: tuan.khoa, cong_bo: tuan.cong_bo }, han: hanTuan(tuan),
      so_lop: db.get('SELECT COUNT(*) n FROM lop').n,
      da_gui: dem((b) => ['cho_duyet', 'da_duyet'].includes(b.trang_thai)), dang_soan: dem((b) => b.trang_thai === 'nhap'), tra_lai: dem((b) => b.trang_thai === 'tra_lai'),
      da_kiem_tra: dem((b) => b.kt_ket_qua), kt_sai: dem((b) => b.kt_ket_qua === 'sai'), da_duyet: dem((b) => b.trang_thai === 'da_duyet'),
      anh_nen_nep: db.get('SELECT COUNT(*) n FROM anh_nen_nep WHERE tuan_id = ? AND da_xoa = 0', tuan.id).n,
      dong_nen_nep: db.get("SELECT COUNT(*) n FROM ghi_nhan g JOIN danh_muc_loi d ON d.ma = g.ma_loi WHERE g.tuan_id = ? AND g.da_xoa = 0 AND d.nhom LIKE 'nenep%' AND g.bao_cao_id IS NULL", tuan.id).n,
      nguoi_duyet: nguoiCoNv('duyet').map((u) => u.ho_ten),
    };
  });

  /** LỚP TRỰC TUẦN kiểm tra báo cáo học tập của một lớp (đối chiếu số liệu với ảnh sổ đầu bài). ket_qua: 'dung' | 'sai' | '' (bỏ kiểm tra). */
  r.post('/api/bao-cao-lop/:id/kiem-tra', { roles: ['bch', 'gvcn'], truc: true }, ({ user, params, body }) => {
    const bc = db.get('SELECT * FROM bao_cao_lop WHERE id = ?', params.id);
    if (!bc) throw new HttpError(404, 'Không tìm thấy báo cáo');
    const tuan = layTuan(bc.tuan_id);
    if (user.vai_tro === 'gvcn') {
      if (!laLopTruc(user, tuan)) throw new HttpError(403, `Chỉ lớp trực tuần ${tuan.so_tuan} (${tuan.lop_truc || 'chưa chọn'}) được kiểm tra`);
      if (bc.lop_id === user.lop_id) throw new HttpError(403, 'Báo cáo của chính lớp trực do BCH Đoàn kiểm tra');
    }
    if (bc.trang_thai === 'da_duyet') throw new HttpError(400, 'Báo cáo này đã được duyệt');
    if (bc.trang_thai !== 'cho_duyet') throw new HttpError(400, 'Lớp này chưa gửi báo cáo (hoặc đang bị trả lại), chưa kiểm tra được');
    const kq = ['dung', 'sai'].includes(body.ket_qua) ? body.ket_qua : null;
    const gc = chuoi(body.ghi_chu, 300);
    if (kq === 'sai' && !gc) throw new HttpError(400, 'Ghi rõ chỗ sai (VD: ngày 5/11 sổ ghi 2 bạn bỏ giờ, lớp nhập 1)');
    db.run("UPDATE bao_cao_lop SET kt_ket_qua = ?, kt_ghi_chu = ?, kt_boi = ?, kt_luc = CASE WHEN ? IS NULL THEN NULL ELSE datetime('now','localtime') END WHERE id = ?",
      kq, kq ? gc : '', kq ? (user.ho_ten || user.ten_dang_nhap) : '', kq, bc.id);
    ghiNhatKy(user, kq ? `Lớp trực kiểm tra học tập: ${kq === 'dung' ? 'khớp' : 'có sai sót'}` : 'Bỏ kết quả kiểm tra học tập', `Tuần ${tuan.so_tuan} · ${bc.lop_id}`, gc);
    return { ok: true };
  });

  /** BCH lưu phần đã sửa (từng mục) khi đang đối chiếu, chưa duyệt — trạng thái giữ nguyên, chưa tính điểm. */
  r.put('/api/bao-cao-lop/:id', { roles: ['bch', 'gvcn'], truc: true }, ({ user, params, body }) => {
    const bc = db.get('SELECT * FROM bao_cao_lop WHERE id = ?', params.id);
    if (!bc) throw new HttpError(404, 'Không tìm thấy báo cáo');
    batQuyenDuyet(user, layTuan(bc.tuan_id), bc);
    if (bc.trang_thai === 'da_duyet') throw new HttpError(400, 'Báo cáo đã duyệt: hãy "Hoàn tác duyệt" trước rồi mới sửa');
    const tuan = layTuan(bc.tuan_id); const lop = batLop(bc.lop_id);
    const dong = chuanDong(tuan, lop, body.dong ?? JSON.parse(bc.dong), true);
    const gio = body.gio !== undefined ? chuanGio(body.gio) : (bc.gio && JSON.parse(bc.gio));
    db.run(`UPDATE bao_cao_lop SET dong = ?, gio = ?, sua_luc = datetime('now','localtime') WHERE id = ?`, JSON.stringify(dong), gio ? JSON.stringify(gio) : null, bc.id);
    ghiNhatKy(user, `${user.vai_tro === 'gvcn' ? 'Lớp trực' : 'BCH'} lưu sửa báo cáo lớp ${chuoi(body.muc, 20) ? '(mục ' + chuoi(body.muc, 20) + ')' : ''}`.trim(), `Tuần ${tuan.so_tuan} · ${lop.id}`, `${dong.length} dòng${gio ? ', có giờ học' : ''}`);
    return { ok: true, so_dong: dong.length };
  });

  r.get('/api/bao-cao-lop/:id', { roles: ['bch', 'bgh', 'gvcn'], truc: true }, ({ user, params }) => {
    const bc = docBc(db.get('SELECT * FROM bao_cao_lop WHERE id = ?', params.id));
    if (!bc) throw new HttpError(404, 'Không tìm thấy báo cáo');
    if (!laLopTruc(user, layTuan(bc.tuan_id))) quyenLop(user, bc.lop_id);
    // Số liệu đã có chính thức của lớp trong tuần (do BCH/lớp trực nhập) — để BCH thấy dòng nào trùng
    const hienCo = db.all(`SELECT g.id, g.ngay, g.ngay_chua_ro, g.ma_loi, g.so_luong, g.hs_ma, g.ghi_chu, g.bao_cao_id, d.ten FROM ghi_nhan g JOIN danh_muc_loi d ON d.ma = g.ma_loi
      WHERE g.tuan_id = ? AND g.lop_id = ? AND g.da_xoa = 0 ORDER BY g.ngay, g.id`, bc.tuan_id, bc.lop_id);
    const gioHienCo = db.get('SELECT tong_gio, gio_tot, gio_kha, gio_tb, gio_yeu FROM hoc_tap_tuan WHERE tuan_id = ? AND lop_id = ?', bc.tuan_id, bc.lop_id) || null;
    // danh sách mã HS của lớp (cho bảng tích); họ tên chỉ cho BCH/BGH/admin và GVCN chính lớp đó — lớp trực tuần chỉ thấy mã (1.23.0)
    const xemTen = ['admin', 'bch', 'bgh'].includes(user.vai_tro) || (user.vai_tro === 'gvcn' && !user.can_su && user.lop_id === bc.lop_id);
    const dsHs = db.all(`SELECT ma, ${xemTen ? 'ho_ten' : "'' AS ho_ten"}, hoat_dong FROM hs WHERE lop_id = ? ORDER BY ma`, bc.lop_id);
    return { ...bc, tuan: layTuan(bc.tuan_id), hien_co: hienCo, gio_hien_co: gioHienCo, ds_hs: dsHs };
  });

  /** Phiếu tạm tính theo số liệu BCH đang xem / sửa trong báo cáo (chưa ghi điểm). */
  r.post('/api/bao-cao-lop/:id/tam-tinh', { roles: ['bch', 'bgh', 'gvcn'] }, ({ user, params, body }) => {
    const bc = db.get('SELECT * FROM bao_cao_lop WHERE id = ?', params.id);
    if (!bc) throw new HttpError(404, 'Không tìm thấy báo cáo');
    quyenLop(user, bc.lop_id);
    const dong = body.dong ?? JSON.parse(bc.dong); const gio = body.gio !== undefined ? body.gio : (bc.gio && JSON.parse(bc.gio));
    return { tuan: layTuan(bc.tuan_id), tam_tinh: true, ...tinhPhieu(bc.lop_id, banGhiTuDong(bc.lop_id, dong), gioMem(gio)) };
  });

  /** Phiếu CHÍNH THỨC: tính từ số liệu đã ghi của tuần (BCH, lớp trực nhập và báo cáo lớp đã duyệt). */
  r.get('/api/phieu-hoc-tap', { roles: ['admin', 'bch', 'bgh', 'gvcn'] }, ({ user, query }) => {
    const tuan = bat(layTuan(query.tuan_id), query.tuan_id);
    const lopId = user.vai_tro === 'gvcn' ? user.lop_id : chuoi(query.lop_id, 10);
    const lop = batLop(lopId);
    const records = db.all('SELECT ma_loi, so_luong, hs_ma FROM ghi_nhan WHERE tuan_id = ? AND lop_id = ? AND da_xoa = 0', tuan.id, lop.id);
    const gio = db.get('SELECT tong_gio, gio_tot, gio_kha, gio_tb, gio_yeu, nop_so_dung_han, ke_khai_sai FROM hoc_tap_tuan WHERE tuan_id = ? AND lop_id = ?', tuan.id, lop.id) || null;
    const p = tinhPhieu(lop.id, records, gio);
    const de = db.get('SELECT hoctap, ly_do FROM ghi_de_tuan WHERE tuan_id = ? AND lop_id = ?', tuan.id, lop.id);
    const bc = db.get('SELECT trang_thai FROM bao_cao_lop WHERE tuan_id = ? AND lop_id = ?', tuan.id, lop.id);
    return { tuan, tam_tinh: false, ...p, ghi_de: de && de.hoctap != null ? de : null, bao_cao: bc ? bc.trang_thai : null };
  });

  /** Duyệt: ghi các dòng (BCH có thể đã sửa/bỏ bớt) vào số liệu chính thức của tuần. ghi_gio = true thì ghi cả bảng giờ học. */
  r.post('/api/bao-cao-lop/:id/duyet', { roles: ['bch', 'gvcn'], truc: true }, ({ user, params, body }) => {
    const bc = db.get('SELECT * FROM bao_cao_lop WHERE id = ?', params.id);
    if (!bc) throw new HttpError(404, 'Không tìm thấy báo cáo');
    const tuan = layTuan(bc.tuan_id); batQuyenDuyet(user, tuan, bc); // lớp trực tuần duyệt (14/11/2026); BCH được giao duyệt báo cáo của lớp trực
    if (bc.trang_thai === 'da_duyet') throw new HttpError(400, 'Báo cáo này đã được duyệt rồi');
    const lop = batLop(bc.lop_id);
    const dong = chuanDong(tuan, lop, body.dong ?? JSON.parse(bc.dong), true);
    const gio = body.ghi_gio ? chuanGio(body.gio ?? (bc.gio && JSON.parse(bc.gio))) : null;
    const moi = [];
    db.tx(() => {
      moi.push(...ghiDongBaoCao(tuan, lop, dong, user, bc));
      let gioCu = null;
      if (gio) {
        gioCu = db.get('SELECT * FROM hoc_tap_tuan WHERE tuan_id = ? AND lop_id = ?', tuan.id, lop.id) || { khong_co: true };
        db.run(`INSERT INTO hoc_tap_tuan (tuan_id,lop_id,tong_gio,gio_tot,gio_kha,gio_tb,gio_yeu) VALUES (?,?,?,?,?,?,?)
          ON CONFLICT(tuan_id,lop_id) DO UPDATE SET tong_gio=excluded.tong_gio, gio_tot=excluded.gio_tot, gio_kha=excluded.gio_kha, gio_tb=excluded.gio_tb, gio_yeu=excluded.gio_yeu`,
        tuan.id, lop.id, gio.tong_gio, gio.gio_tot, gio.gio_kha, gio.gio_tb, gio.gio_yeu);
      }
      db.run(`UPDATE bao_cao_lop SET trang_thai = 'da_duyet', ly_do = '', dong = ?, gio = ?, duyet_boi = ?, duyet_luc = datetime('now','localtime'), gio_cu = ? WHERE id = ?`,
        JSON.stringify(dong), gio ? JSON.stringify(gio) : bc.gio, user.id, gioCu ? JSON.stringify(gioCu) : null, bc.id);
    });
    ghiNhatKy(user, 'Duyệt báo cáo lớp tự nhập', `Tuần ${tuan.so_tuan} · ${lop.id}`, `${dong.length} dòng${gio ? ', ghi giờ học' : ''}${moi.length ? `; thêm mã HS ${moi.join(', ')}` : ''}`);
    return { ok: true, so_dong: dong.length, hs_moi: moi };
  });

  /**
   * Duyệt CÙNG LÚC mọi báo cáo "chờ duyệt" của một tuần (1.50.0). Mỗi báo cáo được duyệt như bấm "Duyệt" ở chi tiết với lựa chọn mặc định:
   * bỏ phần trùng với số liệu chính thức đã có, ghi bảng giờ học nếu báo cáo có. Báo cáo bị lớp trực báo SAI SÓT hoặc lỗi dữ liệu thì BỎ QUA và nêu lý do (duyệt riêng sau).
   * Mỗi báo cáo trong một giao dịch riêng: một lớp lỗi không làm hỏng các lớp khác.
   */
  r.post('/api/bao-cao-lop/duyet-hang-loat', { roles: ['bch', 'gvcn'], truc: true }, ({ user, body }) => {
    const tuan = bat(layTuan(body.tuan_id), body.tuan_id);
    const ds = db.all("SELECT * FROM bao_cao_lop WHERE tuan_id = ? AND trang_thai = 'cho_duyet' ORDER BY lop_id", tuan.id);
    const duyet = []; const boQua = []; const hsMoi = [];
    for (const bc of ds) {
      try {
        batQuyenDuyet(user, tuan, bc);
        if (bc.kt_ket_qua === 'sai') { boQua.push({ lop_id: bc.lop_id, ly_do: `lớp trực tuần báo sai sót: "${bc.kt_ghi_chu || ''}" — hãy mở và duyệt riêng` }); continue; }
        const lop = batLop(bc.lop_id);
        // bỏ phần trùng: số lượt đã có (ghi từ nguồn khác) cùng ngày, cùng học sinh, cùng lỗi
        const co = new Map();
        for (const g of db.all('SELECT ngay, ma_loi, hs_ma FROM ghi_nhan WHERE tuan_id = ? AND lop_id = ? AND da_xoa = 0 AND hs_ma IS NOT NULL AND (bao_cao_id IS NULL OR bao_cao_id <> ?)', tuan.id, lop.id, bc.id)) {
          const stt = Number(String(g.hs_ma).split('-').pop()); const k = `${g.ngay}|${g.ma_loi}|${stt}`; co.set(k, (co.get(k) || 0) + 1);
        }
        const tho = chuanDong(tuan, lop, JSON.parse(bc.dong), true); const dong = [];
        const gop = new Map(); // `${ngay}|${ma_loi}|${so_lan}` → dòng gộp các học sinh còn lại
        for (const d of tho) {
          if (!d.stt.length) { dong.push(d); continue; }
          for (const n of d.stt) {
            const v = Math.max(0, (d.so_lan || 1) - (co.get(`${d.ngay}|${d.ma_loi}|${n}`) || 0));
            if (!v) continue;
            const k = `${d.ngay}|${d.ma_loi}|${v}`; const g = gop.get(k) || gop.set(k, { ma_loi: d.ma_loi, ngay: d.ngay, stt: [], so_lan: v, so_luong: 0, ghi_chu: d.ghi_chu }).get(k);
            g.stt.push(n); g.so_luong = g.stt.length * v;
          }
        }
        dong.push(...gop.values());
        const gio = bc.gio ? chuanGio(JSON.parse(bc.gio)) : null;
        const moi = [];
        db.tx(() => {
          moi.push(...ghiDongBaoCao(tuan, lop, dong, user, bc));
          let gioCu = null;
          if (gio) {
            gioCu = db.get('SELECT * FROM hoc_tap_tuan WHERE tuan_id = ? AND lop_id = ?', tuan.id, lop.id) || { khong_co: true };
            db.run(`INSERT INTO hoc_tap_tuan (tuan_id,lop_id,tong_gio,gio_tot,gio_kha,gio_tb,gio_yeu) VALUES (?,?,?,?,?,?,?)
              ON CONFLICT(tuan_id,lop_id) DO UPDATE SET tong_gio=excluded.tong_gio, gio_tot=excluded.gio_tot, gio_kha=excluded.gio_kha, gio_tb=excluded.gio_tb, gio_yeu=excluded.gio_yeu`,
            tuan.id, lop.id, gio.tong_gio, gio.gio_tot, gio.gio_kha, gio.gio_tb, gio.gio_yeu);
          }
          db.run(`UPDATE bao_cao_lop SET trang_thai = 'da_duyet', ly_do = '', dong = ?, gio = ?, duyet_boi = ?, duyet_luc = datetime('now','localtime'), gio_cu = ? WHERE id = ?`,
            JSON.stringify(dong), gio ? JSON.stringify(gio) : bc.gio, user.id, gioCu ? JSON.stringify(gioCu) : null, bc.id);
        });
        ghiNhatKy(user, 'Duyệt báo cáo lớp (hàng loạt)', `Tuần ${tuan.so_tuan} · ${lop.id}`, `${dong.length} dòng${gio ? ', ghi giờ học' : ''}${moi.length ? `; thêm mã HS ${moi.join(', ')}` : ''}`);
        duyet.push(lop.id); hsMoi.push(...moi);
      } catch (e) { boQua.push({ lop_id: bc.lop_id, ly_do: e.message || 'lỗi không rõ' }); }
    }
    return { ok: true, tong: ds.length, da_duyet: duyet, bo_qua: boQua, hs_moi: hsMoi };
  });

  r.post('/api/bao-cao-lop/:id/tra-lai', { roles: ['bch', 'gvcn'], truc: true }, ({ user, params, body }) => {
    const bc = db.get('SELECT * FROM bao_cao_lop WHERE id = ?', params.id);
    if (!bc) throw new HttpError(404, 'Không tìm thấy báo cáo');
    batQuyenDuyet(user, layTuan(bc.tuan_id), bc);
    if (bc.trang_thai === 'da_duyet') throw new HttpError(400, 'Báo cáo đã duyệt: hãy "Hoàn tác duyệt" trước rồi mới trả lại');
    const lyDo = chuoi(body.ly_do, 300);
    if (!lyDo) throw new HttpError(400, 'Cần ghi lý do trả lại để cán sự biết sửa chỗ nào');
    db.run("UPDATE bao_cao_lop SET trang_thai = 'tra_lai', ly_do = ? WHERE id = ?", lyDo, bc.id);
    ghiNhatKy(user, 'Trả lại báo cáo lớp tự nhập', bc.lop_id, lyDo);
    return { ok: true };
  });

  /** Sửa sau duyệt (1.37.0): CHỈ BCH Đoàn trường và quản trị viên. Báo cáo vẫn "Đã duyệt"; thay các dòng đã ghi bằng bản mới, bắt buộc ghi lý do, lưu nhật ký số cũ → số mới. */
  r.post('/api/bao-cao-lop/:id/sua-sau-duyet', { roles: ['bch'] }, ({ user, params, body }) => {
    const bc = db.get('SELECT * FROM bao_cao_lop WHERE id = ?', params.id);
    if (!bc || bc.trang_thai !== 'da_duyet') throw new HttpError(400, 'Chỉ sửa sau duyệt được với báo cáo đã duyệt');
    const lyDo = chuoi(body.ly_do, 300);
    if (!lyDo) throw new HttpError(400, 'Cần ghi lý do sửa sau duyệt (để sau này đối chiếu)');
    const tuan = layTuan(bc.tuan_id); kiemTraNhapTuan(user, tuan);
    const lop = batLop(bc.lop_id);
    const dong = chuanDong(tuan, lop, body.dong ?? JSON.parse(bc.dong), true);
    const gio = body.ghi_gio ? chuanGio(body.gio ?? (bc.gio && JSON.parse(bc.gio))) : null;
    const truoc = db.get('SELECT COUNT(*) AS n FROM ghi_nhan WHERE bao_cao_id = ? AND da_xoa = 0', bc.id).n;
    let moi = [];
    db.tx(() => {
      db.run('UPDATE ghi_nhan SET da_xoa = 1 WHERE bao_cao_id = ?', bc.id);
      moi = ghiDongBaoCao(tuan, lop, dong, user, bc);
      let gioCu = bc.gio_cu;
      if (gio) {
        if (!gioCu) gioCu = JSON.stringify(db.get('SELECT * FROM hoc_tap_tuan WHERE tuan_id = ? AND lop_id = ?', tuan.id, lop.id) || { khong_co: true });
        db.run(`INSERT INTO hoc_tap_tuan (tuan_id,lop_id,tong_gio,gio_tot,gio_kha,gio_tb,gio_yeu) VALUES (?,?,?,?,?,?,?)
          ON CONFLICT(tuan_id,lop_id) DO UPDATE SET tong_gio=excluded.tong_gio, gio_tot=excluded.gio_tot, gio_kha=excluded.gio_kha, gio_tb=excluded.gio_tb, gio_yeu=excluded.gio_yeu`,
        tuan.id, lop.id, gio.tong_gio, gio.gio_tot, gio.gio_kha, gio.gio_tb, gio.gio_yeu);
      }
      db.run("UPDATE bao_cao_lop SET dong = ?, gio = ?, gio_cu = ?, sua_luc = datetime('now','localtime') WHERE id = ?",
        JSON.stringify(dong), gio ? JSON.stringify(gio) : bc.gio, gioCu, bc.id);
    });
    const sau = db.get('SELECT COUNT(*) AS n FROM ghi_nhan WHERE bao_cao_id = ? AND da_xoa = 0', bc.id).n;
    ghiNhatKy(user, 'Sửa báo cáo lớp SAU DUYỆT', `Tuần ${tuan.so_tuan} · ${lop.id}`, `Lý do: ${lyDo}. Số dòng ghi: ${truoc} → ${sau}${gio ? '; cập nhật bảng giờ học' : ''}${moi.length ? `; thêm mã HS ${moi.join(', ')}` : ''}`);
    return { ok: true, so_dong: dong.length, hs_moi: moi };
  });

  /** Hoàn tác duyệt: xoá mềm các dòng đã ghi từ báo cáo, trả bảng giờ học về như trước, báo cáo về trạng thái chờ duyệt. */
  r.post('/api/bao-cao-lop/:id/hoan-tac', { roles: ['bch'] }, ({ user, params }) => {
    batNhiemVu(user, 'duyet', ['bch']);
    const bc = db.get('SELECT * FROM bao_cao_lop WHERE id = ?', params.id);
    if (!bc || bc.trang_thai !== 'da_duyet') throw new HttpError(400, 'Báo cáo này chưa được duyệt');
    const tuan = layTuan(bc.tuan_id); kiemTraNhapTuan(user, tuan);
    db.tx(() => {
      db.run('UPDATE ghi_nhan SET da_xoa = 1 WHERE bao_cao_id = ?', bc.id);
      const cu = bc.gio_cu && JSON.parse(bc.gio_cu);
      if (cu && cu.khong_co) db.run('DELETE FROM hoc_tap_tuan WHERE tuan_id = ? AND lop_id = ?', bc.tuan_id, bc.lop_id);
      else if (cu) db.run('UPDATE hoc_tap_tuan SET tong_gio=?, gio_tot=?, gio_kha=?, gio_tb=?, gio_yeu=? WHERE tuan_id = ? AND lop_id = ?', cu.tong_gio, cu.gio_tot, cu.gio_kha, cu.gio_tb, cu.gio_yeu, bc.tuan_id, bc.lop_id);
      db.run("UPDATE bao_cao_lop SET trang_thai = 'cho_duyet', duyet_boi = NULL, duyet_luc = NULL, gio_cu = NULL WHERE id = ?", bc.id);
    });
    ghiNhatKy(user, 'Hoàn tác duyệt báo cáo lớp', `Tuần ${tuan.so_tuan} · ${bc.lop_id}`);
    return { ok: true };
  });
}

module.exports = { register, TRANG_THAI };
