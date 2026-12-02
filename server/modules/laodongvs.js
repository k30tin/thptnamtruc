'use strict';
// MODULE LAO ĐỘNG – VỆ SINH: biên bản kiểm tra vệ sinh/CSVC (điểm trừ lao động + trực nhật bẩn) và kế hoạch, kết quả lao động.
// Nhập tay hoặc đọc từ ảnh biên bản. Điểm tuần tự tính lại từ các dòng đã lưu.
const db = require('../db');
const { HttpError } = require('../http');
const { ghiNhatKy, kiemTraNhapTuan, batLop, batSo, batNgay, chuoi, batNhiemVu } = require('../tienich');
const { layAnh } = require('../anhchung');

const KET_QUA_LD = ['chua', 'dat', 'khong_dat'];
// Lỗi nề nếp tính cho cả lớp (5 điểm/lớp/lần) có thể phát sinh từ biên bản vệ sinh, bảo vệ CSVC
const LOI_NE_NEP_LOP = ['TRUC_NHAT', 'KHONG_TAT_DIEN', 'HONG_TAI_SAN', 'VE_BAY', 'KE_BAN_GHE', 'CAY_VUON', 'LAY_TROM'];
const hocKy = (v) => batSo(v, 'Học kỳ', { min: 1, max: 2 });
const tuanChuaNgay = (ngay) => db.get('SELECT * FROM tuan WHERE tu_ngay <= ? AND den_ngay >= ?', ngay, ngay);

