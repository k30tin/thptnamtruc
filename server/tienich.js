'use strict';
// Tiện ích dùng chung cho các module: nhật ký thao tác, kiểm tra quyền, kiểm tra dữ liệu vào.
const db = require('./db');
const { HttpError } = require('./http');

function ghiNhatKy(user, hanhDong, doiTuong = '', chiTiet = '') {
  db.run('INSERT INTO nhat_ky (nguoi_dung_id, ten, hanh_dong, doi_tuong, chi_tiet) VALUES (?,?,?,?,?)',
    user ? user.id : null, user ? `${user.ho_ten} (${user.ten_dang_nhap})` : 'Hệ thống', hanhDong, doiTuong, typeof chiTiet === 'string' ? chiTiet : JSON.stringify(chiTiet));
}

// ===== HẠN NHẬP / HẠN DUYỆT mỗi tuần (sếp chốt 07/11/2026): nhập học tập, nề nếp xong trước 17h thứ Sáu; duyệt thi đua trước 21h thứ Sáu.
// Sửa được ở Cấu hình: han_nhap_thu (2–8, 8 = Chủ nhật), han_nhap_gio, han_duyet_gio (HH:MM).
const HAN_MAC_DINH = { han_nhap_thu: 6, han_nhap_gio: '17:00', han_duyet_gio: '21:00' };
function layHan() {
  const o = { ...HAN_MAC_DINH };
  for (const r of db.all("SELECT khoa, gia_tri FROM cau_hinh WHERE khoa IN ('han_nhap_thu','han_nhap_gio','han_duyet_gio')")) { try { o[r.khoa] = JSON.parse(r.gia_tri); } catch { /* giữ mặc định */ } }
  return o;
}
const hai = (n) => String(n).padStart(2, '0');
const chuoiLuc = (d) => `${d.getFullYear()}-${hai(d.getMonth() + 1)}-${hai(d.getDate())} ${hai(d.getHours())}:${hai(d.getMinutes())}`;
/** Hạn của một tuần: ngày (thứ trong tuần tính từ tu_ngay = thứ Hai) + giờ. Trả chuỗi "YYYY-MM-DD HH:MM" (giờ máy chủ) và cờ đã quá hạn. */
function hanTuan(tuan, luc = new Date()) {
  const h = layHan();
  const [y, m, d] = String(tuan.tu_ngay).split('-').map(Number);
  const thu = Math.min(Math.max(Math.round(Number(h.han_nhap_thu) || 6), 2), 8);
  const dat = (gio) => { const [hh, mm] = String(gio || '17:00').split(':').map(Number); return new Date(y, m - 1, d + (thu - 2), hh || 0, mm || 0, 0); };
  const nhap = dat(h.han_nhap_gio); const duyet = dat(h.han_duyet_gio);
  return { han_nhap: chuoiLuc(nhap), han_duyet: chuoiLuc(duyet), qua_han_nhap: luc > nhap, qua_han_duyet: luc > duyet, thu, gio_nhap: h.han_nhap_gio, gio_duyet: h.han_duyet_gio };
}
const thuVN = (thu) => (thu === 8 ? 'Chủ nhật' : `thứ ${['', '', 'Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy'][thu]}`);
const moTaHan = (han, loai = 'nhap') => `${loai === 'nhap' ? han.gio_nhap : han.gio_duyet} ${thuVN(han.thu)} ${han[loai === 'nhap' ? 'han_nhap' : 'han_duyet'].slice(0, 10).split('-').reverse().join('/')}`;

