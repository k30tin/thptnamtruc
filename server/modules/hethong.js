'use strict';
// MODULE HỆ THỐNG: tổng quan, thông báo, nhật ký thao tác, sao lưu dữ liệu.
const fs = require('node:fs');
const path = require('node:path');
const db = require('../db');
const E = require('../engine');
const { DatabaseSync } = require('node:sqlite');
const { HttpError } = require('../http');
const { ghiNhatKy, chuoi, homNay, xacMinhQuanTri } = require('../tienich');

const THU_MUC_SAO_LUU = path.join(path.dirname(db.file), 'sao-luu');

function taoBanSaoLuu(nhan = 'tu-dong') {
  fs.mkdirSync(THU_MUC_SAO_LUU, { recursive: true });
  const ten = `thi-dua-${new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)}-${nhan}.sqlite`;
  const dich = path.join(THU_MUC_SAO_LUU, ten);
  db.exec(`VACUUM INTO '${dich.replace(/'/g, "''")}'`);
  // Giữ tối đa 30 bản gần nhất
  const ds = fs.readdirSync(THU_MUC_SAO_LUU).filter((f) => f.endsWith('.sqlite')).sort();
  for (const f of ds.slice(0, Math.max(0, ds.length - 30))) fs.unlinkSync(path.join(THU_MUC_SAO_LUU, f));
  return { ten, dich };
}

function register(r) {
  dangKyKhoiPhuc(r);
  r.get('/api/tong-quan', ({ user }) => {
    const hom = homNay();
    const tuanNay = db.get('SELECT * FROM tuan WHERE tu_ngay <= ? AND den_ngay >= ?', hom, hom)
      || db.get('SELECT * FROM tuan WHERE tu_ngay <= ? ORDER BY so_tuan DESC LIMIT 1', hom);
    const o = {
      nguoi_dung: user.ho_ten, vai_tro: user.vai_tro, tuan_hien_tai: tuanNay || null,
      so_tuan: db.get('SELECT COUNT(*) n FROM tuan').n, so_tuan_cong_bo: db.get('SELECT COUNT(*) n FROM tuan WHERE cong_bo = 1').n,
      so_khieu_nai_moi: db.get("SELECT COUNT(*) n FROM khieu_nai WHERE trang_thai = 'moi'").n,
      so_hs: db.get('SELECT COUNT(*) n FROM hs WHERE hoat_dong = 1').n,
    };
    if (tuanNay) {
      o.ghi_nhan_tuan = db.get('SELECT COUNT(*) n FROM ghi_nhan WHERE tuan_id = ? AND da_xoa = 0', tuanNay.id).n;
      const co = new Set(db.all('SELECT lop_id FROM hoc_tap_tuan WHERE tuan_id = ?', tuanNay.id).map((x) => x.lop_id));
      o.lop_chua_nhap_gio = E.dsLop().filter((l) => !co.has(l.id)).map((l) => l.id);
      if (user.vai_tro === 'gvcn') {
        o.lop_cua_toi = user.lop_id;
        const kq = E.tinhTuan(tuanNay.id); const x = kq.ds.find((d) => d.lop_id === user.lop_id);
        o.lop_toi_tuan = { tong: x.tong, hang_khoi: x.hang_khoi, la_lop_truc: x.la_lop_truc };
      }
    }
    return o;
  });

  r.post('/api/thong-bao', { roles: ['bch', 'bgh'] }, ({ user, body }) => {
    const td = chuoi(body.tieu_de, 150);
    if (!td) throw new HttpError(400, 'Cần có tiêu đề thông báo');
    db.run('INSERT INTO thong_bao (tieu_de, noi_dung, ghim, nguoi) VALUES (?,?,?,?)', td, chuoi(body.noi_dung, 1500), body.ghim ? 1 : 0, user.ho_ten);
    ghiNhatKy(user, 'Đăng thông báo', td);
    return { ok: true };
  });
  r.del('/api/thong-bao/:id', { roles: ['bch', 'bgh'] }, ({ user, params }) => {
    db.run('UPDATE thong_bao SET da_xoa = 1 WHERE id = ?', params.id);
    ghiNhatKy(user, 'Xoá thông báo', params.id);
    return { ok: true };
  });

  r.get('/api/nhat-ky', { roles: [] }, ({ query }) => {
    const lim = Math.min(Number(query.gioi_han) || 200, 1000);
    return db.all('SELECT * FROM nhat_ky ORDER BY id DESC LIMIT ?', lim);
  });

  r.get('/api/sao-luu', { roles: [] }, () => {
    const ds = fs.existsSync(THU_MUC_SAO_LUU) ? fs.readdirSync(THU_MUC_SAO_LUU).filter((f) => f.endsWith('.sqlite')).sort().reverse() : [];
    return ds.map((f) => ({ ten: f, kich_thuoc: fs.statSync(path.join(THU_MUC_SAO_LUU, f)).size }));
  });
  r.post('/api/sao-luu/tao', { roles: [] }, ({ user }) => {
    const b = taoBanSaoLuu('thu-cong');
    ghiNhatKy(user, 'Tạo bản sao lưu', b.ten);
    return { ten: b.ten };
  });
  r.get('/api/sao-luu/tai', { roles: [] }, ({ user, query }) => {
    const ten = path.basename(String(query.ten || ''));
    const f = path.join(THU_MUC_SAO_LUU, ten);
    if (!ten.endsWith('.sqlite') || !fs.existsSync(f)) throw new HttpError(404, 'Không có bản sao lưu này');
    ghiNhatKy(user, 'Tải bản sao lưu', ten);
    return { __raw: { type: 'application/octet-stream', body: fs.readFileSync(f), filename: ten } };
  });
}


