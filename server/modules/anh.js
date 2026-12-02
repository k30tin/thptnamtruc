'use strict';
// MODULE ẢNH BIÊN BẢN: tải ảnh lên, đọc tự động ra bản nháp, xem lại ảnh, hoàn tác cả lô đã lưu, bật/tắt dịch vụ đọc ảnh.
const db = require('../db');
const E = require('../engine');
const TX = require('../trichxuat');
const { HttpError } = require('../http');
const { ghiNhatKy, chuoi } = require('../tienich');
const { TOI_DA, nhanDangAnh, layAnh } = require('../anhchung');

const LOAI = ['hoi_thi', 've_sinh', 'lao_dong'];

const loaiHoiThiBang = (b) => b.loai === 'hoi_thi' && typeof b.bang_chu === 'string';


function register(r) {
  r.get('/api/trich-xuat/trang-thai', { truc: true }, () => {
    const t = TX.trangThai();
    return { bat: t.bat, mo_hinh: t.mo_hinh, nguon: t.nguon, duoi_khoa: t.duoi_khoa, mo_hinh_hop_le: TX.MO_HINH_HOP_LE };
  });

  r.put('/api/trich-xuat/cau-hinh', { roles: [] }, ({ user, body }) => {
    if (body.api_key && !body.dong_y) throw new HttpError(400, 'Cần tick đồng ý gửi ảnh tới dịch vụ đọc ảnh');
    TX.datCauHinh({ api_key: body.api_key || undefined, mo_hinh: body.mo_hinh });
    ghiNhatKy(user, 'Cấu hình đọc ảnh tự động', '', body.api_key ? 'đã đặt khoá API' : `mô hình ${body.mo_hinh}`);
    return { ok: true };
  });

  r.del('/api/trich-xuat/cau-hinh', { roles: [] }, ({ user }) => { TX.xoaKhoa(); ghiNhatKy(user, 'Tắt đọc ảnh tự động', '', 'đã xoá khoá API'); return { ok: true }; });

  /** Tải ảnh lên (đã thu nhỏ ở trình duyệt) → lưu → nếu bật thì đọc tự động ra bản nháp. Lỗi đọc KHÔNG làm mất ảnh. */
  r.post('/api/anh/trich-xuat', { roles: ['bch'], bodyMax: 14 * 1024 * 1024 }, async ({ user, body }) => {
    if (!LOAI.includes(body.loai)) throw new HttpError(400, 'Loại ảnh không hợp lệ');
    const buf = Buffer.from(String(body.anh || ''), 'base64');
    if (buf.length < 200) throw new HttpError(400, 'Ảnh rỗng hoặc quá nhỏ');
    if (buf.length > TOI_DA) throw new HttpError(400, 'Ảnh lớn hơn 8 MB, hãy chụp lại ở độ phân giải thấp hơn');
    const mime = nhanDangAnh(buf);
    if (!mime) throw new HttpError(400, 'Chỉ nhận ảnh JPG, PNG hoặc WebP');
    db.run("DELETE FROM tai_lieu_anh WHERE trang_thai = 'nhap' AND loai <> 've_sinh' AND tao_luc < datetime('now','localtime','-3 days')"); // ảnh biên bản vệ sinh luôn được giữ
    const id = Number(db.run('INSERT INTO tai_lieu_anh (loai, mime, du_lieu, tao_boi) VALUES (?,?,?,?)', body.loai, mime, buf, user.id).lastInsertRowid);
    let banNhap = { ds: [], bo_qua: [] }; let canhBao = ''; let tuDong = false;
    const ids = new Set(E.dsLop().map((l) => l.id)); const cfg = E.layCauHinh();
    if (loaiHoiThiBang(body)) {
      // Chữ đã được trình duyệt đọc từ ẢNH CHỤP BẢNG (OCR); máy chủ tự phân tích và kiểm tra lại.
      banNhap = TX.docBangChu(String(body.bang_chu).slice(0, 20000), ids, cfg.xep_thu_sang_giai || TX.XEP_THU_MAC_DINH);
      tuDong = true;
      const cbDoc = chuoi(body.canh_bao, 600);
      canhBao = (cbDoc ? cbDoc + ' ' : '') + (banNhap.ds.length ? (banNhap.thieu.length && banNhap.thieu.length < ids.size ? `Máy không thấy ${banNhap.thieu.length} lớp: ${banNhap.thieu.join(', ')}. Nếu bảng có đủ các lớp này, hãy thêm tay hoặc chụp lại rõ hơn.` : '') : 'Máy không đọc được dòng nào có tên lớp. Hãy chụp rõ hơn, thẳng hơn hoặc dán bảng chữ.');
    } else if (body.ban_nhap && typeof body.ban_nhap === 'object') {
      // Kết quả đã được trình duyệt đọc từ PHIẾU IN (đọc ô tô, không cần AI); vẫn kiểm tra lại toàn bộ ở máy chủ.
      banNhap = TX.CHUAN_HOA[body.loai](body.ban_nhap, ids, cfg.xep_thu_sang_giai || TX.XEP_THU_MAC_DINH);
      tuDong = true; canhBao = chuoi(body.canh_bao, 600);
    } else if (body.dung_ai && TX.trangThai().bat) {
      try { banNhap = await TX.trichXuat(body.loai, buf.toString('base64'), mime, ids, cfg.xep_thu_sang_giai || TX.XEP_THU_MAC_DINH); tuDong = true; }
      catch (e) { canhBao = e.message; }
    } else canhBao = chuoi(body.loi_doc, 600) || 'Máy chưa đọc được ảnh này. Sếp đối chiếu ảnh bên cạnh và nhập tay vào bảng.';
    db.run('UPDATE tai_lieu_anh SET ban_nhap = ?, canh_bao = ? WHERE id = ?', JSON.stringify(banNhap), canhBao, id);
    ghiNhatKy(user, 'Tải ảnh biên bản', `#${id} · ${body.loai}`, tuDong ? `đọc được ${banNhap.ds.length} dòng` : canhBao);
    return { anh_id: id, tu_dong: tuDong, ban_nhap: banNhap, canh_bao: canhBao };
  });

  r.get('/api/anh/:id', { roles: ['bch', 'bgh', 'gvcn'] }, ({ user, params }) => {
    // GVCN chỉ xem được ảnh hội thi có ghi kết quả của lớp mình.
    if (user.vai_tro === 'gvcn' && !db.get('SELECT 1 FROM hoat_dong WHERE anh_id = ? AND lop_id = ? AND da_xoa = 0', params.id, user.lop_id)) throw new HttpError(403, 'Tài khoản không có quyền xem ảnh này');
    const a = db.get('SELECT mime, du_lieu FROM tai_lieu_anh WHERE id = ?', params.id);
    if (!a) throw new HttpError(404, 'Không tìm thấy ảnh');
    return { __raw: { type: a.mime, body: Buffer.from(a.du_lieu) } };
  });

  r.get('/api/anh', { roles: ['bch', 'bgh'] }, ({ query }) => {
    if (!LOAI.includes(query.loai)) throw new HttpError(400, 'Loại ảnh không hợp lệ');
    return db.all("SELECT id, loai, trang_thai, tao_luc FROM tai_lieu_anh WHERE loai = ? AND trang_thai = 'da_luu' ORDER BY id DESC LIMIT 100", query.loai);
  });

  /** Ảnh biên bản vệ sinh đã tải lên nhưng chưa lưu thành lần kiểm tra (để mở lại, nhập tay). */
  r.get('/api/anh-chua-luu', { roles: ['bch', 'bgh'] }, ({ query }) => {
    if (query.loai !== 've_sinh') throw new HttpError(400, 'Loại ảnh không hợp lệ');
    return db.all("SELECT id, tao_luc, canh_bao, ban_nhap FROM tai_lieu_anh WHERE loai = 've_sinh' AND trang_thai = 'nhap' ORDER BY id DESC LIMIT 50")
      .map((a) => { let n = 0; try { n = (JSON.parse(a.ban_nhap || '{}').ds || []).length; } catch { /* bỏ qua */ } return { id: a.id, tao_luc: a.tao_luc, canh_bao: a.canh_bao, so_dong: n }; });
  });

  /** Mở lại một ảnh đã tải (chưa lưu) để duyệt / nhập tay. */
  r.get('/api/anh-nhap/:id', { roles: ['bch'] }, ({ params }) => {
    const a = layAnh(params.id, 've_sinh');
    if (a.trang_thai === 'da_luu') throw new HttpError(409, 'Ảnh này đã được lưu thành một lần kiểm tra');
    let ban = { ds: [], bo_qua: [] }; try { ban = JSON.parse(a.ban_nhap || '') || ban; } catch { /* bỏ qua */ }
    return { anh_id: a.id, tu_dong: false, ban_nhap: ban, canh_bao: a.canh_bao || '' };
  });

  /** Xoá hẳn một ảnh biên bản vệ sinh chưa lưu thành lần kiểm tra (ảnh đã lưu phải dùng "huỷ lần" để gỡ điểm). */
  r.del('/api/anh-nhap/:id', { roles: ['bch'] }, ({ user, params }) => {
    const a = layAnh(params.id, 've_sinh');
    if (a.trang_thai !== 'nhap') throw new HttpError(409, 'Ảnh này đã được lưu thành lần kiểm tra, hãy huỷ lần kiểm tra thay vì xoá ảnh');
    db.run("DELETE FROM tai_lieu_anh WHERE id = ? AND trang_thai = 'nhap'", a.id);
    ghiNhatKy(user, 'Xoá ảnh biên bản chưa lưu', `#${a.id} · ve_sinh`);
    return { ok: true };
  });

  /** Hoàn tác cả lô: xoá mềm mọi bản ghi sinh ra từ ảnh này. */
  r.post('/api/anh/:id/hoan-tac', { roles: ['bch'] }, ({ user, params }) => {
    const a = layAnh(params.id);
    db.tx(() => {
      db.run('UPDATE hoat_dong SET da_xoa = 1 WHERE anh_id = ?', a.id);
      db.run('UPDATE lao_dong SET da_xoa = 1 WHERE anh_id = ?', a.id);
      const vs = db.all('SELECT v.id, v.ghi_nhan_id, t.khoa FROM ve_sinh v JOIN tuan t ON t.id = v.tuan_id WHERE v.anh_id = ? AND v.da_xoa = 0', a.id);
      if (user.vai_tro !== 'admin' && vs.some((v) => v.khoa)) throw new HttpError(403, 'Có tuần đã khoá trong lô này, chỉ quản trị viên được hoàn tác');
      for (const v of vs) { db.run('UPDATE ve_sinh SET da_xoa = 1 WHERE id = ?', v.id); if (v.ghi_nhan_id) db.run('UPDATE ghi_nhan SET da_xoa = 1 WHERE id = ?', v.ghi_nhan_id); }
      db.run('UPDATE lan_kiem_tra SET da_xoa = 1 WHERE anh_id = ?', a.id);
      db.run("UPDATE tai_lieu_anh SET trang_thai = 'huy' WHERE id = ?", a.id);
    });
    ghiNhatKy(user, 'Hoàn tác lô từ ảnh', `#${a.id} · ${a.loai}`);
    return { ok: true };
  });
}

module.exports = { register, layAnh, nhanDangAnh, TOI_DA };
