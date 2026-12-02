'use strict';
// MODULE TÀI KHOẢN: đăng nhập, đổi mật khẩu, quản lý người dùng (admin / BGH / BCH Đoàn / GVCN).
const db = require('../db');
const A = require('../auth');
const { HttpError, csv } = require('../http');
const { ghiNhatKy, chuoi, batLop, NHIEM_VU, duocLamNv, nguoiCoNv } = require('../tienich');

const VAI_TRO = ['admin', 'bgh', 'bch', 'gvcn'];
const congKhai = (u) => ({ id: u.id, ten_dang_nhap: u.ten_dang_nhap, ho_ten: u.ho_ten, vai_tro: u.vai_tro, lop_id: u.lop_id, doi_mat_khau: !!u.doi_mat_khau,
  nhiem_vu: String(u.nhiem_vu || '').split(',').filter(Boolean), can_su: !!u.can_su, hs_ma: u.hs_ma,
  // quyền theo nhiệm vụ (1.23.0): giao diện ẩn nút khi không có quyền; máy chủ vẫn kiểm tra lại
  quyen: { duyet: duocLamNv(u, 'duyet', ['bch']), sua_sau_duyet: u.vai_tro === 'admin' || u.vai_tro === 'bch', ldvs_cl: duocLamNv(u, 'ldvs_cl', ['bch']), chat_luong: duocLamNv(u, 'ldvs_cl', ['bgh']) },
  giao: Object.fromEntries(Object.keys(NHIEM_VU).map((k) => [k, nguoiCoNv(k).map((x) => x.ho_ten)])) });

