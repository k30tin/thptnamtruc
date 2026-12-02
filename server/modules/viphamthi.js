'use strict';
// MODULE VI PHẠM QUY CHẾ THI / THÁI ĐỘ SAI TRONG KỲ THI CHUNG (1.53.0): sổ học sinh vi phạm theo từng kỳ thi
// (giữa kỳ I, học kỳ I, giữa kỳ II, học kỳ II) kèm ảnh biên bản/danh sách. Chỉ lưu hồ sơ; chưa tự trừ điểm thi đua.
const db = require('../db');
const { HttpError } = require('../http');
const { nhanDangAnh, TOI_DA } = require('../anhchung');
const { ghiNhatKy, batLop, chuoi } = require('../tienich');

const KY = { gk1: 'Thi giữa kỳ I', hk1: 'Thi học kỳ I', gk2: 'Thi giữa kỳ II', hk2: 'Thi học kỳ II' };
const LOAI = { quy_che: 'Vi phạm quy chế thi', thai_do: 'Thái độ sai trong kỳ thi chung' };
const batKy = (v) => { if (!KY[v]) throw new HttpError(400, 'Kỳ thi phải là gk1, hk1, gk2 hoặc hk2'); return v; };

function register(r) {
  r.get('/api/vi-pham-thi', { roles: ['bch', 'bgh'] }, ({ query }) => {
    const ky = batKy(query.ky_thi);
    return {
      ds: db.all(`SELECT v.id, v.lop_id, v.hs_ma, v.ho_ten, v.loai, v.noi_dung, v.tao_luc, n.ho_ten AS nguoi_ghi
        FROM vi_pham_thi v LEFT JOIN nguoi_dung n ON n.id = v.tao_boi WHERE v.ky_thi = ? AND v.da_xoa = 0 ORDER BY v.id`, ky),
      anh: db.all('SELECT id, ghi_chu, tao_luc FROM anh_vi_pham_thi WHERE ky_thi = ? AND da_xoa = 0 ORDER BY id', ky),
    };
  });

  r.post('/api/vi-pham-thi', { roles: ['bch', 'bgh'] }, ({ user, body }) => {
    const ky = batKy(body.ky_thi);
    const lop = batLop(body.lop_id);
    if (!LOAI[body.loai]) throw new HttpError(400, 'Loại vi phạm không hợp lệ');
    let hsMa = chuoi(body.hs_ma, 30) || null; let hoTen = chuoi(body.ho_ten, 80);
    if (hsMa) {
      const h = db.get('SELECT lop_id, ho_ten FROM hs WHERE ma = ? AND hoat_dong = 1', hsMa);
      if (!h) throw new HttpError(400, `Mã học sinh "${hsMa}" chưa có trong danh sách`);
      if (h.lop_id !== lop.id) throw new HttpError(400, `Học sinh ${hsMa} thuộc lớp ${h.lop_id}, không phải lớp ${lop.id}`);
      if (!hoTen) hoTen = h.ho_ten || '';
    }
    if (!hoTen) throw new HttpError(400, 'Cần chọn học sinh trong danh sách hoặc gõ họ tên học sinh vi phạm');
    const id = Number(db.run('INSERT INTO vi_pham_thi (ky_thi, lop_id, hs_ma, ho_ten, loai, noi_dung, tao_boi) VALUES (?,?,?,?,?,?,?)',
      ky, lop.id, hsMa, hoTen, body.loai, chuoi(body.noi_dung, 300), user.id).lastInsertRowid);
    ghiNhatKy(user, 'Ghi vi phạm kỳ thi', `${KY[ky]} · ${lop.id}`, LOAI[body.loai]);
    return { id };
  });

  r.del('/api/vi-pham-thi/:id', { roles: ['bch', 'bgh'] }, ({ user, params }) => {
    const v = db.get('SELECT * FROM vi_pham_thi WHERE id = ? AND da_xoa = 0', params.id);
    if (!v) throw new HttpError(404, 'Không tìm thấy dòng này');
    db.run('UPDATE vi_pham_thi SET da_xoa = 1 WHERE id = ?', v.id);
    ghiNhatKy(user, 'Xoá vi phạm kỳ thi', `${KY[v.ky_thi]} · ${v.lop_id}`, LOAI[v.loai]);
    return { ok: true };
  });

  r.post('/api/vi-pham-thi/anh', { roles: ['bch', 'bgh'], bodyMax: 14 * 1024 * 1024 }, ({ user, body }) => {
    const ky = batKy(body.ky_thi);
    const buf = Buffer.from(String(body.anh || ''), 'base64');
    if (buf.length < 200) throw new HttpError(400, 'Ảnh rỗng hoặc quá nhỏ');
    if (buf.length > TOI_DA) throw new HttpError(400, 'Ảnh lớn hơn 8 MB, hãy chụp lại ở độ phân giải thấp hơn');
    const mime = nhanDangAnh(buf);
    if (!mime) throw new HttpError(400, 'Chỉ nhận ảnh JPG, PNG hoặc WebP');
    const id = Number(db.run('INSERT INTO anh_vi_pham_thi (ky_thi, mime, du_lieu, ghi_chu, tao_boi) VALUES (?,?,?,?,?)', ky, mime, buf, chuoi(body.ghi_chu, 200), user.id).lastInsertRowid);
    ghiNhatKy(user, 'Tải ảnh vi phạm kỳ thi', KY[ky], `ảnh #${id}`);
    return { id };
  });

  r.get('/api/vi-pham-thi/anh/:id', { roles: ['bch', 'bgh'] }, ({ params }) => {
    const a = db.get('SELECT mime, du_lieu FROM anh_vi_pham_thi WHERE id = ? AND da_xoa = 0', params.id);
    if (!a) throw new HttpError(404, 'Không tìm thấy ảnh');
    return { __raw: { type: a.mime, body: Buffer.from(a.du_lieu) } };
  });

  r.del('/api/vi-pham-thi/anh/:id', { roles: ['bch', 'bgh'] }, ({ user, params }) => {
    const a = db.get('SELECT id, ky_thi FROM anh_vi_pham_thi WHERE id = ? AND da_xoa = 0', params.id);
    if (!a) throw new HttpError(404, 'Không tìm thấy ảnh');
    db.run('UPDATE anh_vi_pham_thi SET da_xoa = 1 WHERE id = ?', a.id);
    ghiNhatKy(user, 'Xoá ảnh vi phạm kỳ thi', KY[a.ky_thi], `ảnh #${a.id}`);
    return { ok: true };
  });
}

module.exports = { register };
