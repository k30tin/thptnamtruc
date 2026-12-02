'use strict';
// MODULE KHIẾU NẠI / PHẢN HỒI: học sinh, GVCN gửi phản hồi khi thấy ghi nhận chưa đúng; BCH Đoàn xử lý và trả lời.
const db = require('../db');
const A = require('../auth');
const { HttpError } = require('../http');
const { ghiNhatKy, batLop, chuoi } = require('../tienich');

const TRANG_THAI = ['moi', 'da_xu_ly', 'tu_choi'];

function register(r) {
  r.post('/api/cong-khai/khieu-nai', { public: true }, ({ body, ip, user }) => {
    const khoa = `kn|${ip}`;
    A.kiemTraKhoa(khoa, 5, 15);
    const lop = batLop(body.lop_id);
    const nd = chuoi(body.noi_dung, 600);
    if (nd.length < 10) throw new HttpError(400, 'Nội dung cần nêu rõ hơn (ít nhất 10 ký tự): lỗi nào, ngày nào, tại sao chưa đúng');
    A.ghiThatBai(khoa, 15); // dùng như bộ đếm gửi để chống spam: tối đa 5 phản hồi / 15 phút / máy
    db.run('INSERT INTO khieu_nai (tuan_id, lop_id, noi_dung, nguoi_gui) VALUES (?,?,?,?)',
      body.tuan_id ? Number(body.tuan_id) || null : null, lop.id, nd, user ? `${user.ho_ten} (${user.vai_tro})` : chuoi(body.nguoi_gui, 80) || 'Học sinh (ẩn danh)');
    return { ok: true, thong_bao: 'Đã gửi phản hồi. Ban chấp hành Đoàn trường sẽ xem xét và trả lời qua GVCN.' };
  });

  r.get('/api/khieu-nai', ({ user, query }) => {
    const dk = []; const p = [];
    if (user.vai_tro === 'gvcn') { dk.push('lop_id = ?'); p.push(user.lop_id); }
    if (query.trang_thai && TRANG_THAI.includes(query.trang_thai)) { dk.push('trang_thai = ?'); p.push(query.trang_thai); }
    return db.all(`SELECT * FROM khieu_nai ${dk.length ? 'WHERE ' + dk.join(' AND ') : ''} ORDER BY (trang_thai = 'moi') DESC, id DESC LIMIT 300`, ...p);
  });

  r.put('/api/khieu-nai/:id', { roles: ['bch'] }, ({ user, params, body }) => {
    const k = db.get('SELECT * FROM khieu_nai WHERE id = ?', params.id);
    if (!k) throw new HttpError(404, 'Không tìm thấy phản hồi');
    if (!TRANG_THAI.includes(body.trang_thai)) throw new HttpError(400, 'Trạng thái không hợp lệ');
    const tl = chuoi(body.tra_loi, 600);
    if (body.trang_thai !== 'moi' && !tl) throw new HttpError(400, 'Cần ghi nội dung trả lời');
    db.run("UPDATE khieu_nai SET trang_thai = ?, tra_loi = ?, xu_ly_boi = ?, xu_ly_luc = datetime('now','localtime') WHERE id = ?", body.trang_thai, tl, user.ho_ten, k.id);
    ghiNhatKy(user, 'Xử lý phản hồi', `#${k.id} · ${k.lop_id}`, body.trang_thai);
    return { ok: true };
  });
}

module.exports = { register };