function register(r) {
  r.post('/api/dang-nhap', { public: true }, ({ body, ip }) => {
    const ten = chuoi(body.ten_dang_nhap, 60).toLowerCase();
    const khoa = `${ip}|${ten}`;
    A.kiemTraKhoa(khoa);
    const u = db.get('SELECT * FROM nguoi_dung WHERE ten_dang_nhap = ?', ten);
    if (!u || !u.hoat_dong || !A.kiemMatKhau(String(body.mat_khau || ''), u.mat_khau)) {
      A.ghiThatBai(khoa);
      throw new HttpError(401, 'Sai tên đăng nhập hoặc mật khẩu');
    }
    A.xoaThatBai(khoa);
    const ma = A.taoPhien(u.id);
    ghiNhatKy(u, 'Đăng nhập');
    return { nguoi_dung: congKhai(u), __cookie: A.cookieDat(ma) };
  });

  r.post('/api/dang-xuat', { public: true }, ({ req }) => {
    const ma = A.layCookie(req, 'sid');
    if (ma) db.run('DELETE FROM phien WHERE ma = ?', ma);
    return { ok: true, __cookie: A.cookieXoa() };
  });

  r.get('/api/toi', { public: true, truc: true }, ({ user }) => ({ nguoi_dung: user ? congKhai(user) : null }));

  r.post('/api/doi-mat-khau', { choPhepDoiMk: true }, ({ user, body }) => {
    const u = db.get('SELECT * FROM nguoi_dung WHERE id = ?', user.id);
    if (!A.kiemMatKhau(String(body.mat_khau_cu || ''), u.mat_khau)) throw new HttpError(400, 'Mật khẩu hiện tại chưa đúng');
    const loi = A.hopLeMatKhau(body.mat_khau_moi);
    if (loi) throw new HttpError(400, loi);
    if (body.mat_khau_moi === body.mat_khau_cu) throw new HttpError(400, 'Mật khẩu mới phải khác mật khẩu cũ');
    db.run('UPDATE nguoi_dung SET mat_khau = ?, doi_mat_khau = 0 WHERE id = ?', A.bamMatKhau(body.mat_khau_moi), user.id);
    ghiNhatKy(user, 'Đổi mật khẩu');
    return { ok: true };
  });

  // Danh sách BCH Đoàn trường (1.57.0): BCH, BGH, quản trị cùng xem; không lộ tên đăng nhập, chỉ họ tên, lớp, nhiệm vụ được giao
  r.get('/api/ds-bch', { roles: ['bch', 'bgh'] }, () =>
    db.all("SELECT ho_ten, lop_id, nhiem_vu FROM nguoi_dung WHERE vai_tro = 'bch' AND hoat_dong = 1 ORDER BY lop_id, ho_ten")
      .map((u) => ({ ho_ten: u.ho_ten, lop_id: u.lop_id || '', nhiem_vu: String(u.nhiem_vu || '').split(',').filter((x) => NHIEM_VU[x]).map((x) => NHIEM_VU[x]) })));

  // ---- Quản trị người dùng (chỉ admin)
  r.get('/api/nguoi-dung', { roles: [] }, () =>
    db.all('SELECT id, ten_dang_nhap, ho_ten, vai_tro, lop_id, hoat_dong, tao_luc, nhiem_vu FROM nguoi_dung ORDER BY vai_tro, lop_id, ho_ten'));

  r.post('/api/nguoi-dung/tao-hang-loat', { roles: [] }, ({ user, body }) => {
    const vaiTro = body.vai_tro;
    if (!VAI_TRO.includes(vaiTro)) throw new HttpError(400, 'Vai trò không hợp lệ');
    const ds = Array.isArray(body.danh_sach) ? body.danh_sach : [];
    if (!ds.length || ds.length > 200) throw new HttpError(400, 'Danh sách cần từ 1 đến 200 người');
    const ketQua = [];
    db.tx(() => {
      for (const it of ds) {
        const hoTen = chuoi(it.ho_ten, 80);
        if (!hoTen) throw new HttpError(400, 'Có dòng thiếu họ tên');
        if (vaiTro === 'gvcn') batLop(it.lop_id);
        let ten = chuoi(it.ten_dang_nhap, 40).toLowerCase() || (vaiTro === 'gvcn' ? `gvcn${String(it.lop_id).toLowerCase()}` : `${vaiTro}${db.get('SELECT COUNT(*) n FROM nguoi_dung').n + ketQua.length + 1}`);
        if (!/^[a-z0-9._-]{3,40}$/.test(ten)) throw new HttpError(400, `Tên đăng nhập "${ten}" chỉ gồm chữ thường không dấu, số, . _ -`);
        if (db.get('SELECT 1 FROM nguoi_dung WHERE ten_dang_nhap = ?', ten)) { ketQua.push({ ho_ten: hoTen, ten_dang_nhap: ten, bo_qua: 'Tên đăng nhập đã tồn tại' }); continue; }
        const mk = A.taoMatKhauNgauNhien();
        db.run('INSERT INTO nguoi_dung (ten_dang_nhap, mat_khau, ho_ten, vai_tro, lop_id) VALUES (?,?,?,?,?)',
          ten, A.bamMatKhau(mk), hoTen, vaiTro, vaiTro === 'gvcn' ? it.lop_id : null);
        if (vaiTro === 'gvcn') db.run('UPDATE lop SET gvcn = ? WHERE id = ?', hoTen, it.lop_id);
        ketQua.push({ ho_ten: hoTen, ten_dang_nhap: ten, lop_id: it.lop_id || '', mat_khau: mk });
      }
    });
    ghiNhatKy(user, 'Tạo tài khoản hàng loạt', vaiTro, `${ketQua.length} tài khoản`);
    return { ket_qua: ketQua, csv: csv([['Họ tên', 'Lớp', 'Tên đăng nhập', 'Mật khẩu ban đầu', 'Ghi chú'], ...ketQua.map((k) => [k.ho_ten, k.lop_id || '', k.ten_dang_nhap, k.mat_khau || '', k.bo_qua || ''])]) };
  });

  r.put('/api/nguoi-dung/:id', { roles: [] }, ({ user, params, body }) => {
    const u = db.get('SELECT * FROM nguoi_dung WHERE id = ?', params.id);
    if (!u) throw new HttpError(404, 'Không tìm thấy tài khoản');
    if (body.hoat_dong === 0 && u.id === user.id) throw new HttpError(400, 'Không thể tự khoá tài khoản của chính mình');
    if (body.vai_tro && !VAI_TRO.includes(body.vai_tro)) throw new HttpError(400, 'Vai trò không hợp lệ');
    const vt = body.vai_tro || u.vai_tro;
    if (u.id === user.id && vt !== 'admin') throw new HttpError(400, 'Không thể tự hạ quyền của chính mình');
    const lop = vt === 'gvcn' ? (body.lop_id || u.lop_id) : null;
    if (vt === 'gvcn') batLop(lop);
    // nhiem_vu: mảng mã nhiệm vụ ('duyet', 'ldvs_cl') — chỉ giao cho tài khoản BCH Đoàn (1.23.0)
    let nv = u.nhiem_vu || '';
    if (body.nhiem_vu !== undefined) {
      const ds = (Array.isArray(body.nhiem_vu) ? body.nhiem_vu : []).filter((k) => NHIEM_VU[k]);
      if (ds.length && vt !== 'bch') throw new HttpError(400, 'Chỉ giao nhiệm vụ cho tài khoản BCH Đoàn trường');
      nv = [...new Set(ds)].join(',');
    }
    if (vt !== 'bch') nv = '';
    db.run('UPDATE nguoi_dung SET ho_ten = ?, vai_tro = ?, lop_id = ?, hoat_dong = ?, nhiem_vu = ? WHERE id = ?',
      chuoi(body.ho_ten, 80) || u.ho_ten, vt, lop, body.hoat_dong === undefined ? u.hoat_dong : (body.hoat_dong ? 1 : 0), nv, u.id);
    if (body.hoat_dong === 0) db.run('DELETE FROM phien WHERE nguoi_dung_id = ?', u.id);
    ghiNhatKy(user, 'Sửa tài khoản', u.ten_dang_nhap, body);
    return { ok: true };
  });

  r.post('/api/nguoi-dung/:id/dat-lai-mat-khau', { roles: [] }, ({ user, params }) => {
    const u = db.get('SELECT * FROM nguoi_dung WHERE id = ?', params.id);
    if (!u) throw new HttpError(404, 'Không tìm thấy tài khoản');
    const mk = A.taoMatKhauNgauNhien();
    db.run('UPDATE nguoi_dung SET mat_khau = ?, doi_mat_khau = 1 WHERE id = ?', A.bamMatKhau(mk), u.id);
    db.run('DELETE FROM phien WHERE nguoi_dung_id = ?', u.id);
    ghiNhatKy(user, 'Đặt lại mật khẩu', u.ten_dang_nhap);
    return { ten_dang_nhap: u.ten_dang_nhap, mat_khau: mk };
  });
}

module.exports = { register };
