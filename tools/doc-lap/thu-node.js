'use strict';
// THỬ NỀN CHẠY ĐỘC LẬP TRÊN NODE (không đụng dữ liệu thật): nạp nguyên mã máy chủ qua nen.js, dùng SQLite trong bộ nhớ,
// đăng nhập admin, gọi một loạt đường dẫn API. Chạy: node tools/doc-lap/thu-node.js
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync: Goc } = require('node:sqlite');
const taoNen = require('./nen.js');

const GOC = path.join(__dirname, '..', '..');
function thu(thuMuc, ra, tien) {
  for (const d of fs.readdirSync(path.join(GOC, thuMuc), { withFileTypes: true })) {
    const rel = `${thuMuc}/${d.name}`;
    if (d.isDirectory()) { if (d.name !== 'ocr') thu(rel, ra); } else if (d.name.endsWith('.js')) ra[rel] = fs.readFileSync(path.join(GOC, rel), 'utf8');
  }
}
const nguon = {}; thu('server', nguon);
nguon['package.json'] = fs.readFileSync(path.join(GOC, 'package.json'), 'utf8');

const nen = taoNen({
  dbFile: '/du-lieu/thi-dua.sqlite', maBan: 'thu', nguon,
  taoDatabaseSync: () => class extends Goc {
    constructor() { super(':memory:'); }
    prepare(sql) { return super.prepare(sql); }
  },
});

let loi = 0;
const ok = (dk, ten, chiTiet = '') => { console.log(`${dk ? '  ĐẠT' : '  LỖI'}  ${ten} ${chiTiet}`); if (!dk) loi++; };

// SHA-256 tự viết phải khớp với crypto của Node
const crypto = require('node:crypto');
for (const s of ['', 'abc', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'Tiếng Việt có dấu '.repeat(20)]) {
  const mine = Buffer.from(nen.sha256(Buffer.from(s))).toString('hex'); const ref = crypto.createHash('sha256').update(s).digest('hex');
  ok(mine === ref, `sha256(${s.length} ký tự)`);
}
{
  const t0 = Date.now(); const salt = crypto.randomBytes(16);
  const mine = Buffer.from(nen.cryptoShim.scryptSync('Mật khẩu thử 123', salt, 64)).toString('hex');
  ok(mine === crypto.scryptSync('Mật khẩu thử 123', salt, 64).toString('hex'), 'scrypt tự viết khớp scrypt của Node', `(${Date.now() - t0} ms)`);
}
ok(nen.Buf.from('aGVsbG8=', 'base64').toString() === 'hello' && nen.Buf.from('hello').toString('base64') === 'aGVsbG8=', 'Buffer base64');
ok(nen.path.join('server/modules', '../db') === 'server/db', 'path.join');

(async () => {
  const kq = nen.khoiDong('Thu12345x');
  ok(kq.hong.length === 0, 'nạp đủ 17 module máy chủ', kq.hong.join(','));
  let cookie = '';
  const g = async (method, url, body) => {
    const r = await nen.goi({ method, url, body: body ? JSON.stringify(body) : undefined, headers: cookie ? { cookie } : {} });
    if (r.setCookie) cookie = r.setCookie.split(';')[0];
    return r;
  };
  let r = await g('GET', '/api/cong-khai/lop-ds'); const lops = JSON.parse(r.body);
  ok(r.status === 200 && lops.length === 33, 'danh sách lớp công khai', `(${lops.length} lớp)`);
  r = await g('GET', '/api/lop'); ok(r.status === 401, 'chưa đăng nhập bị chặn (401)');
  r = await g('POST', '/api/dang-nhap', { ten_dang_nhap: 'admin', mat_khau: 'sai-mat-khau' }); ok(r.status === 401, 'sai mật khẩu bị từ chối');
  r = await g('POST', '/api/dang-nhap', { ten_dang_nhap: 'admin', mat_khau: 'Thu12345x' }); ok(r.status === 200 && cookie.startsWith('sid='), 'đăng nhập admin');
  r = await g('GET', '/api/lop'); ok(r.status === 403, 'phải đổi mật khẩu lần đầu', JSON.parse(r.body).loi || '');
  r = await g('POST', '/api/doi-mat-khau', { mat_khau_cu: 'Thu12345x', mat_khau_moi: 'Moi12345xy' });
  ok(r.status === 200, 'đổi mật khẩu lần đầu', r.status === 200 ? '' : r.body);
  for (const [url, ten] of [['/api/lop', 'lớp'], ['/api/tuan', 'tuần'], ['/api/danh-muc-loi', 'danh mục lỗi'], ['/api/tieu-chi-gvcn', 'tiêu chí GVCN'], ['/api/cau-hinh', 'cấu hình'], ['/api/tong-quan', 'tổng quan'], ['/api/nguoi-dung', 'người dùng']]) {
    r = await g('GET', url); ok(r.status === 200, `GET ${ten}`, r.status === 200 ? '' : r.body);
  }
  r = await g('POST', '/api/tuan/tao-hang-loat', { bat_dau: '2026-09-07', so_tuan: 35, so_tuan_ky_1: 18, tet_tu: '2027-02-08', tet_den: '2027-02-14' });
  ok(r.status === 200, 'tạo lịch 35 tuần', r.status === 200 ? r.body : r.body);
  r = await g('GET', '/api/tuan'); const tuans = JSON.parse(r.body); ok(tuans.length >= 35, 'có tuần', `(${tuans.length})`);
  // lưu thử một ghi nhận
  const loiDm = JSON.parse((await g('GET', '/api/danh-muc-loi')).body);
  r = await g('POST', '/api/ghi-nhan', { tuan_id: tuans[0].id, lop_id: lops[0].id, ma_loi: loiDm[0].ma, so_luong: 1, ngay: tuans[0].tu_ngay });
  ok(r.status === 200, 'ghi nhận một lỗi', r.status === 200 ? '' : r.body);
  r = await g('GET', `/api/bao-cao/tuan/${tuans[0].id}`); console.log('  (thông tin) báo cáo tuần:', r.status, r.body.slice(0, 80));
  r = await g('GET', '/api/he-thong/sao-luu'); console.log('  (thông tin) sao lưu:', r.status, r.body.slice(0, 100));
  r = await g('GET', '/api/khong-co'); ok(r.status === 404, 'đường dẫn lạ trả 404');
  console.log(loi ? `\n${loi} LỖI` : '\nTẤT CẢ ĐẠT');
  process.exit(loi ? 1 : 0);
})().catch((e) => { console.error('Hỏng:', e); process.exit(1); });
