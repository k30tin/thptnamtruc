// ĐỔI MẬT KHẨU (bắt buộc ở lần đăng nhập đầu).
import { post } from '../api.js';
import { S, napNguoiDung } from '../app.js';
import { lam, toast, giaTri } from '../ui.js';

export function render(root) {
  const batBuoc = S.user.doi_mat_khau;
  root.innerHTML = `
    <div class="loginbox card"><h1>Đổi mật khẩu</h1>
      ${batBuoc ? '<div class="note warn">Đây là lần đăng nhập đầu tiên (hoặc mật khẩu vừa được đặt lại). Vui lòng đặt mật khẩu mới của riêng mình.</div>' : ''}
      <form id="f"><div class="fgrid" style="grid-template-columns:1fr">
        <div><label for="a">Mật khẩu hiện tại</label><input id="a" name="mat_khau_cu" type="password" autocomplete="current-password" required></div>
        <div><label for="b">Mật khẩu mới</label><input id="b" name="mat_khau_moi" type="password" autocomplete="new-password" minlength="8" required><div class="hint">Ít nhất 8 ký tự, có cả chữ và số.</div></div>
        <div><label for="c">Nhập lại mật khẩu mới</label><input id="c" type="password" autocomplete="new-password" required></div>
        <div><button class="btn">Lưu mật khẩu mới</button></div></div></form></div>`;
  root.querySelector('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = giaTri(e.target);
    if (v.mat_khau_moi !== root.querySelector('#c').value) return toast('Hai lần nhập mật khẩu mới chưa giống nhau', 'bad');
    const r = await lam(e.submitter, () => post('/doi-mat-khau', v), 'Đã đổi mật khẩu');
    if (r) { await napNguoiDung(); location.hash = '#/quan-tri'; }
  });
}