const TEN_AN_TOAN = /^[A-Za-z0-9._-]+\.sqlite$/;
const duongDan = (ten) => {
  ten = path.basename(String(ten || ''));
  const f = path.join(THU_MUC_SAO_LUU, ten);
  if (!TEN_AN_TOAN.test(ten) || !fs.existsSync(f)) throw new HttpError(404, 'Không có bản sao lưu này');
  return f;
};

/** Kiểm tra một file có đúng là bản sao lưu của hệ thống này không (không đụng dữ liệu đang chạy). */
function kiemTraBanSaoLuu(file) {
  const dau = Buffer.alloc(16); const fd = fs.openSync(file, 'r'); fs.readSync(fd, dau, 0, 16, 0); fs.closeSync(fd);
  if (dau.toString('latin1', 0, 15) !== 'SQLite format 3') throw new HttpError(400, 'Đây không phải file sao lưu của hệ thống (.sqlite)');
  let b;
  try {
    b = new DatabaseSync(file, { readOnly: true });
    const co = new Set(b.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name));
    for (const t of ['cau_hinh', 'nguoi_dung', 'lop', 'tuan', 'ghi_nhan']) if (!co.has(t)) throw new HttpError(400, `File thiếu bảng "${t}" nên không phải bản sao lưu của hệ thống`);
    const nAdmin = b.prepare("SELECT COUNT(*) n FROM nguoi_dung WHERE vai_tro='admin' AND hoat_dong=1").get().n;
    if (!nAdmin) throw new HttpError(400, 'Bản sao lưu không có tài khoản quản trị nào đang dùng, khôi phục sẽ không ai đăng nhập được');
    return { lop: b.prepare('SELECT COUNT(*) n FROM lop').get().n, tuan: b.prepare('SELECT COUNT(*) n FROM tuan').get().n, ghi_nhan: b.prepare('SELECT COUNT(*) n FROM ghi_nhan').get().n };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, 'File sao lưu bị hỏng hoặc không đọc được');
  } finally { try { b?.close(); } catch { /* bỏ qua */ } }
}

