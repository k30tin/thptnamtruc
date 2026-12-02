'use strict';
// MODULE HỘI THI: kết quả hội thi, ngoại khoá của từng lớp → cộng/trừ điểm học kỳ. Nhập tay hoặc đọc từ ảnh thông báo kết quả.
const db = require('../db');
const E = require('../engine');
const S = require('../scoring');
const { HttpError } = require('../http');
const TX = require('../trichxuat');
const { ghiNhatKy, batLop, batSo, chuoi } = require('../tienich');
const { layAnh } = require('../anhchung');

const KET_QUA_HD = ['nhat', 'nhi', 'ba', 'kk', 'nam', 'tren_tb', 'tham_gia', 'xung_phong', 'khong_tham_gia'];
const hocKy = (v) => batSo(v, 'Học kỳ', { min: 1, max: 2 });

/** Một lớp, một nội dung: 1 dòng giải/kết quả + (riêng) 1 dòng xung phong gửi bài — hai loại không chặn nhau. */
const daCo = (hk, lop, nd, kq) => !!db.get("SELECT 1 FROM hoat_dong WHERE hoc_ky=? AND lop_id=? AND noi_dung=? AND da_xoa=0 AND (ket_qua='xung_phong') = ?", hk, lop, nd, kq === 'xung_phong' ? 1 : 0);

