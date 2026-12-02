'use strict';
// KIỂM TRA TÍNH ĐỘC LẬP CỦA TỪNG MODULE (1.67.0): trên một BẢN SAO tạm của mã nguồn, lần lượt làm hỏng từng module máy chủ
// (ném lỗi ngay khi nạp), bật máy chủ và xem còn bao nhiêu module khác trả lời. Đạt = mỗi lần chỉ module bị hỏng không trả lời.
// Chạy: node tests/doc-lap-module.js   (không đụng dữ liệu thật; dùng dữ liệu demo trong thư mục tạm)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const goc = path.join(__dirname, '..');
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'td-doclap-'));
const ban = path.join(tam, 'ma-nguon');
fs.cpSync(goc, ban, { recursive: true, filter: (p) => !/[\\/](du-lieu|node_modules|\.git)([\\/]|$)/.test(p) && !/\.jpg$/i.test(p) });
const DB_FILE = path.join(tam, 'doclap.sqlite');
const env = { ...process.env, DB_FILE, PORT: '3093', KHONG_HTTPS: '1', KHONG_SAO_LUU: '1' };
spawnSync(process.execPath, [path.join(ban, 'tools', 'du-lieu-mau.js')], { env, cwd: ban });

// [module, phương thức, đường dẫn] — module "sống" khi trả lời khác 404 (401/400 nghĩa là đường dẫn có mặt nhưng cần đăng nhập/tham số)
const DIEM_KIEM = [['taikhoan', 'GET', '/nguoi-dung'], ['danhmuc', 'GET', '/lop'], ['tuan', 'GET', '/tuan'], ['nhaplieu', 'GET', '/ghi-nhan?tuan_id=3'], ['baocaolop', 'GET', '/bao-cao-lop?tuan_id=3'],
  ['hosolop', 'GET', '/gvcn-ghi?hoc_ky=1'], ['hoithi', 'GET', '/hoat-dong?hoc_ky=1'], ['laodongvs', 'GET', '/lao-dong?hoc_ky=1'], ['gvcnds', 'POST', '/gvcn-ds/luu'], ['anh', 'GET', '/anh?loai=hoi_thi'],
  ['nennep', 'GET', '/nen-nep/anh?tuan_id=3'], ['viphamthi', 'GET', '/vi-pham-thi'], ['tonghop', 'GET', '/tong-hop/ky/1'], ['hocsinh', 'GET', '/hoc-sinh/thong-ke'], ['khieunai', 'GET', '/khieu-nai'],
  ['congkhai', 'GET', '/cong-khai/thong-tin'], ['hethong', 'GET', '/tong-quan']];

const doi = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function hoi(m, p) { try { return (await fetch('http://localhost:3093/api' + p, { method: m, headers: { 'content-type': 'application/json' }, body: m === 'POST' ? '{}' : undefined })).status; } catch { return 0; } }

(async () => {
  let loi = 0;
  for (const [mod] of DIEM_KIEM) {
    const tep = path.join(ban, 'server', 'modules', mod + '.js');
    const nguyen = fs.readFileSync(tep, 'utf8');
    fs.writeFileSync(tep, "throw new Error('LOI GIA LAP de thu tinh doc lap');\n" + nguyen);
    const sv = spawn(process.execPath, ['server.js'], { cwd: ban, env, stdio: 'ignore' });
    let len = false; for (let i = 0; i < 40 && !len; i++) { await doi(250); try { len = (await fetch('http://localhost:3093/')).ok; } catch { /* chưa lên */ } }
    const chet = [];
    for (const [m, pt, dg] of DIEM_KIEM) { if ((await hoi(pt, dg)) === 404 || !len) chet.push(m); }
    sv.kill(); fs.writeFileSync(tep, nguyen); await doi(300);
    const dat = len && chet.length === 1 && chet[0] === mod;
    if (!dat) loi++;
    console.log(`${dat ? '✔' : '✖'} làm hỏng "${mod}" → không trả lời: ${chet.join(', ') || '(không có)'}${len ? '' : ' [máy chủ không lên]'}`);
  }
  console.log(`\nĐạt ${DIEM_KIEM.length - loi} · Lỗi ${loi}`);
  try { fs.rmSync(tam, { recursive: true, force: true }); } catch { /* bỏ qua */ }
  process.exit(loi ? 1 : 0);
})();