/** Ghi đè dữ liệu nghiệp vụ bằng nội dung bản sao lưu. Giữ nguyên nhật ký và phiên đăng nhập. Tất cả hoặc không gì cả. */
function khoiPhucTu(file) {
  const tom = kiemTraBanSaoLuu(file);
  const truoc = taoBanSaoLuu('truoc-khoi-phuc');
  db.exec(`ATTACH DATABASE '${file.replace(/'/g, "''")}' AS sl`);
  try {
    const giu = new Set(['nhat_ky', 'phien', 'sqlite_sequence']);
    const bangs = db.all("SELECT name FROM main.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").map((r) => r.name).filter((t) => !giu.has(t));
    const coSl = new Set(db.all("SELECT name FROM sl.sqlite_master WHERE type='table'").map((r) => r.name));
    db.tx(() => {
      for (const t of bangs) {
        db.run(`DELETE FROM main."${t}"`);
        if (!coSl.has(t)) continue;
        const a = new Set(db.all(`PRAGMA sl.table_info("${t}")`).map((c) => c.name));
        const chung = db.all(`PRAGMA main.table_info("${t}")`).map((c) => c.name).filter((c) => a.has(c));
        if (chung.length) db.run(`INSERT INTO main."${t}" (${chung.map((c) => `"${c}"`).join(',')}) SELECT ${chung.map((c) => `"${c}"`).join(',')} FROM sl."${t}"`);
      }
    });
  } finally { db.exec('DETACH DATABASE sl'); }
  return { tom_tat: tom, ban_truoc: truoc.ten };
}

function dangKyKhoiPhuc(r) {
  r.post('/api/sao-luu/khoi-phuc', { roles: [] }, ({ user, body }) => {
    if (body.xac_nhan !== 'KHOI PHUC') throw new HttpError(400, 'Cần gõ đúng chữ KHOI PHUC để xác nhận');
    xacMinhQuanTri(user, body.mat_khau);
    const f = duongDan(body.ten);
    const kq = khoiPhucTu(f);
    db.run('DELETE FROM phien WHERE nguoi_dung_id NOT IN (SELECT id FROM nguoi_dung WHERE hoat_dong = 1)');
    ghiNhatKy(user, 'KHÔI PHỤC DỮ LIỆU', path.basename(f), `Dữ liệu trước đó được cất ở ${kq.ban_truoc}`);
    return kq;
  });

  // Tải một file sao lưu từ máy tính lên (gửi dạng base64, tối đa ~40 MB)
  r.post('/api/sao-luu/tai-len', { roles: [], bodyMax: 56 * 1024 * 1024 }, ({ user, body }) => {
    const buf = Buffer.from(String(body.noi_dung || ''), 'base64');
    if (buf.length < 4096) throw new HttpError(400, 'File quá nhỏ hoặc rỗng');
    fs.mkdirSync(THU_MUC_SAO_LUU, { recursive: true });
    const ten = `tai-len-${new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)}.sqlite`;
    const f = path.join(THU_MUC_SAO_LUU, ten);
    fs.writeFileSync(f, buf);
    try { const tom = kiemTraBanSaoLuu(f); ghiNhatKy(user, 'Tải lên bản sao lưu', ten, tom); return { ten, tom_tat: tom }; }
    catch (e) { fs.unlinkSync(f); throw e; }
  });

  r.get('/api/sao-luu/xem', { roles: [] }, ({ query }) => kiemTraBanSaoLuu(duongDan(query.ten)));

  r.del('/api/sao-luu/:ten', { roles: [] }, ({ user, params, body }) => {
    xacMinhQuanTri(user, body.mat_khau);
    const f = duongDan(params.ten);
    fs.unlinkSync(f);
    ghiNhatKy(user, 'Xoá bản sao lưu', params.ten);
    return { ok: true };
  });
}

module.exports = { register, taoBanSaoLuu, khoiPhucTu };
