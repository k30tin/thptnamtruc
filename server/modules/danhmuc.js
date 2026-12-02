'use strict';
// MODULE DANH MỤC & CẤU HÌNH: lớp, danh mục lỗi/điểm, tiêu chí GVCN, hằng số thi đua. Chỉ admin được sửa.
const db = require('../db');
const E = require('../engine');
const { HttpError } = require('../http');
const { ghiNhatKy, chuoi, batSo } = require('../tienich');

const SO = ['diem_goc', 'he_so_dai_tra', 'he_so_lop_chon', 'nhan_hoc_tap', 'diem_goc_ld', 'top_tien_tien', 'hk_tot_min', 'hl_a_min', 'hl_b_min',
  'xung_phong', 'khong_tham_gia', 'moc_hang_gvcn', 'buoc_hang_gvcn', 'tien_bac_chat_luong', 'nguong_muon_phe_binh', 'nguong_muon_kiem_diem', 'nguong_nghi_kp_phe_binh'];
const CHUOI = ['truong', 'nam_hoc'];
const GIO = ['han_nhap_gio', 'han_duyet_gio']; // hạn giờ HH:MM (1.23.0)
const BANG_GIAI = ['giai_lop', 'giai_gvcn'];

function register(r) {
  r.get('/api/lop', { truc: true }, () => db.all('SELECT * FROM lop ORDER BY thu_tu'));

  /** Tên lớp: 2–12 ký tự, bỏ khoảng trắng, viết hoa; không trùng tên hay mã lớp khác. */
  const chuanTenLop = (v, boQuaId) => {
    const ten = chuoi(v, 12).replace(/\s+/g, '').toUpperCase();
    if (ten.length < 2) throw new HttpError(400, 'Tên lớp cần từ 2 ký tự (ví dụ 10A12)');
    if (!/^[0-9A-ZÀ-Ỹ_.\-]+$/.test(ten)) throw new HttpError(400, 'Tên lớp chỉ gồm chữ, số, dấu gạch ngang');
    if (db.get('SELECT 1 FROM lop WHERE (id = ? OR ten = ?) AND id <> ?', ten, ten, boQuaId || '')) throw new HttpError(400, `Đã có lớp ${ten}`);
    return ten;
  };
  /** Sắp lại thứ tự: theo khối, trong khối giữ thứ tự cũ, lớp mới nằm cuối khối. */
  const sapLaiThuTu = () => {
    db.all('SELECT id FROM lop ORDER BY khoi, thu_tu, id').forEach((l, i) => db.run('UPDATE lop SET thu_tu = ? WHERE id = ?', i + 1, l.id));
  };
  const BANG_THEO_LOP = ['hs', 'ghi_nhan', 'hoc_tap_tuan', 'ghi_de_tuan', 've_sinh', 'lao_dong', 'hoat_dong', 'gvcn_ghi', 'ket_qua_hk', 'chat_luong', 'diem_mon', 'khieu_nai'];

  r.post('/api/lop', { roles: [] }, ({ user, body }) => {
    const khoi = batSo(body.khoi, 'Khối', { min: 10, max: 12 });
    if (!Number.isInteger(khoi)) throw new HttpError(400, 'Khối chỉ là 10, 11 hoặc 12');
    const ten = chuanTenLop(body.ten);
    db.tx(() => {
      db.run('INSERT INTO lop (id,khoi,ten,nhom,lop_chon,si_so,thu_tu) VALUES (?,?,?,?,?,?,9999)', ten, khoi, ten, '', body.lop_chon ? 1 : 0, 0);
      sapLaiThuTu();
    });
    ghiNhatKy(user, 'Thêm lớp', ten, `khối ${khoi}`);
    return { ok: true, id: ten };
  });

  /** Đổi tên hiển thị của lớp. Mã nội bộ (và mã học sinh) giữ nguyên để dữ liệu cũ không bị mất. */
  r.put('/api/lop/:id/doi-ten', { roles: [] }, ({ user, params, body }) => {
    const l = db.get('SELECT * FROM lop WHERE id = ?', params.id);
    if (!l) throw new HttpError(404, 'Không tìm thấy lớp');
    const ten = chuanTenLop(body.ten, l.id);
    db.run('UPDATE lop SET ten = ? WHERE id = ?', ten, l.id);
    ghiNhatKy(user, 'Đổi tên lớp', l.id, `${l.ten} → ${ten}`);
    return { ok: true };
  });

  /** Xem lớp sắp xoá đang có bao nhiêu dữ liệu. */
  r.get('/api/lop/:id/du-lieu', { roles: [] }, ({ params }) => {
    const l = db.get('SELECT * FROM lop WHERE id = ?', params.id);
    if (!l) throw new HttpError(404, 'Không tìm thấy lớp');
    const dem = {}; for (const b of BANG_THEO_LOP) dem[b] = db.get(`SELECT COUNT(*) n FROM ${b} WHERE lop_id = ?`, l.id).n;
    return { lop: l.ten, so_hs: dem.hs, so_ghi_nhan: dem.ghi_nhan, so_dong_khac: Object.entries(dem).filter(([k]) => k !== 'hs' && k !== 'ghi_nhan').reduce((s, [, n]) => s + n, 0) };
  });

  /** Xoá lớp và toàn bộ dữ liệu của lớp. Phải gõ đúng tên lớp để xác nhận; tự sao lưu trước. */
  r.del('/api/lop/:id', { roles: [] }, ({ user, params, body }) => {
    const l = db.get('SELECT * FROM lop WHERE id = ?', params.id);
    if (!l) throw new HttpError(404, 'Không tìm thấy lớp');
    if (String(body.xac_nhan || '').trim().toUpperCase() !== l.ten) throw new HttpError(400, `Để xoá, hãy gõ đúng tên lớp: ${l.ten}`);
    const sl = require('./hethong').taoBanSaoLuu(`truoc-xoa-lop-${l.id}`);
    db.tx(() => {
      for (const b of BANG_THEO_LOP) db.run(`DELETE FROM ${b} WHERE lop_id = ?`, l.id);
      db.run('DELETE FROM phien WHERE nguoi_dung_id IN (SELECT id FROM nguoi_dung WHERE lop_id = ?)', l.id);
      db.run('DELETE FROM nguoi_dung WHERE lop_id = ?', l.id);
      db.run('UPDATE tuan SET lop_truc = NULL WHERE lop_truc = ?', l.id);
      db.run('DELETE FROM lop WHERE id = ?', l.id);
      sapLaiThuTu();
    });
    ghiNhatKy(user, 'Xoá lớp', l.id, `đã sao lưu ${sl.ten}`);
    return { ok: true, sao_luu: sl.ten };
  });

  r.put('/api/lop/:id', { roles: [] }, ({ user, params, body }) => {
    const l = db.get('SELECT * FROM lop WHERE id = ?', params.id);
    if (!l) throw new HttpError(404, 'Không tìm thấy lớp');
    const nhom = body.nhom === undefined ? l.nhom : chuoi(body.nhom, 1).toUpperCase();
    if (!['', 'A', 'B'].includes(nhom)) throw new HttpError(400, 'Nhóm chỉ là A, B hoặc để trống');
    db.run('UPDATE lop SET nhom = ?, lop_chon = ?, gvcn = ?, si_so = ? WHERE id = ?', nhom,
      body.lop_chon === undefined ? l.lop_chon : (body.lop_chon ? 1 : 0), chuoi(body.gvcn ?? l.gvcn, 80),
      body.si_so === undefined ? l.si_so : batSo(body.si_so, 'Sĩ số', { min: 0, max: 100 }), l.id);
    ghiNhatKy(user, 'Sửa thông tin lớp', l.id, body);
    return { ok: true };
  });

  r.get('/api/cau-hinh', { truc: true }, () => ({ ...require('../tienich').layHan(), ...E.layCauHinh() }));

  r.put('/api/cau-hinh', { roles: [] }, ({ user, body }) => {
    db.tx(() => {
      for (const [k, v] of Object.entries(body)) {
        let val;
        if (SO.includes(k)) val = batSo(v, k);
        else if (CHUOI.includes(k)) val = chuoi(v, 120);
        else if (GIO.includes(k)) { val = chuoi(v, 5); if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(val)) throw new HttpError(400, 'Giờ hạn phải dạng HH:MM, VD 17:00'); }
        else if (k === 'han_nhap_thu') val = batSo(v, 'Thứ của hạn nhập', { min: 2, max: 8 });
        else if (BANG_GIAI.includes(k)) {
          if (typeof v !== 'object' || !v) throw new HttpError(400, `${k} không hợp lệ`);
          val = {}; for (const g of ['nhat', 'nhi', 'ba', 'kk', 'nam', 'tren_tb']) val[g] = batSo(v[g] ?? (g === 'nam' ? (k === 'giai_lop' ? 3 : 0.5) : v[g]), `${k}.${g}`);
        } else if (k === 'quy_doi_gvcn') {
          if (!Array.isArray(v) || !v.length) throw new HttpError(400, 'Bảng quy đổi GVCN không hợp lệ');
          val = v.map((b) => ({ den: batSo(b.den, 'Hạng đến', { min: 1, max: 200 }), diem: batSo(b.diem, 'Điểm quy đổi') })).sort((a, b) => a.den - b.den);
        } else continue;
        db.run('INSERT INTO cau_hinh VALUES (?,?) ON CONFLICT(khoa) DO UPDATE SET gia_tri = excluded.gia_tri', k, JSON.stringify(val));
      }
    });
    ghiNhatKy(user, 'Sửa cấu hình thi đua', '', body);
    return E.layCauHinh();
  });

  r.get('/api/danh-muc-loi', { truc: true }, () => db.all('SELECT * FROM danh_muc_loi ORDER BY thu_tu'));

  r.put('/api/danh-muc-loi/:ma', { roles: [] }, ({ user, params, body }) => {
    const m = db.get('SELECT * FROM danh_muc_loi WHERE ma = ?', params.ma);
    if (!m) throw new HttpError(404, 'Không tìm thấy mục');
    let thamSo = m.tham_so;
    if (m.kieu === 'bac' && body.tham_so) {
      const t = body.tham_so; thamSo = JSON.stringify({ duoi5: batSo(t.duoi5, 'Dưới 5 HS', { min: 0 }), tu5: batSo(t.tu5, 'Từ 5 HS', { min: 0 }), ...(t.tu11 != null && t.tu11 !== '' ? { tu11: batSo(t.tu11, 'Từ 11 HS', { min: 0 }) } : {}) });
    }
    if (body.chi_truc !== undefined) db.run('UPDATE danh_muc_loi SET chi_truc = ? WHERE ma = ?', body.chi_truc ? 1 : 0, m.ma);
    db.run('UPDATE danh_muc_loi SET ten = ?, diem = ?, ghi_chu = ?, muc_do = ?, ky_luat = ?, dien_thoai = ?, phap_luat = ?, hoat_dong = ?, tham_so = ? WHERE ma = ?',
      chuoi(body.ten ?? m.ten, 300), body.diem === undefined ? m.diem : batSo(body.diem, 'Điểm', { min: 0, max: 1000 }), chuoi(body.ghi_chu ?? m.ghi_chu, 500),
      body.muc_do === undefined ? m.muc_do : batSo(body.muc_do, 'Mức độ', { min: 1, max: 3 }),
      body.ky_luat === undefined ? m.ky_luat : (body.ky_luat ? 1 : 0), body.dien_thoai === undefined ? m.dien_thoai : (body.dien_thoai ? 1 : 0),
      body.phap_luat === undefined ? m.phap_luat : (body.phap_luat ? 1 : 0), body.hoat_dong === undefined ? m.hoat_dong : (body.hoat_dong ? 1 : 0), thamSo, m.ma);
    ghiNhatKy(user, 'Sửa danh mục lỗi/điểm', m.ma, body);
    return { ok: true };
  });

  r.get('/api/tieu-chi-gvcn', { truc: true }, () => db.all('SELECT * FROM tieu_chi_gvcn ORDER BY thu_tu'));

  r.put('/api/tieu-chi-gvcn/:ma', { roles: [] }, ({ user, params, body }) => {
    const m = db.get('SELECT * FROM tieu_chi_gvcn WHERE ma = ?', params.ma);
    if (!m) throw new HttpError(404, 'Không tìm thấy tiêu chí');
    db.run('UPDATE tieu_chi_gvcn SET ten = ?, diem = ?, hoat_dong = ? WHERE ma = ?', chuoi(body.ten ?? m.ten, 300),
      body.diem === undefined ? m.diem : batSo(body.diem, 'Điểm', { min: -500, max: 500 }), body.hoat_dong === undefined ? m.hoat_dong : (body.hoat_dong ? 1 : 0), m.ma);
    ghiNhatKy(user, 'Sửa tiêu chí GVCN', m.ma, body);
    return { ok: true };
  });
}

module.exports = { register };
