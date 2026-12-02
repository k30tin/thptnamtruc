'use strict';
// MODULE ẢNH BẢNG TỔNG HỢP NỀ NẾP TUẦN: lưu ảnh theo tuần, (tuỳ chọn) đọc bằng AI ra bản nháp, xem lại ảnh, hoàn tác cả lô đã ghi.
// Ghi nhận thật sự đi qua POST /api/ghi-nhan/lo (nhaplieu.js) sau khi người dùng duyệt bảng số lượng.
const db = require('../db');
const E = require('../engine');
const TX = require('../trichxuat');
const { HttpError } = require('../http');
const { nhanDangAnh, TOI_DA } = require('../anhchung');
const { ghiNhatKy, kiemTraNhapTuan, layTuan, bat } = require('../tienich');

function register(r) {
  /** Lưu ảnh vào tuần (đã thu nhỏ ở trình duyệt). Nếu bật và người dùng chọn thì đọc bằng AI ra bản nháp. Lỗi đọc KHÔNG làm mất ảnh. */
  r.post('/api/nen-nep/anh', { bodyMax: 14 * 1024 * 1024, truc: true }, async ({ user, body }) => {
    const tuan = bat(layTuan(body.tuan_id), body.tuan_id);
    kiemTraNhapTuan(user, tuan);
    const buf = Buffer.from(String(body.anh || ''), 'base64');
    if (buf.length < 200) throw new HttpError(400, 'Ảnh rỗng hoặc quá nhỏ');
    if (buf.length > TOI_DA) throw new HttpError(400, 'Ảnh lớn hơn 8 MB, hãy chụp lại ở độ phân giải thấp hơn');
    const mime = nhanDangAnh(buf);
    if (!mime) throw new HttpError(400, 'Chỉ nhận ảnh JPG, PNG hoặc WebP');
    const khoi = [10, 11, 12].includes(Number(body.khoi)) ? Number(body.khoi) : null;
    const id = Number(db.run('INSERT INTO anh_nen_nep (tuan_id, mime, du_lieu, tao_boi, khoi) VALUES (?,?,?,?,?)', tuan.id, mime, buf, user.id, khoi).lastInsertRowid);
    let banNhap = null; let canhBao = '';
    if (body.dung_ai) {
      if (!TX.trangThai().bat) canhBao = 'Chưa bật đọc ảnh tự động (cần mã khoá API). Sếp nhìn ảnh bên cạnh và nhập số vào bảng.';
      else {
        try { banNhap = await TX.trichXuat('nen_nep', buf.toString('base64'), mime, new Set(E.dsLop().map((l) => l.id))); }
        catch (e) { canhBao = e.message; }
      }
    }
    if (banNhap?.tuan && banNhap.tuan !== tuan.so_tuan) canhBao = `${canhBao} Ảnh ghi tuần ${banNhap.tuan} nhưng sếp đang chọn tuần ${tuan.so_tuan}, hãy kiểm tra.`.trim();
    if (banNhap?.lop_truc && tuan.lop_truc && banNhap.lop_truc !== tuan.lop_truc) canhBao = `${canhBao} Ảnh ghi lớp trực ${banNhap.lop_truc}, tuần này đang là ${tuan.lop_truc}.`.trim();
    db.run('UPDATE anh_nen_nep SET ban_nhap = ?, canh_bao = ? WHERE id = ?', banNhap ? JSON.stringify(banNhap) : null, canhBao, id);
    ghiNhatKy(user, 'Tải ảnh nề nếp tuần', `Tuần ${tuan.so_tuan} · #${id}`, banNhap ? `AI đọc được ${banNhap.dong.length} dòng` : canhBao || 'chỉ lưu ảnh');
    return { anh_id: id, ban_nhap: banNhap, canh_bao: canhBao };
  });

  // Lớp trực tuần (GVCN / cán sự lớp trực) xem được ảnh tổng hợp nề nếp của tuần mình trực (1.23.0)
  const quyenXemAnh = (user, tuan) => { if (user.vai_tro === 'gvcn' && tuan.lop_truc !== user.lop_id) throw new HttpError(403, 'Chỉ lớp trực tuần này xem được ảnh tổng hợp nề nếp'); };
  r.get('/api/nen-nep/anh', { roles: ['bch', 'bgh', 'gvcn'], truc: true }, ({ user, query }) => {
    const tuan = bat(layTuan(query.tuan_id), query.tuan_id);
    quyenXemAnh(user, tuan);
    return db.all(`SELECT a.id, a.khoi, a.tao_luc, n.ho_ten AS nguoi_tai,
        (SELECT COUNT(*) FROM ghi_nhan g WHERE g.anh_nn_id = a.id AND g.da_xoa = 0) AS so_dong,
        (SELECT COALESCE(SUM(g.so_luong), 0) FROM ghi_nhan g WHERE g.anh_nn_id = a.id AND g.da_xoa = 0) AS so_hs
      FROM anh_nen_nep a LEFT JOIN nguoi_dung n ON n.id = a.tao_boi WHERE a.tuan_id = ? AND a.da_xoa = 0 ORDER BY a.id DESC`, tuan.id);
  });

  r.get('/api/nen-nep/anh/:id/tep', { roles: ['bch', 'bgh', 'gvcn'], truc: true }, ({ user, params }) => {
    const a = db.get('SELECT mime, du_lieu, tuan_id FROM anh_nen_nep WHERE id = ? AND da_xoa = 0', params.id);
    if (!a) throw new HttpError(404, 'Không tìm thấy ảnh');
    quyenXemAnh(user, layTuan(a.tuan_id));
    return { __raw: { type: a.mime, body: Buffer.from(a.du_lieu) } };
  });

  /** Đổi khối của ảnh (10/11/12) để đối chiếu đúng khi nhập theo danh sách. */
  r.put('/api/nen-nep/anh/:id/khoi', { roles: ['bch'] }, ({ user, params, body }) => {
    const a = db.get('SELECT * FROM anh_nen_nep WHERE id = ? AND da_xoa = 0', params.id);
    if (!a) throw new HttpError(404, 'Không tìm thấy ảnh');
    kiemTraNhapTuan(user, layTuan(a.tuan_id));
    const khoi = [10, 11, 12].includes(Number(body.khoi)) ? Number(body.khoi) : null;
    db.run('UPDATE anh_nen_nep SET khoi = ? WHERE id = ?', khoi, a.id);
    return { ok: true };
  });

  /** Hoàn tác: xoá mềm ảnh và mọi dòng ghi nhận sinh ra từ ảnh đó. */
  r.post('/api/nen-nep/anh/:id/hoan-tac', { roles: ['bch'] }, ({ user, params }) => {
    const a = db.get('SELECT * FROM anh_nen_nep WHERE id = ? AND da_xoa = 0', params.id);
    if (!a) throw new HttpError(404, 'Không tìm thấy ảnh');
    const tuan = layTuan(a.tuan_id);
    kiemTraNhapTuan(user, tuan);
    let n = 0;
    db.tx(() => {
      n = Number(db.run('UPDATE ghi_nhan SET da_xoa = 1 WHERE anh_nn_id = ? AND da_xoa = 0', a.id).changes);
      db.run('UPDATE anh_nen_nep SET da_xoa = 1 WHERE id = ?', a.id);
    });
    ghiNhatKy(user, 'Hoàn tác lô từ ảnh nề nếp', `Tuần ${tuan.so_tuan} · #${a.id}`, `${n} dòng`);
    return { ok: true, so_dong: n };
  });
}

module.exports = { register };