function register(r) {
  r.get('/api/hoat-dong', ({ query }) =>
    db.all('SELECT * FROM hoat_dong WHERE hoc_ky = ? AND da_xoa = 0 ORDER BY noi_dung, lop_id', hocKy(query.hoc_ky)));

  r.post('/api/hoat-dong', { roles: ['bch'] }, ({ user, body }) => {
    const hk = hocKy(body.hoc_ky); const lop = batLop(body.lop_id);
    const nd = chuoi(body.noi_dung, 150);
    if (!nd) throw new HttpError(400, 'Cần ghi tên nội dung thi/hoạt động');
    if (!KET_QUA_HD.includes(body.ket_qua)) throw new HttpError(400, 'Kết quả không hợp lệ');
    if (daCo(hk, lop.id, nd, body.ket_qua))
      throw new HttpError(409, body.ket_qua === 'xung_phong' ? `Lớp ${lop.id} đã được ghi xung phong gửi bài cho "${nd}" rồi.` : `Lớp ${lop.id} đã có kết quả cho nội dung "${nd}". Mỗi nội dung chỉ tính giải cao nhất; hãy bấm "Chỉnh sửa" ở dòng đó trong "Kết quả đã lưu" để đổi giải.`);
    db.run('INSERT INTO hoat_dong (hoc_ky,lop_id,noi_dung,ket_qua,ghi_chu,nguoi_ghi) VALUES (?,?,?,?,?,?)', hk, lop.id, nd, body.ket_qua, chuoi(body.ghi_chu, 200), user.id);
    ghiNhatKy(user, 'Ghi kết quả hoạt động', `${lop.id} · HK${hk}`, `${nd}: ${body.ket_qua}`);
    return { ok: true };
  });

  /** Sửa kết quả (giải) của một lớp trong một nội dung đã lưu (1.63.0). Điểm học kỳ tính trực tiếp từ bảng này nên tự cập nhật. Dòng "xung phong" không đổi loại (chỉ xoá). */
  r.put('/api/hoat-dong/:id', { roles: ['bch'] }, ({ user, params, body }) => {
    const h = db.get('SELECT * FROM hoat_dong WHERE id = ? AND da_xoa = 0', params.id);
    if (!h) throw new HttpError(404, 'Không tìm thấy');
    if (!KET_QUA_HD.includes(body.ket_qua)) throw new HttpError(400, 'Kết quả không hợp lệ');
    if (h.ket_qua === 'xung_phong' || body.ket_qua === 'xung_phong')
      throw new HttpError(400, 'Dòng xung phong gửi bài không đổi sang loại khác được. Hãy xoá dòng này rồi ghi lại nếu cần.');
    if (h.ket_qua === body.ket_qua) return { ok: true, doi: false };
    db.run('UPDATE hoat_dong SET ket_qua = ? WHERE id = ?', body.ket_qua, h.id);
    ghiNhatKy(user, 'Sửa kết quả hoạt động', `${h.lop_id} · HK${h.hoc_ky}`, `${h.noi_dung}: ${h.ket_qua} → ${body.ket_qua}`);
    return { ok: true, doi: true };
  });

  r.del('/api/hoat-dong/:id', { roles: ['bch'] }, ({ user, params }) => {
    const h = db.get('SELECT * FROM hoat_dong WHERE id = ? AND da_xoa = 0', params.id);
    if (!h) throw new HttpError(404, 'Không tìm thấy');
    db.run('UPDATE hoat_dong SET da_xoa = 1 WHERE id = ?', h.id);
    ghiNhatKy(user, 'Xoá kết quả hoạt động', h.lop_id, h.noi_dung);
    return { ok: true };
  });

  /** Đọc bảng "Lớp – Xếp thứ" dán từ Word/Excel/gõ tay thành bản nháp để duyệt (không lưu gì). */
  r.post('/api/hoat-dong/doc-bang', { roles: ['bch'] }, ({ body }) => {
    const ban = TX.docBangChu(String(body.text || '').slice(0, 20000), new Set(E.dsLop().map((l) => l.id)), E.layCauHinh().xep_thu_sang_giai || TX.XEP_THU_MAC_DINH);
    if (!ban.ds.length) throw new HttpError(400, 'Không thấy dòng nào có tên lớp (ví dụ 12A6) trong nội dung dán');
    return ban;
  });

  /** Lưu bảng đã duyệt từ ảnh: tạo kết quả cho từng lớp và trả về điểm lớp được cộng/trừ. */
  r.post('/api/hoat-dong/luu-tu-anh', { roles: ['bch'] }, ({ user, body }) => {
    const hk = hocKy(body.hoc_ky);
    const anh = body.anh_id ? layAnh(body.anh_id, 'hoi_thi') : null; // không có ảnh = dán bảng
    const nd = chuoi(body.noi_dung, 150);
    if (!nd) throw new HttpError(400, 'Cần ghi tên nội dung thi/hoạt động');
    const ds = Array.isArray(body.ds) ? body.ds : [];
    if (!ds.length || ds.length > 40) throw new HttpError(400, 'Danh sách lớp cần từ 1 đến 40 dòng');
    const cfg = E.layCauHinh(); const daLuu = []; const boQua = []; const thay = new Set();
    db.tx(() => {
      for (const it of ds) {
        const lop = batLop(it.lop_id);
        if (!KET_QUA_HD.includes(it.ket_qua)) throw new HttpError(400, `Kết quả của lớp ${lop.id} không hợp lệ`);
        if (thay.has(lop.id)) { boQua.push({ lop_id: lop.id, ly_do: 'Lớp xuất hiện hai lần' }); continue; }
        thay.add(lop.id);
        if (daCo(hk, lop.id, nd, it.ket_qua)) { boQua.push({ lop_id: lop.id, ly_do: 'Đã có kết quả cho nội dung này' }); continue; }
        db.run('INSERT INTO hoat_dong (hoc_ky,lop_id,noi_dung,ket_qua,ghi_chu,nguoi_ghi,anh_id) VALUES (?,?,?,?,?,?,?)', hk, lop.id, nd, it.ket_qua, chuoi(it.ghi_chu, 200), user.id, anh ? anh.id : null);
        daLuu.push({ lop_id: lop.id, ket_qua: it.ket_qua, diem_lop: S.diemHoatDong(it.ket_qua, cfg, 'lop'), diem_gvcn: S.diemHoatDong(it.ket_qua, cfg, 'gvcn') });
      }
      if (anh) db.run("UPDATE tai_lieu_anh SET trang_thai = 'da_luu' WHERE id = ?", anh.id);
    });
    ghiNhatKy(user, 'Lưu kết quả hội thi', `${anh ? 'ảnh #' + anh.id : 'dán bảng'} · HK${hk}`, `${nd}: ${daLuu.length} lớp`);
    return { da_luu: daLuu, bo_qua: boQua };
  });
}

module.exports = { register };
