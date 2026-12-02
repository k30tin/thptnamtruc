// TRA CỨU CỦA EM (công khai): Mã học sinh + mã tra cứu → xem lớp mình hạng mấy và bản thân có bị ghi lỗi gì không.
import { post } from '../api.js';
import { S } from '../app.js';
import { esc, so, lam, toast, ngayVN, optionsLop, giaTri, ghimLop } from '../ui.js';

/** Gom lỗi và việc làm tốt của học sinh theo tuần (tuần mới nhất ở trên). */
function theoTuan(d) {
  const m = new Map();
  const them = (x, loai) => { const t = m.get(x.so_tuan) || m.set(x.so_tuan, { loi: [], tot: [] }).get(x.so_tuan); t[loai].push(x); };
  d.vi_pham.forEach((x) => them(x, 'loi')); d.viec_tot.forEach((x) => them(x, 'tot'));
  if (!m.size) return '<div class="note ok">🎉 Em chưa có lỗi nào được ghi nhận. Cố gắng phát huy nhé!</div>';
  return [...m.entries()].sort((a, b) => b[0] - a[0]).map(([tuan, t]) => `<div class="card" style="margin:8px 0"><h3 style="margin-top:0">Tuần ${tuan}</h3>
    ${t.loi.length ? `<div><b>Lỗi:</b><ul>${t.loi.map((v) => `<li>${ngayVN(v.ngay)} – ${esc(v.ten)}${v.ghi_chu ? `<div class="small muted">${esc(v.ghi_chu)}</div>` : ''}</li>`).join('')}</ul></div>` : '<div class="note ok small">Tuần này em không có lỗi nào được ghi nhận 👍</div>'}
    ${t.tot.length ? `<div><b>Việc làm tốt:</b><ul>${t.tot.map((v) => `<li>${ngayVN(v.ngay)} – ${esc(v.ten)}</li>`).join('')}</ul></div>` : ''}</div>`).join('') + (d.vi_pham.length ? '' : '<div class="note ok">🎉 Em chưa có lỗi nào được ghi nhận. Cố gắng phát huy nhé!</div>');
}

export async function render(root) {
  root.innerHTML = `
    <h1>Tra cứu của em</h1>
    <div class="grid g2">
      <div class="card"><h2>Xem lỗi của mình</h2>
        <p class="muted small">Nhập Mã học sinh và mã tra cứu do GVCN phát (xem xong em có thể tự đổi sang mã dễ nhớ). Em chỉ xem được thông tin của chính mình.</p>
        <form id="f" autocomplete="off"><div class="fgrid">
          <div><label for="ma">Mã học sinh</label><input id="ma" name="ma" required maxlength="30" autocapitalize="characters" placeholder="Ví dụ: 10A1-05"></div>
          <div><label for="pin">Mã tra cứu</label><input id="pin" name="pin" type="password" autocomplete="off" required inputmode="numeric" maxlength="6" pattern="\\d{4,6}" placeholder="4–6 chữ số"></div>
          <div class="full"><button class="btn">Xem kết quả</button></div></div></form>
        <div id="kq"></div></div>
      <div class="card"><h2>Gửi phản hồi</h2>
        <p class="muted small">Em thấy lớp mình bị ghi chưa đúng? Gửi cho Ban chấp hành Đoàn trường xem xét. Hãy nêu rõ lỗi gì, ngày nào, vì sao chưa đúng.</p>
        <form id="fp"><div class="fgrid">
          <div><label for="lopP">Lớp</label><select id="lopP" name="lop_id" required>${optionsLop(S.lops, ghimLop.lay())}</select></div>
          <div><label for="ngP">Tên em (không bắt buộc)</label><input id="ngP" name="nguoi_gui" maxlength="80"></div>
          <div class="full"><label for="ndP">Nội dung</label><textarea id="ndP" name="noi_dung" required minlength="10" maxlength="600"></textarea></div>
          <div class="full"><button class="btn sec">Gửi phản hồi</button></div></div></form></div>
      <div class="card"><h2>Em là cán sự nề nếp của lớp?</h2><p class="muted small">Học sinh được GVCN giao nhiệm vụ nhập nề nếp hằng tuần vào trang riêng bằng mã nhập liệu.</p><a class="btn sec" href="#/can-su">Vào trang Lớp nhập số liệu (cán sự)</a></div>
    </div>`;

  root.querySelector('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = await lam(e.submitter, () => post('/cong-khai/tra-cuu-hs', giaTri(e.target)));
    const kq = root.querySelector('#kq');
    if (!d) { kq.innerHTML = ''; return; }
    const xh = d.xep_hang;
    kq.innerHTML = `
      <h3>Lớp ${esc(d.lop)}${xh ? '' : ''}</h3>
      ${xh ? `<div class="note ok">Tuần ${xh.so_tuan}: lớp em được <b>${so(xh.tong, 1)} điểm</b>, xếp thứ <b>${xh.hang_khoi}/${xh.tong_lop_khoi}</b> trong khối.</div>` : '<div class="note">Chưa có tuần nào được công bố.</div>'}
      <details class="note small"><summary><b>Đổi mã tra cứu cho dễ nhớ</b></summary>
        <form id="fd" autocomplete="off" style="margin-top:8px"><div class="fgrid"><div><label for="pm">Mã mới (4–6 chữ số)</label><input id="pm" type="password" autocomplete="off" required inputmode="numeric" maxlength="6" pattern="\\d{4,6}"></div>
        <div><button class="btn sec">Đổi mã</button></div></div>
        <p class="muted small">Không dùng số thứ tự, số lặp hay số liền nhau. Không nói mã này cho bạn khác.</p></form></details>
      <h3>Ghi nhận theo từng tuần</h3>
      ${theoTuan(d)}
      ${d.goi_y.length ? `<div class="note warn"><b>Lưu ý theo Quy định xử lý học sinh vi phạm:</b><ul>${d.goi_y.map((g) => `<li>Tháng ${g.thang.slice(5)}: ${esc(g.noi_dung)} → ${esc(g.bien_phap)}</li>`).join('')}</ul><small>Quyết định cuối cùng thuộc về GVCN / Hiệu trưởng.</small></div>` : ''}`;
  });

  root.querySelector('#kq').addEventListener('submit', async (e) => {
    if (e.target.id !== 'fd') return;
    e.preventDefault();
    const f = root.querySelector('#f'); const pm = e.target.querySelector('#pm');
    const r = await lam(e.submitter, () => post('/cong-khai/doi-ma-tra-cuu', { ma: f.ma.value, pin: f.pin.value, pin_moi: pm.value }));
    if (r) { f.pin.value = pm.value; pm.value = ''; toast('Đã đổi mã tra cứu. Từ lần sau em dùng mã mới nhé.', 'ok'); }
  });

  root.querySelector('#fp').addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await lam(e.submitter, () => post('/cong-khai/khieu-nai', giaTri(e.target)));
    if (r) { toast(r.thong_bao, 'ok'); e.target.reset(); }
  });
}