function register(r) {
  // ---- Biên bản vệ sinh: xem theo học kỳ (nhập từng tuần nằm ở trang Nhập số liệu tuần)
  r.get('/api/ve-sinh/ky', ({ query }) =>
    db.all(`SELECT v.*, t.so_tuan FROM ve_sinh v JOIN tuan t ON t.id = v.tuan_id WHERE t.hoc_ky = ? AND v.da_xoa = 0 ORDER BY v.ngay DESC, v.lop_id`, hocKy(query.hoc_ky)));

  /**
   * Lưu MỘT LẦN KIỂM TRA (một biên bản): ngày, buổi, người kiểm tra, ảnh, các lớp vi phạm.
   * Một ngày được kiểm tra nhiều lần; mỗi lần là một bản ghi riêng, xem lại và huỷ được từng lần.
   * Lần kiểm tra không lớp nào vi phạm vẫn được lưu (ds rỗng) để có lịch sử.
   */
  r.post('/api/ve-sinh/luu-tu-anh', { roles: ['bch'] }, ({ user, body }) => {
    batNhiemVu(user, 'ldvs_cl', ['bch']); // chỉ đồng chí được giao nhập lao động – vệ sinh (1.23.0)
    const anh = body.anh_id ? layAnh(body.anh_id, 've_sinh') : null;
    if (anh && db.get('SELECT 1 FROM lan_kiem_tra WHERE anh_id = ? AND da_xoa = 0', anh.id)) throw new HttpError(409, 'Ảnh biên bản này đã được lưu thành một lần kiểm tra. Muốn sửa thì huỷ lần đó rồi lưu lại.');
    const ngay = batNgay(body.ngay, 'Ngày kiểm tra');
    const t = tuanChuaNgay(ngay);
    if (!t) throw new HttpError(400, `Ngày ${ngay} không thuộc tuần học nào đã tạo (Quản trị → Quản lý tuần)`);
    kiemTraNhapTuan(user, t);
    const ds = Array.isArray(body.ds) ? body.ds : [];
    if (ds.length > 100) throw new HttpError(400, 'Tối đa 100 dòng');
    const diemNn = (ma) => db.get('SELECT diem FROM danh_muc_loi WHERE ma = ?', ma)?.diem ?? 5;
    const daLuu = []; const boQua = []; const thay = new Set(); let lanId;
    db.tx(() => {
      lanId = Number(db.run('INSERT INTO lan_kiem_tra (ngay, buoi, nguoi_kt, anh_id, ghi_chu, tao_boi) VALUES (?,?,?,?,?,?)',
        ngay, chuoi(body.buoi, 30), chuoi(body.nguoi_kt, 80), anh ? anh.id : null, chuoi(body.ghi_chu, 200), user.id).lastInsertRowid);
      for (const it of ds) {
        const lop = batLop(it.lop_id);
        if (thay.has(lop.id)) { boQua.push({ lop_id: lop.id, ly_do: 'Lớp xuất hiện hai lần trong cùng biên bản' }); continue; }
        thay.add(lop.id);
        const nd = chuoi(it.noi_dung, 300) || 'Vi phạm vệ sinh, bảo vệ CSVC (theo biên bản)';
        const truLd = 0; // từ 1.46.5: biên bản vệ sinh chỉ trừ điểm NỀ NẾP, không trừ điểm lao động riêng
        const ma = it.ma_loi_nenep !== undefined ? (it.ma_loi_nenep || null) : (it.tru_nenep ? 'TRUC_NHAT' : null);
        if (ma && !LOI_NE_NEP_LOP.includes(ma)) throw new HttpError(400, `Loại lỗi nề nếp "${ma}" không hợp lệ`);
        let gnId = null;
        if (ma) gnId = Number(db.run('INSERT INTO ghi_nhan (tuan_id,lop_id,ma_loi,so_luong,ngay,ghi_chu,nguoi_ghi) VALUES (?,?,?,?,?,?,?)', t.id, lop.id, ma, 1, ngay, `Biên bản vệ sinh lần #${lanId}: ${nd}`, user.id).lastInsertRowid);
        db.run('INSERT INTO ve_sinh (tuan_id,lop_id,ngay,noi_dung,diem_tru,ghi_nhan_id,nguoi_kt,nguoi_ghi,anh_id,lan_id) VALUES (?,?,?,?,?,?,?,?,?,?)', t.id, lop.id, ngay, nd, truLd, gnId, chuoi(body.nguoi_kt, 80), user.id, anh ? anh.id : null, lanId);
        daLuu.push({ lop_id: lop.id, tuan: t.so_tuan, tru_lao_dong: truLd, tru_ne_nep: ma ? diemNn(ma) : 0 });
      }
      if (anh) db.run("UPDATE tai_lieu_anh SET trang_thai = 'da_luu' WHERE id = ?", anh.id);
    });
    ghiNhatKy(user, 'Lưu lần kiểm tra vệ sinh', `#${lanId} · ${ngay}`, `${daLuu.length} lớp vi phạm`);
    return { lan_id: lanId, tuan: t.so_tuan, da_luu: daLuu, bo_qua: boQua };
  });

  /** Lịch sử các lần kiểm tra trong học kỳ. */
  r.get('/api/ve-sinh/lan', ({ query }) => db.all(`
    SELECT l.*, t.so_tuan, COUNT(v.id) AS so_lop, COALESCE(SUM(m.diem),0) AS tong_tru, GROUP_CONCAT(v.lop_id, ', ') AS ds_lop
    FROM lan_kiem_tra l JOIN tuan t ON t.tu_ngay <= l.ngay AND t.den_ngay >= l.ngay
    LEFT JOIN ve_sinh v ON v.lan_id = l.id AND v.da_xoa = 0
    LEFT JOIN ghi_nhan g ON g.id = v.ghi_nhan_id AND g.da_xoa = 0
    LEFT JOIN danh_muc_loi m ON m.ma = g.ma_loi
    WHERE l.da_xoa = 0 AND t.hoc_ky = ? GROUP BY l.id ORDER BY l.ngay DESC, l.id DESC`, hocKy(query.hoc_ky)));

  /** Mỗi dòng một lớp vi phạm của từng lần kiểm tra: lỗi theo danh mục nề nếp và điểm trừ theo tiêu chí. Lần không lớp nào vi phạm vẫn có một dòng. */
  r.get('/api/ve-sinh/dong', { truc: true }, ({ query }) => db.all(`
    SELECT l.id AS lan_id, l.ngay, l.buoi, l.nguoi_kt, l.anh_id, t.so_tuan, v.id AS dong_id, v.lop_id, g.ma_loi, m.ten AS loi, COALESCE(m.diem, 0) AS diem_tru
    FROM lan_kiem_tra l JOIN tuan t ON t.tu_ngay <= l.ngay AND t.den_ngay >= l.ngay
    LEFT JOIN ve_sinh v ON v.lan_id = l.id AND v.da_xoa = 0
    LEFT JOIN ghi_nhan g ON g.id = v.ghi_nhan_id AND g.da_xoa = 0
    LEFT JOIN danh_muc_loi m ON m.ma = g.ma_loi
    WHERE l.da_xoa = 0 AND t.hoc_ky = ? ORDER BY l.ngay DESC, l.id DESC, v.lop_id`, hocKy(query.hoc_ky)));

  /** Sửa một dòng (một lớp) của lần kiểm tra đã lưu: đổi lớp và/hoặc lỗi nề nếp; điểm trừ theo danh mục lỗi (mã rỗng = không trừ nề nếp). */
  r.put('/api/ve-sinh/dong/:id', { roles: ['bch'] }, ({ user, params, body }) => {
    batNhiemVu(user, 'ldvs_cl', ['bch']); // chỉ đồng chí được giao nhập lao động – vệ sinh (1.23.0)
    const v = db.get('SELECT * FROM ve_sinh WHERE id = ? AND da_xoa = 0 AND lan_id IS NOT NULL', params.id);
    if (!v) throw new HttpError(404, 'Không tìm thấy dòng này');
    const t = db.get('SELECT * FROM tuan WHERE id = ?', v.tuan_id); kiemTraNhapTuan(user, t);
    const lop = batLop(body.lop_id);
    const ma = body.ma_loi_nenep || null;
    if (ma && !LOI_NE_NEP_LOP.includes(ma)) throw new HttpError(400, `Loại lỗi nề nếp "${ma}" không hợp lệ`);
    if (lop.id !== v.lop_id && db.get('SELECT 1 FROM ve_sinh WHERE lan_id = ? AND lop_id = ? AND da_xoa = 0 AND id <> ?', v.lan_id, lop.id, v.id)) throw new HttpError(409, `Lớp ${lop.id} đã có trong lần kiểm tra này`);
    db.tx(() => {
      let gn = v.ghi_nhan_id;
      if (ma && gn) db.run('UPDATE ghi_nhan SET lop_id = ?, ma_loi = ?, da_xoa = 0 WHERE id = ?', lop.id, ma, gn);
      else if (ma) gn = Number(db.run('INSERT INTO ghi_nhan (tuan_id,lop_id,ma_loi,so_luong,ngay,ghi_chu,nguoi_ghi) VALUES (?,?,?,?,?,?,?)', v.tuan_id, lop.id, ma, 1, v.ngay, `Biên bản vệ sinh lần #${v.lan_id}: ${v.noi_dung}`, user.id).lastInsertRowid);
      else if (gn) { db.run('UPDATE ghi_nhan SET da_xoa = 1 WHERE id = ?', gn); gn = null; }
      db.run('UPDATE ve_sinh SET lop_id = ?, ghi_nhan_id = ? WHERE id = ?', lop.id, gn, v.id);
    });
    ghiNhatKy(user, 'Sửa dòng biên bản vệ sinh', `#${v.lan_id} · ${v.ngay}`, `${v.lop_id} → ${lop.id}, lỗi ${ma || 'không trừ nề nếp'}`);
    return { ok: true };
  });

  /** Huỷ một lần kiểm tra: gỡ mọi điểm trừ (lao động và nề nếp) của lần đó. */
  r.del('/api/ve-sinh/lan/:id', { roles: ['bch'] }, ({ user, params }) => {
    batNhiemVu(user, 'ldvs_cl', ['bch']); // chỉ đồng chí được giao nhập lao động – vệ sinh (1.23.0)
    const l = db.get('SELECT * FROM lan_kiem_tra WHERE id = ? AND da_xoa = 0', params.id);
    if (!l) throw new HttpError(404, 'Không tìm thấy lần kiểm tra');
    const t = tuanChuaNgay(l.ngay); if (t) kiemTraNhapTuan(user, t);
    db.tx(() => {
      for (const v of db.all('SELECT id, ghi_nhan_id FROM ve_sinh WHERE lan_id = ? AND da_xoa = 0', l.id)) { db.run('UPDATE ve_sinh SET da_xoa = 1 WHERE id = ?', v.id); if (v.ghi_nhan_id) db.run('UPDATE ghi_nhan SET da_xoa = 1 WHERE id = ?', v.ghi_nhan_id); }
      db.run('UPDATE lan_kiem_tra SET da_xoa = 1 WHERE id = ?', l.id);
      if (l.anh_id) db.run("UPDATE tai_lieu_anh SET trang_thai = 'huy' WHERE id = ?", l.anh_id);
    });
    ghiNhatKy(user, 'Huỷ lần kiểm tra vệ sinh', `#${l.id} · ${l.ngay}`);
    return { ok: true };
  });

  // ---- Kế hoạch & kết quả lao động
  r.get('/api/lao-dong', ({ query }) =>
    db.all('SELECT * FROM lao_dong WHERE hoc_ky = ? AND da_xoa = 0 ORDER BY ngay, lop_id', hocKy(query.hoc_ky)));

  r.post('/api/lao-dong', { roles: ['bch'] }, ({ user, body }) => {
    batNhiemVu(user, 'ldvs_cl', ['bch']); // chỉ đồng chí được giao nhập lao động – vệ sinh (1.23.0)
    const lop = batLop(body.lop_id);
    const nd = chuoi(body.noi_dung, 300);
    if (!nd) throw new HttpError(400, 'Cần ghi nội dung công việc');
    db.run('INSERT INTO lao_dong (ngay,hoc_ky,lop_id,noi_dung,dung_cu,phu_trach,ghi_chu) VALUES (?,?,?,?,?,?,?)',
      batNgay(body.ngay), hocKy(body.hoc_ky), lop.id, nd, chuoi(body.dung_cu, 200), chuoi(body.phu_trach, 100), chuoi(body.ghi_chu, 200));
    ghiNhatKy(user, 'Lên lịch lao động', lop.id, `${body.ngay}: ${nd}`);
    return { ok: true };
  });

  /** Lưu kế hoạch lao động đã duyệt từ ảnh. Học kỳ lấy theo tuần chứa ngày; nếu chưa có tuần thì dùng học kỳ đang chọn. */
  r.post('/api/lao-dong/luu-tu-anh', { roles: ['bch'] }, ({ user, body }) => {
    batNhiemVu(user, 'ldvs_cl', ['bch']); // chỉ đồng chí được giao nhập lao động – vệ sinh (1.23.0)
    const anh = body.anh_id ? layAnh(body.anh_id, 'lao_dong') : null; // không có ảnh = dán bảng từ Excel/Word
    const ds = Array.isArray(body.ds) ? body.ds : [];
    if (!ds.length || ds.length > 150) throw new HttpError(400, 'Danh sách cần từ 1 đến 150 dòng');
    const daLuu = []; const boQua = [];
    db.tx(() => {
      for (const it of ds) {
        const lop = batLop(it.lop_id);
        const nd = chuoi(it.noi_dung, 300);
        if (!nd) { boQua.push({ lop_id: lop.id, ly_do: 'Thiếu nội dung công việc' }); continue; }
        if (!it.ngay) { boQua.push({ lop_id: lop.id, ly_do: 'Thiếu ngày' }); continue; }
        batNgay(it.ngay);
        const t = tuanChuaNgay(it.ngay);
        const hk = t ? t.hoc_ky : (body.hoc_ky ? hocKy(body.hoc_ky) : null);
        if (!hk) { boQua.push({ lop_id: lop.id, ly_do: `Ngày ${it.ngay} chưa thuộc tuần nào, hãy chọn học kỳ` }); continue; }
        if (db.get('SELECT 1 FROM lao_dong WHERE ngay=? AND lop_id=? AND noi_dung=? AND da_xoa=0', it.ngay, lop.id, nd)) { boQua.push({ lop_id: lop.id, ly_do: 'Đã có buổi lao động giống hệt' }); continue; }
        db.run('INSERT INTO lao_dong (ngay,hoc_ky,lop_id,noi_dung,dung_cu,phu_trach,anh_id) VALUES (?,?,?,?,?,?,?)', it.ngay, hk, lop.id, nd, chuoi(it.dung_cu, 200), chuoi(it.phu_trach, 100), anh ? anh.id : null);
        daLuu.push({ lop_id: lop.id, ngay: it.ngay });
      }
      if (daLuu.length && anh) db.run("UPDATE tai_lieu_anh SET trang_thai = 'da_luu' WHERE id = ?", anh.id);
    });
    ghiNhatKy(user, 'Lưu kế hoạch lao động', anh ? `ảnh #${anh.id}` : 'dán bảng', `${daLuu.length} buổi, ${boQua.length} dòng bỏ qua`);
    return { da_luu: daLuu, bo_qua: boQua };
  });

  r.put('/api/lao-dong/:id', { roles: ['bch'] }, ({ user, params, body }) => {
    batNhiemVu(user, 'ldvs_cl', ['bch']); // chỉ đồng chí được giao nhập lao động – vệ sinh (1.23.0)
    const l = db.get('SELECT * FROM lao_dong WHERE id = ? AND da_xoa = 0', params.id);
    if (!l) throw new HttpError(404, 'Không tìm thấy buổi lao động');
    if (!KET_QUA_LD.includes(body.ket_qua)) throw new HttpError(400, 'Kết quả không hợp lệ');
    db.run('UPDATE lao_dong SET ket_qua = ?, ghi_chu = ? WHERE id = ?', body.ket_qua, chuoi(body.ghi_chu ?? l.ghi_chu, 200), l.id);
    ghiNhatKy(user, 'Cập nhật kết quả lao động', l.lop_id, `${l.ngay}: ${body.ket_qua}`);
    return { ok: true };
  });

  r.del('/api/lao-dong/:id', { roles: ['bch'] }, ({ user, params }) => {
    batNhiemVu(user, 'ldvs_cl', ['bch']); // chỉ đồng chí được giao nhập lao động – vệ sinh (1.23.0)
    db.run('UPDATE lao_dong SET da_xoa = 1 WHERE id = ?', params.id);
    ghiNhatKy(user, 'Xoá buổi lao động', params.id);
    return { ok: true };
  });
}

module.exports = { register };
