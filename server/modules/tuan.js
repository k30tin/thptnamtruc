'use strict';
// MODULE TUẦN: lịch tuần học, lớp trực tuần, công bố / khoá số liệu.
const db = require('../db');
const { HttpError } = require('../http');
const { ghiNhatKy, batNgay, batSo, batLop, chuoi, layTuan, bat } = require('../tienich');

const L = require('../lichnam');

const CHE_DO = ['thuong', 'online'];

function register(r) {
  // kèm hạn nhập / hạn duyệt của từng tuần (1.23.0)
  r.get('/api/tuan', { truc: true }, () => { const { hanTuan } = require('../tienich'); return db.all('SELECT * FROM tuan ORDER BY so_tuan').map((t) => ({ ...t, ...hanTuan(t) })); });

  /** Gợi ý ngày tuần 1 và khoảng nghỉ Tết theo năm học trong cấu hình (VD 2026-2027 → Tết 2027). */
  r.get('/api/tuan/goi-y', { roles: [] }, () => {
    const nh = db.get("SELECT gia_tri FROM cau_hinh WHERE khoa = 'nam_hoc'");
    const nam = Number(String(nh ? JSON.parse(nh.gia_tri) : '').slice(0, 4)) || new Date().getFullYear();
    return L.goiY(nam);
  });

  r.post('/api/tuan', { roles: [] }, ({ user, body }) => {
    const so = batSo(body.so_tuan, 'Số tuần', { min: 1, max: 60 });
    const hk = batSo(body.hoc_ky, 'Học kỳ', { min: 1, max: 2 });
    const tu = batNgay(body.tu_ngay, 'Từ ngày'); const den = batNgay(body.den_ngay, 'Đến ngày');
    if (den < tu) throw new HttpError(400, 'Ngày kết thúc phải sau ngày bắt đầu');
    if (db.get('SELECT 1 FROM tuan WHERE so_tuan = ?', so)) throw new HttpError(400, `Tuần ${so} đã tồn tại`);
    if (body.lop_truc) batLop(body.lop_truc);
    const info = db.run('INSERT INTO tuan (so_tuan,hoc_ky,tu_ngay,den_ngay,lop_truc,ghi_chu) VALUES (?,?,?,?,?,?)', so, hk, tu, den, body.lop_truc || null, chuoi(body.ghi_chu, 200));
    ghiNhatKy(user, 'Tạo tuần', `Tuần ${so}`, body);
    return { id: Number(info.lastInsertRowid) };
  });

  /** Tạo hàng loạt: từ ngày thứ Hai bắt đầu, N tuần, đánh số tiếp theo; tự phân học kỳ, tự bỏ tính điểm tuần nghỉ Tết / dự phòng. */
  r.post('/api/tuan/tao-hang-loat', { roles: [] }, ({ user, body }) => {
    const lich = L.lapLich({ bat_dau: batNgay(body.bat_dau, 'Ngày bắt đầu'), so_tuan: body.so_tuan, so_tuan_ky_1: body.so_tuan_ky_1, tet_tu: body.tet_tu, tet_den: body.tet_den, du_phong: body.du_phong });
    const truoc = db.get('SELECT COALESCE(MAX(so_tuan),0) m FROM tuan').m;
    db.tx(() => {
      for (const t of lich.tuans) db.run('INSERT INTO tuan (so_tuan,hoc_ky,tu_ngay,den_ngay,tinh_diem,ghi_chu) VALUES (?,?,?,?,?,?)', truoc + t.so_tuan, t.hoc_ky, t.tu_ngay, t.den_ngay, t.tinh_diem, t.ghi_chu);
    });
    ghiNhatKy(user, 'Tạo tuần hàng loạt', '', `${lich.tuans.length} tuần từ ${body.bat_dau} (${lich.thuc_hoc} tuần tính điểm)`);
    return { da_tao: lich.tuans.length, thuc_hoc: lich.thuc_hoc, canh_bao: lich.canh_bao };
  });

  /** Đánh dấu nghỉ (Tết, dự phòng…) cho lịch đang có: tuần có từ 3 ngày học (T2–T7) trong khoảng nghỉ thì bỏ tính điểm. Tuần đã khoá không đổi. */
  r.post('/api/tuan/danh-dau-nghi', { roles: [] }, ({ user, body }) => {
    const tu = batNgay(body.tu_ngay, 'Nghỉ từ ngày'); const den = batNgay(body.den_ngay, 'Nghỉ đến ngày');
    if (den < tu) throw new HttpError(400, 'Ngày kết thúc nghỉ phải sau ngày bắt đầu');
    const lyDo = chuoi(body.ly_do, 80) || 'Nghỉ Tết Nguyên đán';
    const doi = []; const boQua = [];
    db.tx(() => {
      for (const t of db.all('SELECT * FROM tuan WHERE den_ngay >= ? AND tu_ngay <= ? ORDER BY so_tuan', tu, den)) {
        let n = 0;
        for (let j = 0; j < 6; j++) { const d = new Date(t.tu_ngay + 'T00:00:00'); d.setDate(d.getDate() + j); const s = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; if (s >= tu && s <= den) n++; }
        if (n < 3) continue;
        if (t.khoa) { boQua.push(t.so_tuan); continue; }
        db.run('UPDATE tuan SET tinh_diem = 0, ghi_chu = ? WHERE id = ?', lyDo, t.id);
        doi.push(t.so_tuan);
      }
    });
    ghiNhatKy(user, 'Đánh dấu tuần nghỉ', lyDo, `${tu} → ${den}: tuần ${doi.join(', ') || '(không có)'}`);
    return { tuan: doi, bo_qua: boQua, thuc_hoc: db.get('SELECT COUNT(*) n FROM tuan WHERE tinh_diem = 1').n };
  });

  /** Thêm tuần nối tiếp sau tuần cuối (VD kéo dài lịch từ 35 lên 37 tuần: gồm tuần dự phòng, nghỉ Tết). Tuần mới thuộc học kỳ II. */
  r.post('/api/tuan/them-noi-tiep', { roles: [] }, ({ user, body }) => {
    const n = batSo(body.so_tuan, 'Số tuần thêm', { min: 1, max: 10 });
    const cuoi = db.get('SELECT so_tuan, den_ngay FROM tuan ORDER BY so_tuan DESC LIMIT 1');
    if (!cuoi) throw new HttpError(400, 'Chưa có tuần nào, hãy tạo lịch cả năm trước');
    if (cuoi.so_tuan + n > 60) throw new HttpError(400, 'Tối đa 60 tuần');
    const f = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    db.tx(() => {
      for (let i = 1; i <= n; i++) {
        const t = new Date(cuoi.den_ngay + 'T00:00:00'); t.setDate(t.getDate() + 1 + (i - 1) * 7);
        const c = new Date(t); c.setDate(t.getDate() + 6);
        db.run('INSERT INTO tuan (so_tuan,hoc_ky,tu_ngay,den_ngay) VALUES (?,?,?,?)', cuoi.so_tuan + i, 2, f(t), f(c));
      }
    });
    ghiNhatKy(user, 'Thêm tuần nối tiếp', '', `${n} tuần sau tuần ${cuoi.so_tuan}`);
    return { da_tao: n };
  });

  r.put('/api/tuan/:id', { roles: [] }, ({ user, params, body }) => {
    const t = bat(layTuan(params.id), params.id);
    if (body.lop_truc) batLop(body.lop_truc);
    if (body.che_do && !CHE_DO.includes(body.che_do)) throw new HttpError(400, 'Chế độ tuần không hợp lệ');
    db.run('UPDATE tuan SET hoc_ky=?, tu_ngay=?, den_ngay=?, lop_truc=?, tinh_diem=?, che_do=?, ghi_chu=? WHERE id=?',
      body.hoc_ky ? batSo(body.hoc_ky, 'Học kỳ', { min: 1, max: 2 }) : t.hoc_ky,
      body.tu_ngay ? batNgay(body.tu_ngay) : t.tu_ngay, body.den_ngay ? batNgay(body.den_ngay) : t.den_ngay,
      body.lop_truc === undefined ? t.lop_truc : (body.lop_truc || null), body.tinh_diem === undefined ? t.tinh_diem : (body.tinh_diem ? 1 : 0),
      body.che_do || t.che_do, chuoi(body.ghi_chu ?? t.ghi_chu, 200), t.id);
    ghiNhatKy(user, 'Sửa tuần', `Tuần ${t.so_tuan}`, body);
    return { ok: true };
  });

  // Công bố: học sinh bắt đầu thấy xếp hạng tuần. Khoá: không ai (trừ admin) sửa được nữa.
  r.post('/api/tuan/:id/cong-bo', { roles: ['bch'] }, ({ user, params, body }) => {
    const t = bat(layTuan(params.id), params.id);
    db.run('UPDATE tuan SET cong_bo = ? WHERE id = ?', body.cong_bo ? 1 : 0, t.id);
    ghiNhatKy(user, body.cong_bo ? 'Công bố tuần' : 'Gỡ công bố tuần', `Tuần ${t.so_tuan}`);
    return { ok: true };
  });
  r.post('/api/tuan/:id/khoa', { roles: ['bch'] }, ({ user, params, body }) => {
    const t = bat(layTuan(params.id), params.id);
    if (!body.khoa && user.vai_tro !== 'admin') throw new HttpError(403, 'Chỉ quản trị viên được mở khoá tuần');
    db.run('UPDATE tuan SET khoa = ? WHERE id = ?', body.khoa ? 1 : 0, t.id);
    ghiNhatKy(user, body.khoa ? 'Khoá tuần' : 'Mở khoá tuần', `Tuần ${t.so_tuan}`);
    return { ok: true };
  });

  r.del('/api/tuan/:id', { roles: [] }, ({ user, params }) => {
    const t = bat(layTuan(params.id), params.id);
    const n = db.get('SELECT (SELECT COUNT(*) FROM ghi_nhan WHERE tuan_id=? AND da_xoa=0) + (SELECT COUNT(*) FROM ve_sinh WHERE tuan_id=? AND da_xoa=0) n', t.id, t.id).n;
    if (n > 0) throw new HttpError(400, `Tuần ${t.so_tuan} đã có ${n} dòng số liệu, không thể xoá. Hãy bỏ tick "Tính điểm" nếu tuần này không dùng.`);
    db.run('DELETE FROM hoc_tap_tuan WHERE tuan_id = ?', t.id);
    db.run('DELETE FROM ghi_de_tuan WHERE tuan_id = ?', t.id);
    db.run('DELETE FROM tuan WHERE id = ?', t.id);
    ghiNhatKy(user, 'Xoá tuần', `Tuần ${t.so_tuan}`);
    return { ok: true };
  });
}

module.exports = { register };
