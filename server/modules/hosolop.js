'use strict';
// MODULE HỒ SƠ LỚP & GVCN: điểm GVCN nhập tay, kết quả cuối học kỳ, chất lượng thi.
// (Hội thi → hoithi.js; lao động – vệ sinh → laodongvs.js; ảnh biên bản → anh.js)
const db = require('../db');
const { HttpError } = require('../http');
const { ghiNhatKy, batLop, batSo, batNgay, chuoi, batNhiemVu } = require('../tienich');

const hocKy = (v) => batSo(v, 'Học kỳ', { min: 1, max: 2 });

/** Ai theo dõi tiêu chí nào thì người đó (hoặc admin) mới ghi được. */
function kiemTraQuyenTieuChi(user, tc) {
  if (user.vai_tro === 'admin') return;
  const ok = ((tc.theo_doi === 'BGH' || tc.theo_doi === 'Chuyên môn') && user.vai_tro === 'bgh')
    || ((tc.theo_doi === 'Đoàn trường' || tc.theo_doi === 'Ban LĐ') && user.vai_tro === 'bch');
  if (!ok) throw new HttpError(403, `Tiêu chí này do "${tc.theo_doi}" theo dõi, tài khoản của bạn không được ghi`);
}

function register(r) {
  // ---- Điểm GVCN nhập tay (các mục không có công thức tự động)
  r.get('/api/gvcn-ghi', ({ user, query }) => {
    const dk = ['g.hoc_ky = ?', 'g.da_xoa = 0']; const p = [hocKy(query.hoc_ky)];
    if (user.vai_tro === 'gvcn') { dk.push('g.lop_id = ?'); p.push(user.lop_id); }
    else if (query.lop_id) { dk.push('g.lop_id = ?'); p.push(query.lop_id); }
    return db.all(`SELECT g.*, t.ten, t.diem AS diem_don, t.theo_doi, t.muc FROM gvcn_ghi g JOIN tieu_chi_gvcn t ON t.ma = g.ma_tieu_chi
      WHERE ${dk.join(' AND ')} ORDER BY g.ngay DESC, g.id DESC`, ...p);
  });

  r.post('/api/gvcn-ghi', { roles: ['bgh', 'bch'] }, ({ user, body }) => {
    const hk = hocKy(body.hoc_ky); const lop = batLop(body.lop_id);
    const tc = db.get('SELECT * FROM tieu_chi_gvcn WHERE ma = ? AND hoat_dong = 1', body.ma_tieu_chi);
    if (!tc) throw new HttpError(400, 'Tiêu chí không tồn tại');
    if (tc.tu_dong) throw new HttpError(400, 'Tiêu chí này hệ thống tự tính từ module khác, không nhập tay');
    kiemTraQuyenTieuChi(user, tc);
    db.run('INSERT INTO gvcn_ghi (hoc_ky,lop_id,ma_tieu_chi,so_lan,ngay,ghi_chu,nguoi_ghi) VALUES (?,?,?,?,?,?,?)',
      hk, lop.id, tc.ma, batSo(body.so_lan ?? 1, 'Số lần', { min: 0.5, max: 50 }), batNgay(body.ngay), chuoi(body.ghi_chu, 300), user.id);
    ghiNhatKy(user, 'Ghi điểm GVCN', `${lop.id} · HK${hk}`, `${tc.ma} ${tc.ten}`);
    return { ok: true };
  });

  r.del('/api/gvcn-ghi/:id', { roles: ['bgh', 'bch'] }, ({ user, params }) => {
    const g = db.get('SELECT g.*, t.theo_doi FROM gvcn_ghi g JOIN tieu_chi_gvcn t ON t.ma = g.ma_tieu_chi WHERE g.id = ? AND g.da_xoa = 0', params.id);
    if (!g) throw new HttpError(404, 'Không tìm thấy');
    kiemTraQuyenTieuChi(user, g);
    db.run('UPDATE gvcn_ghi SET da_xoa = 1 WHERE id = ?', g.id);
    ghiNhatKy(user, 'Xoá điểm GVCN', g.lop_id, g.ma_tieu_chi);
    return { ok: true };
  });

  // ---- Kết quả cuối học kỳ của lớp (phục vụ xét lớp tiên tiến)
  r.get('/api/ket-qua-hk', ({ query }) => db.all('SELECT * FROM ket_qua_hk WHERE hoc_ky = ?', hocKy(query.hoc_ky)));

  r.put('/api/ket-qua-hk', { roles: ['bgh', 'bch'] }, ({ user, body }) => {
    const hk = hocKy(body.hoc_ky); const lop = batLop(body.lop_id);
    const ct = chuoi(body.cong_tac_doan, 1).toUpperCase();
    if (!['', 'A', 'B', 'C'].includes(ct)) throw new HttpError(400, 'Công tác Đoàn xếp loại A, B hoặc C');
    const pt = (v, ten) => (v === '' || v == null ? null : batSo(v, ten, { min: 0, max: 100 }));
    const cu = db.get('SELECT * FROM ket_qua_hk WHERE hoc_ky = ? AND lop_id = ?', hk, lop.id) || {};
    // BCH Đoàn chỉ sửa công tác Đoàn; BGH/admin sửa phần còn lại.
    const bch = user.vai_tro === 'bch';
    const moi = bch
      ? { ct, tot: cu.tl_hk_tot ?? null, cd: cu.tl_hk_cd ?? null, hl: cu.tl_hl_tot_kha ?? null, kl: cu.hs_ky_luat_them || 0 }
      : { ct: user.vai_tro === 'bgh' ? (cu.cong_tac_doan || '') : ct, tot: pt(body.tl_hk_tot, 'Tỉ lệ HK Tốt'), cd: pt(body.tl_hk_cd, 'Tỉ lệ HK Chưa đạt'), hl: pt(body.tl_hl_tot_kha, 'Tỉ lệ HL Giỏi+Khá'), kl: batSo(body.hs_ky_luat_them ?? 0, 'HS kỷ luật thêm', { min: 0, max: 100 }) };
    db.run(`INSERT INTO ket_qua_hk (hoc_ky,lop_id,cong_tac_doan,tl_hk_tot,tl_hk_cd,tl_hl_tot_kha,hs_ky_luat_them) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(hoc_ky,lop_id) DO UPDATE SET cong_tac_doan=excluded.cong_tac_doan, tl_hk_tot=excluded.tl_hk_tot, tl_hk_cd=excluded.tl_hk_cd,
      tl_hl_tot_kha=excluded.tl_hl_tot_kha, hs_ky_luat_them=excluded.hs_ky_luat_them`, hk, lop.id, moi.ct, moi.tot, moi.cd, moi.hl, moi.kl);
    ghiNhatKy(user, 'Nhập kết quả học kỳ', `${lop.id} · HK${hk}`, moi);
    return { ok: true };
  });

  // ---- Chất lượng thi: điểm trung bình các môn thi của từng lớp
  r.get('/api/chat-luong', () => db.all('SELECT * FROM chat_luong'));

  // Điểm TB từng môn của từng lớp (bảng Thống kê điểm TB môn theo khối). Điểm TB lớp và thứ hạng do máy chủ tự tính.
  const MON_HOP_LE = ['TOAN', 'VAN', 'ANH', 'LI', 'HOA', 'SINH', 'SU', 'DIA', 'GDCD', 'TIN', 'CN'];
  r.get('/api/diem-mon', () => db.all('SELECT * FROM diem_mon'));
  r.put('/api/diem-mon', { roles: ['bgh', 'bch'] }, ({ user, body }) => {
    batNhiemVu(user, 'ldvs_cl', ['bgh']);
    if (!['moc', 'hk1', 'hk2'].includes(body.loai)) throw new HttpError(400, 'Loại điểm phải là moc, hk1 hoặc hk2');
    const ds = Array.isArray(body.ds) ? body.ds : [];
    if (ds.length > 400) throw new HttpError(400, 'Quá nhiều ô điểm trong một lần lưu');
    let n = 0;
    db.tx(() => {
      for (const it of ds) {
        const lop = batLop(it.lop_id);
        if (!MON_HOP_LE.includes(it.mon)) throw new HttpError(400, `Môn "${it.mon}" không có trong danh sách`);
        if (it.diem === '' || it.diem == null) { db.run('DELETE FROM diem_mon WHERE loai=? AND lop_id=? AND mon=?', body.loai, lop.id, it.mon); continue; }
        const d = batSo(it.diem, `Điểm ${it.mon} lớp ${lop.id}`, { min: 0, max: 10 });
        db.run('INSERT INTO diem_mon VALUES (?,?,?,?) ON CONFLICT(loai,lop_id,mon) DO UPDATE SET diem=excluded.diem', body.loai, lop.id, it.mon, d); n++;
      }
    });
    ghiNhatKy(user, 'Nhập điểm TB môn (chất lượng thi)', body.loai, `${ds.length} ô, ${n} ô có điểm`);
    return { ok: true, co_diem: n };
  });

  r.put('/api/chat-luong', { roles: ['bgh', 'bch'] }, ({ user, body }) => {
    batNhiemVu(user, 'ldvs_cl', ['bgh']); // đồng chí BCH được giao nhận số liệu từ BGH để nhập (1.23.0); chưa giao thì BGH nhập như cũ
    if (!['moc', 'hk1', 'hk2'].includes(body.loai)) throw new HttpError(400, 'Loại điểm phải là moc, hk1 hoặc hk2');
    const ds = Array.isArray(body.ds) ? body.ds : [];
    db.tx(() => {
      for (const it of ds) {
        const lop = batLop(it.lop_id);
        if (it.diem_tb === '' || it.diem_tb == null) { db.run('DELETE FROM chat_luong WHERE loai=? AND lop_id=?', body.loai, lop.id); continue; }
        const d = batSo(it.diem_tb, `Điểm TB lớp ${lop.id}`, { min: 0, max: 100 });
        db.run('INSERT INTO chat_luong VALUES (?,?,?) ON CONFLICT(loai,lop_id) DO UPDATE SET diem_tb=excluded.diem_tb', body.loai, lop.id, d);
      }
    });
    ghiNhatKy(user, 'Nhập điểm chất lượng thi', body.loai, `${ds.length} lớp`);
    return { ok: true };
  });
}

module.exports = { register };