// ===== NHIỆM VỤ được giao (sếp chốt 07/11/2026): 1 đồng chí BCH duyệt thi đua tuần; 1 đồng chí nhập lao động – vệ sinh, chất lượng thi (nhận số liệu từ BGH).
// Chưa giao cho ai thì giữ quyền mặc định như cũ (để web không bị tắc khi mới cập nhật). Quản trị viên luôn làm được.
const NHIEM_VU = { duyet: 'Duyệt thi đua tuần', ldvs_cl: 'Nhập lao động – vệ sinh, chất lượng thi' };
const coNv = (u, nv) => String(u?.nhiem_vu || '').split(',').includes(nv);
const nguoiCoNv = (nv) => db.all("SELECT id, ho_ten, ten_dang_nhap, nhiem_vu FROM nguoi_dung WHERE hoat_dong = 1 AND vai_tro != 'admin' AND nhiem_vu != ''").filter((u) => coNv(u, nv));
/** true nếu user được làm việc của nhiệm vụ nv. macDinh: các vai trò được làm khi CHƯA giao cho ai. */
function duocLamNv(user, nv, macDinh) {
  if (!user) return false;
  if (user.vai_tro === 'admin') return true;
  const ai = nguoiCoNv(nv);
  return ai.length ? ai.some((u) => u.id === user.id) : macDinh.includes(user.vai_tro);
}
function batNhiemVu(user, nv, macDinh) {
  if (duocLamNv(user, nv, macDinh)) return;
  const ai = nguoiCoNv(nv);
  throw new HttpError(403, ai.length ? `Việc "${NHIEM_VU[nv]}" đã được giao cho đ/c ${ai.map((u) => u.ho_ten).join(', ')}. Tài khoản của bạn chỉ xem được.` : 'Tài khoản không có quyền thực hiện chức năng này');
}

/** Ai được nhập số liệu tuần: admin, BCH Đoàn; lớp trực tuần đó (GVCN hoặc cán sự của lớp trực — chỉ trước hạn 17h thứ Sáu). Tuần đã khoá: chỉ admin. */
function kiemTraNhapTuan(user, tuan) {
  if (!tuan) throw new HttpError(404, 'Không tìm thấy tuần');
  if (tuan.khoa && user.vai_tro !== 'admin') throw new HttpError(403, 'Tuần này đã khoá số liệu, chỉ quản trị viên được sửa');
  if (user.vai_tro === 'admin' || user.vai_tro === 'bch') return;
  if (user.vai_tro === 'gvcn' && tuan.lop_truc && tuan.lop_truc === user.lop_id) {
    const han = hanTuan(tuan);
    if (han.qua_han_nhap) throw new HttpError(403, `Đã quá hạn nhập của tuần ${tuan.so_tuan} (${moTaHan(han)}). Cần sửa thì báo BCH Đoàn trường.`);
    return;
  }
  throw new HttpError(403, 'Bạn không có quyền nhập số liệu cho tuần này (chỉ BCH Đoàn và lớp trực tuần)');
}

const layTuan = (id) => db.get('SELECT * FROM tuan WHERE id = ?', id);
function bat(tuan, id) { if (!tuan) throw new HttpError(404, `Không tìm thấy tuần ${id ?? ''}`); return tuan; }

function batLop(id) {
  const l = db.get('SELECT * FROM lop WHERE id = ?', id);
  if (!l) throw new HttpError(400, `Không có lớp "${id}"`);
  return l;
}
function batSo(v, ten, { min = -1e9, max = 1e9 } = {}) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, `${ten} không hợp lệ`);
  return n;
}
function batNgay(v, ten = 'Ngày') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) || Number.isNaN(Date.parse(v))) throw new HttpError(400, `${ten} không hợp lệ (định dạng năm-tháng-ngày)`);
  return v;
}
const homNay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const chuoi = (v, max = 500) => String(v ?? '').trim().slice(0, max);

/** Việc nguy hiểm (khôi phục, xoá sao lưu): chỉ quản trị viên, và phải gõ lại mật khẩu của chính mình. */
function xacMinhQuanTri(user, matKhau) {
  const A = require('./auth');
  const u = user && db.get('SELECT * FROM nguoi_dung WHERE id = ?', user.id);
  if (!u || u.vai_tro !== 'admin' || !u.hoat_dong) throw new HttpError(403, 'Chỉ quản trị viên mới làm được việc này');
  if (!A.kiemMatKhau(String(matKhau || ''), u.mat_khau)) { ghiNhatKy(user, 'Nhập sai mật khẩu xác minh', 'việc quản trị'); throw new HttpError(400, 'Mật khẩu quản trị viên chưa đúng'); }
}

module.exports = { layHan, hanTuan, moTaHan, NHIEM_VU, coNv, nguoiCoNv, duocLamNv, batNhiemVu, xacMinhQuanTri, ghiNhatKy, kiemTraNhapTuan, layTuan, bat, batLop, batSo, batNgay, homNay, chuoi };
