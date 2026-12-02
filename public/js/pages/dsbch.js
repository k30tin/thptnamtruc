// BAN CHẤP HÀNH ĐOÀN TRƯỜNG: danh sách các đồng chí BCH đang hoạt động, lớp và nhiệm vụ được giao.
import { get } from '../api.js';
import { S } from '../app.js';
import { esc, bang } from '../ui.js';

export async function render(root) {
  const ds = await get('/ds-bch');
  const lopTen = (id) => (S.lops.find((l) => l.id === id) || {}).ten || id || '—';
  const admin = S.user.vai_tro === 'admin';
  root.innerHTML = `<h1>Ban chấp hành Đoàn trường</h1>
    <div class="card"><div class="row between"><h2 style="margin:0">Danh sách BCH đang hoạt động: ${ds.length} đồng chí</h2>
      ${admin ? '<a class="btn sec sm" href="#/nguoi-dung">Thêm / sửa tài khoản BCH</a>' : ''}</div>
      <div style="margin-top:10px">${bang([
        { t: 'STT', k: (x, i) => String(ds.indexOf(x) + 1) },
        { t: 'Họ tên', k: (x) => `<b>${esc(x.ho_ten)}</b>` },
        { t: 'Lớp', k: (x) => esc(lopTen(x.lop_id)) },
        { t: 'Nhiệm vụ được giao', k: (x) => (x.nhiem_vu.length ? x.nhiem_vu.map(esc).join('; ') : '<span class="muted">Nhập nề nếp, theo dõi chung</span>') },
      ], ds, { trong: 'Chưa có tài khoản BCH nào. Quản trị viên tạo ở Quản trị → Tài khoản.' })}</div></div>`;
}
