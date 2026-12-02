// TRANG MỘT LỚP (công khai): điểm từng tuần đã công bố và các điểm trừ cấp lớp. Không nêu tên học sinh.
import { get } from '../api.js';
import { esc, so, hangHtml, ngayVN, bang } from '../ui.js';

export async function render(root, [id]) {
  const d = await get(`/cong-khai/lop/${encodeURIComponent(id || '')}`);
  const t = d.tung_tuan;
  root.innerHTML = `
    <p><a href="#/">← Về bảng xếp hạng</a></p>
    <h1>Lớp ${esc(d.lop.ten)}</h1>
    ${t.length ? '' : '<div class="note">Chưa có tuần nào được công bố.</div>'}
    ${t.length ? `<div class="grid g4">
      <div class="stat"><b>${hangHtml(t.at(-1).hang_khoi)}</b><span>Thứ hạng trong khối · tuần ${t.at(-1).so_tuan}</span></div>
      <div class="stat"><b>${so(t.at(-1).tong, 1)}</b><span>Điểm tuần gần nhất</span></div>
      <div class="stat"><b>${so(t.reduce((s, x) => s + x.tong, 0), 1)}</b><span>Tổng điểm ${t.length} tuần</span></div></div>
    <h2>Điểm từng tuần</h2>
    ${bang([
    { t: 'Tuần', k: (x) => `Tuần ${x.so_tuan} <small class="muted">${ngayVN(x.tu_ngay)}</small>${x.la_lop_truc ? ' <span class="pill warn">trực</span>' : ''}` },
    { t: 'Nề nếp', k: (x) => so(x.nenep, 1), num: true }, { t: 'Học tập', k: (x) => so(x.hoctap, 1), num: true },
    { t: 'Tổng', k: (x) => `<b>${so(x.tong, 1)}</b>`, num: true }, { t: 'Hạng khối', k: (x) => hangHtml(x.hang_khoi), num: true },
    { t: 'Điểm trừ của cả lớp', k: (x) => (x.tru_lop.length ? x.tru_lop.map((c) => `${esc(c.ten)} (${so(c.diem)})`).join('<br>') : '<span class="muted">Không có</span>') },
  ], [...t].reverse())}` : ''}
    <p class="small muted">Lỗi của từng bạn không hiện ở đây. Mỗi bạn tự xem trong <a href="#/tra-cuu">Tra cứu của em</a>.</p>`;
}
