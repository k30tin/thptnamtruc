// PHẢN HỒI / KHIẾU NẠI: học sinh và GVCN gửi, BCH Đoàn xử lý và trả lời.
import { get, put, post } from '../api.js';
import { S } from '../app.js';
import { esc, lam, hopThoai, toast, giaTri, optionsLop, pill, bang, tabs } from '../ui.js';

const TT = { moi: ['Chờ xử lý', 'warn'], da_xu_ly: ['Đã xử lý', 'ok'], tu_choi: ['Không chấp nhận', 'gray'] };

export async function render(root) {
  const xuLy = ['admin', 'bch'].includes(S.user.vai_tro);
  const st = { loc: 'moi' };
  root.innerHTML = `<h1>Phản hồi về số liệu thi đua</h1>
    ${S.user.vai_tro === 'gvcn' ? `<div class="card"><h2>Gửi phản hồi</h2><form id="f"><div class="fgrid"><input type="hidden" name="lop_id" value="${esc(S.user.lop_id)}">
      <div class="full"><label>Nội dung (nêu rõ lỗi nào, tuần nào, vì sao chưa đúng)</label><textarea name="noi_dung" required minlength="10" maxlength="600"></textarea></div><div><button class="btn">Gửi cho BCH Đoàn</button></div></div></form></div>` : ''}
    <div id="tb"></div><div id="nd"></div>`;
  const nd = root.querySelector('#nd');
  const veTabs = () => {
    root.querySelector('#tb').innerHTML = tabs([['moi', 'Chờ xử lý'], ['da_xu_ly', 'Đã xử lý'], ['tu_choi', 'Không chấp nhận'], ['', 'Tất cả']], st.loc);
    root.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { st.loc = b.dataset.tab; veTabs(); tai(); }));
  };
  async function tai() {
    const d = await get(`/khieu-nai${st.loc ? '?trang_thai=' + st.loc : ''}`);
    nd.innerHTML = bang([{ t: 'Gửi lúc', k: (x) => esc(x.gui_luc.slice(0, 16)) }, { t: 'Lớp', k: 'lop_id' }, { t: 'Người gửi', k: (x) => esc(x.nguoi_gui) },
      { t: 'Nội dung', k: (x) => `${esc(x.noi_dung)}${x.tra_loi ? `<div class="note small ${x.trang_thai === 'da_xu_ly' ? 'ok' : ''}"><b>Trả lời (${esc(x.xu_ly_boi)}):</b> ${esc(x.tra_loi)}</div>` : ''}` },
      { t: 'Trạng thái', k: (x) => pill(...TT[x.trang_thai]) }, ...(xuLy ? [{ t: '', k: (x) => `<button class="btn sm sec" data-id="${x.id}">Xử lý</button>` }] : [])], d, { trong: 'Không có phản hồi nào.' });
    nd.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => {
      const x = d.find((y) => String(y.id) === b.dataset.id);
      hopThoai(`<h3 style="margin-top:0">Phản hồi lớp ${esc(x.lop_id)}</h3><p>${esc(x.noi_dung)}</p><form id="f"><div class="fgrid">
        <div class="full"><label>Kết quả</label><select name="trang_thai"><option value="da_xu_ly">Đã xử lý / chấp nhận</option><option value="tu_choi">Không chấp nhận</option><option value="moi">Giữ chờ xử lý</option></select></div>
        <div class="full"><label>Nội dung trả lời</label><textarea name="tra_loi" maxlength="600">${esc(x.tra_loi || '')}</textarea></div></div>
        <div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn ghost" data-dong="no">Huỷ</button><button class="btn">Lưu</button></div></form>`, {
        onMo: (m, dong) => m.querySelector('#f').addEventListener('submit', async (e) => {
          e.preventDefault();
          const r = await lam(e.submitter, () => put(`/khieu-nai/${x.id}`, giaTri(e.target)), 'Đã lưu');
          if (r) { dong(null); tai(); }
        }),
      });
    }));
  }
  root.querySelector('#f')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await lam(e.submitter, () => post('/cong-khai/khieu-nai', giaTri(e.target)));
    if (r) { toast(r.thong_bao, 'ok'); e.target.noi_dung.value = ''; tai(); }
  });
  veTabs(); await tai();
}
