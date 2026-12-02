// NHẬT KÝ & SAO LƯU (quản trị viên).
import { get, post, api, taiVe } from '../api.js';
import { esc, lam, toast, tabs, bang, hopThoai } from '../ui.js';

export async function render(root) {
  const st = { tab: 'sl' };
  root.innerHTML = '<h1>Nhật ký & sao lưu</h1><div id="tb"></div><div id="nd"></div>';
  const nd = root.querySelector('#nd');
  const veTabs = () => {
    root.querySelector('#tb').innerHTML = tabs([['sl', 'Sao lưu dữ liệu'], ['nk', 'Nhật ký thao tác']], st.tab);
    root.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.tab; veTabs(); tai(); }));
  };
  const tai = () => (st.tab === 'sl' ? veSl() : veNk()).catch((e) => { nd.innerHTML = `<div class="note bad">${esc(e.message)}</div>`; });

  async function veSl() {
    const ds = await get('/sao-luu');
    nd.innerHTML = `<div class="card"><p>Hệ thống <b>tự sao lưu mỗi ngày</b> (và mỗi lần khởi động), giữ 30 bản gần nhất trong thư mục <span class="code">du-lieu\sao-luu</span>. Nên chép định kỳ một bản ra USB hoặc ổ đám mây.</p>
      <div class="row"><button class="btn" id="tao">Tạo bản sao lưu ngay</button><label class="btn sec" style="margin:0;cursor:pointer">Tải bản sao lưu từ máy tính lên<input type="file" id="tl" accept=".sqlite" hidden></label></div></div>
      ${bang([{ t: 'Tên bản sao lưu', k: (x) => `<span class="code">${esc(x.ten)}</span>` }, { t: 'Dung lượng', k: (x) => `${(x.kich_thuoc / 1024).toFixed(0)} KB`, num: true },
        { t: '', k: (x) => `<button class="btn sm" data-kp="${esc(x.ten)}">Khôi phục</button> <button class="btn sm sec" data-t="${esc(x.ten)}">Tải về</button> <button class="btn sm ghost" data-x="${esc(x.ten)}">Xoá</button>` }], ds, { trong: 'Chưa có bản sao lưu.' })}
      <div class="note warn small" style="margin-top:14px">🔒 Chỉ <b>quản trị viên</b> mới khôi phục hoặc xoá bản sao lưu được, và phải <b>gõ lại mật khẩu</b> mỗi lần. <b>Khôi phục</b> sẽ thay toàn bộ số liệu thi đua (lớp, tuần, lỗi, điểm, học sinh, tài khoản, cấu hình) bằng nội dung bản đã chọn. Trước khi thay, hệ thống tự cất dữ liệu hiện tại thành một bản "truoc-khoi-phuc" để quay lại được. Nhật ký thao tác được giữ nguyên.</div>`;
    nd.querySelector('#tao').addEventListener('click', async (e) => { if (await lam(e.target, () => post('/sao-luu/tao'), 'Đã tạo bản sao lưu')) tai(); });
    nd.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => lam(b, () => taiVe(`/sao-luu/tai?ten=${encodeURIComponent(b.dataset.t)}`, b.dataset.t))));
    nd.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => hopThoai(`<h3 style="margin-top:0">Xoá bản sao lưu?</h3><p><span class="code">${esc(b.dataset.x)}</span></p>
      <label for="mkx">Mật khẩu quản trị viên</label><input id="mkx" type="password" autocomplete="current-password">
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" data-dong="no">Huỷ</button><button class="btn bad" id="ok">Xoá</button></div>`, {
      onMo: (m, dong) => m.querySelector('#ok').addEventListener('click', async (e) => {
        const r = await lam(e.target, () => api(`/sao-luu/${encodeURIComponent(b.dataset.x)}`, { method: 'DELETE', body: { mat_khau: m.querySelector('#mkx').value } }), 'Đã xoá');
        if (r) { dong(null); tai(); }
      }),
    })));
    nd.querySelectorAll('[data-kp]').forEach((b) => b.addEventListener('click', () => khoiPhuc(b.dataset.kp)));
    nd.querySelector('#tl').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 40 * 1024 * 1024) return toast('File lớn hơn 40 MB, không tải lên được', 'bad');
      const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
      const r = await lam(e.target, () => post('/sao-luu/tai-len', { noi_dung: b64 }), 'Đã tải lên và kiểm tra: đúng bản sao lưu của hệ thống');
      e.target.value = ''; if (r) tai();
    });
  }

  async function khoiPhuc(ten) {
    let tom;
    try { tom = await get(`/sao-luu/xem?ten=${encodeURIComponent(ten)}`); } catch (e) { return toast(e.message, 'bad'); }
    await hopThoai(`<h3 style="margin-top:0">Khôi phục từ bản sao lưu?</h3><p><span class="code">${esc(ten)}</span> có <b>${tom.lop}</b> lớp, <b>${tom.tuan}</b> tuần, <b>${tom.ghi_nhan}</b> dòng ghi nhận.</p>
      <div class="note bad small">Toàn bộ số liệu hiện tại sẽ bị thay bằng nội dung bản này (có cất sẵn một bản "truoc-khoi-phuc"). Tất cả người dùng nên ngừng nhập trong lúc khôi phục.</div>
      <label for="xn">Gõ <b>KHOI PHUC</b> để xác nhận</label><input id="xn" autocomplete="off">
      <label for="mk" style="margin-top:8px">Mật khẩu quản trị viên</label><input id="mk" type="password" autocomplete="current-password">
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" data-dong="no">Huỷ</button><button class="btn bad" id="ok">Khôi phục</button></div>`, {
      onMo: (m, dong) => m.querySelector('#ok').addEventListener('click', async (e) => {
        const r = await lam(e.target, () => post('/sao-luu/khoi-phuc', { ten, xac_nhan: m.querySelector('#xn').value.trim(), mat_khau: m.querySelector('#mk').value }));
        if (!r) return;
        dong(null);
        await hopThoai(`<h3 style="margin-top:0">Đã khôi phục xong</h3><p>Dữ liệu trước đó được cất ở <span class="code">${esc(r.ban_truoc)}</span>. Trang sẽ tải lại để nạp dữ liệu mới.</p><div class="row" style="justify-content:flex-end"><button class="btn" data-dong="ok">Tải lại</button></div>`);
        location.reload();
      }),
    });
  }
  async function veNk() {
    const ds = await get('/nhat-ky?gioi_han=300');
    nd.innerHTML = `<p class="muted small">300 thao tác gần nhất. Mọi thay đổi số liệu đều được ghi lại: ai, lúc nào, làm gì.</p>${bang([{ t: 'Lúc', k: (x) => esc(x.luc) }, { t: 'Người thực hiện', k: (x) => esc(x.ten) }, { t: 'Hành động', k: (x) => esc(x.hanh_dong) }, { t: 'Đối tượng', k: (x) => esc(x.doi_tuong) }, { t: 'Chi tiết', k: (x) => `<span class="small">${esc((x.chi_tiet || '').slice(0, 160))}</span>` }], ds)}`;
  }
  veTabs(); await tai();
}
