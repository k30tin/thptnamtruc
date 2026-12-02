// THI ĐUA GIÁO VIÊN CHỦ NHIỆM: 100 điểm gốc/học kỳ, mục tự động + mục nhập tay, xếp thứ và quy đổi điểm.
import { get, post, del, taiVe } from '../api.js';
import { S } from '../app.js';
import { xemAnh } from './_anh.js';
import { esc, so, lam, xacNhan, ngayVN, homNay, optionsLop, giaTri, tabs, hangHtml, dau, bang, pill } from '../ui.js';

const KQ = { nhat: 'Giải nhất', nhi: 'Giải nhì', ba: 'Giải ba', kk: 'Giải tư', nam: 'Giải năm', tren_tb: 'Trên trung bình khối', xung_phong: 'Xung phong gửi bài' };

export async function render(root) {
  const vt = S.user.vai_tro;
  const coNhap = ['admin', 'bgh', 'bch'].includes(vt);
  const st = { tab: 'bang', hk: 1 };
  root.innerHTML = `<h1>Thi đua giáo viên chủ nhiệm</h1><div class="row between"><div id="tb"></div><div class="seg" style="margin-bottom:14px"><button data-hk="1">Học kỳ I</button><button data-hk="2">Học kỳ II</button></div></div><div id="nd"></div>`;
  const nd = root.querySelector('#nd');
  const veTabs = () => {
    root.querySelector('#tb').innerHTML = tabs([['bang', vt === 'gvcn' ? 'Điểm của lớp em' : 'Bảng xếp loại'], ...(coNhap ? [['nhap', 'Nhập điểm theo tiêu chí']] : []), ['tc', 'Tiêu chí']], st.tab);
    root.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.tab; veTabs(); tai(); }));
    root.querySelectorAll('[data-hk]').forEach((b) => { b.classList.toggle('on', Number(b.dataset.hk) === st.hk); b.onclick = () => { st.hk = Number(b.dataset.hk); veTabs(); tai(); }; });
  };
  const tai = () => ({ bang: veBang, nhap: veNhap, tc: veTieuChi })[st.tab]().catch((e) => { nd.innerHTML = `<div class="note bad">${esc(e.message)}</div>`; });

  async function veBang() {
    const kq = await get(`/tong-hop/gvcn/${st.hk}`);
    const ds = [...kq.ds].sort((a, b) => a.hang - b.hang || a.ten.localeCompare(b.ten, 'vi', { numeric: true }));
    nd.innerHTML = `${vt !== 'gvcn' ? `<div class="row noprint" style="justify-content:flex-end;margin-bottom:10px"><button class="btn sec sm" id="xu">⬇ Xuất Excel (CSV)</button><button class="btn sec sm" id="in">🖨 In</button></div>` : ''}
      <div class="note small">Công thức: <b>100 điểm gốc + điểm cộng − điểm trừ</b>. Nếu ≥ 100 điểm và không vi phạm mục I.1, I.3, II.1 thì được quy đổi theo thứ hạng toàn trường: hạng 1–10 → ${S.cfg.quy_doi_gvcn[0].diem}, 11–20 → ${S.cfg.quy_doi_gvcn[1].diem}, 21–25 → ${S.cfg.quy_doi_gvcn[2].diem}, 26–30 → ${S.cfg.quy_doi_gvcn[3].diem}, 31–33 → ${S.cfg.quy_doi_gvcn[4].diem}.</div>
      ${bang([{ t: 'Hạng', k: (x) => hangHtml(x.hang), num: true }, { t: 'Lớp', k: (x) => `<b>${esc(x.ten)}</b>` }, { t: 'GVCN', k: (x) => esc(x.gvcn || '—') },
    { t: 'Tổng điểm', k: (x) => `<b>${so(x.tong, 1)}</b>`, num: true }, { t: 'Quy đổi', k: (x) => `<b>${so(x.quy_doi, 1)}</b>${x.ly_do_quy_doi ? `<div class="small muted">${esc(x.ly_do_quy_doi)}</div>` : ''}`, num: true },
    { t: 'Chi tiết', k: (x) => `<details><summary>${x.chi_tiet.length} khoản</summary><ul class="small" style="margin:6px 0;padding-left:1.1em">${x.chi_tiet.map((c) => `<li>${esc(c.ten)}${c.ghi_chu ? ' – ' + esc(c.ghi_chu) : ''}: ${dau(c.diem)}${c.tu_dong ? ' <span class="pill ok">tự động</span>' : ''}</li>`).join('') || '<li>Chưa có khoản nào</li>'}</ul></details>` }], ds)}`;
    nd.querySelectorAll('[data-anh]').forEach((b) => b.addEventListener('click', () => xemAnh(b.dataset.anh)));
    nd.querySelector('#in')?.addEventListener('click', () => window.print());
    nd.querySelector('#xu')?.addEventListener('click', (e) => lam(e.target, () => taiVe(`/xuat/gvcn/${st.hk}`, `thi-dua-gvcn-hk${st.hk}.csv`)));
  }

  async function veNhap() {
    const duoc = (t) => vt === 'admin' || ((t.theo_doi === 'BGH' || t.theo_doi === 'Chuyên môn') && vt === 'bgh') || ((t.theo_doi === 'Đoàn trường' || t.theo_doi === 'Ban LĐ') && vt === 'bch');
    const tc = S.tc.filter((t) => t.hoat_dong && !t.tu_dong && duoc(t));
    const muc = [...new Set(tc.map((t) => t.muc))];
    nd.innerHTML = `<div class="card"><h2>Ghi điểm theo tiêu chí</h2>
      <p class="small muted">Bạn chỉ thấy các tiêu chí thuộc phần mình theo dõi (${vt === 'bgh' ? 'BGH, Chuyên môn' : vt === 'bch' ? 'Đoàn trường, Ban Lao động' : 'tất cả'}). Các mục có công thức (hội thi, lao động, chất lượng thi, thứ tự lớp) hệ thống tự tính.</p>
      <form id="f"><div class="fgrid"><div><label>Lớp</label><select name="lop_id" required>${optionsLop(S.lops)}</select></div>
        <div class="full" style="grid-column:span 2"><label>Tiêu chí</label><select name="ma_tieu_chi" required><option value="">— Chọn tiêu chí —</option>${muc.map((m) => `<optgroup label="${esc(m)}">${tc.filter((t) => t.muc === m).map((t) => `<option value="${t.ma}">${t.ma} · ${esc(t.ten)} (${t.diem > 0 ? '+' : ''}${t.diem} đ)</option>`).join('')}</optgroup>`).join('')}</select></div>
        <div><label>Số lần</label><input name="so_lan" type="number" min="0.5" step="0.5" value="1"></div><div><label>Ngày</label><input name="ngay" type="date" value="${homNay()}" required></div>
        <div class="full"><label>Ghi chú</label><input name="ghi_chu" maxlength="300"></div><div><button class="btn">Ghi điểm</button></div></div></form></div>
      <div class="card"><h2>Đã ghi – học kỳ ${st.hk}</h2><div class="row" style="margin-bottom:8px"><select id="loc" style="max-width:200px">${optionsLop(S.lops)}</select></div><div id="ds"></div></div>`;
    const f = nd.querySelector('#f');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = await lam(e.submitter, () => post('/gvcn-ghi', { ...giaTri(f), so_lan: Number(f.so_lan.value), hoc_ky: st.hk }), 'Đã ghi điểm');
      if (r) { f.ghi_chu.value = ''; f.ma_tieu_chi.value = ''; ds(); }
    });
    const loc = nd.querySelector('#loc'); loc.addEventListener('change', ds);
    async function ds() {
      const d = await get(`/gvcn-ghi?hoc_ky=${st.hk}${loc.value ? '&lop_id=' + loc.value : ''}`);
      nd.querySelector('#ds').innerHTML = bang([{ t: 'Ngày', k: (x) => ngayVN(x.ngay) }, { t: 'Lớp', k: 'lop_id' }, { t: 'Tiêu chí', k: (x) => `${x.ma_tieu_chi} · ${esc(x.ten)}${x.ghi_chu ? `<div class="small muted">${esc(x.ghi_chu)}</div>` : ''}` },
        { t: 'Lần', k: 'so_lan', num: true }, { t: 'Điểm', k: (x) => dau(x.diem_don * x.so_lan), num: true }, { t: 'Theo dõi', k: (x) => pill(x.theo_doi, 'gray') },
        { t: '', k: (x) => (duoc(x) ? `<button class="btn sm ghost" data-x="${x.id}">Xoá</button>` : '') }], d, { trong: 'Chưa có dòng nào.' });
      nd.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', async () => { if (await xacNhan('Xoá dòng điểm này?', 'Xoá')) { await lam(b, () => del(`/gvcn-ghi/${b.dataset.x}`), 'Đã xoá'); ds(); } }));
    }
    ds();
  }

  async function veTieuChi() {
    const muc = [...new Set(S.tc.map((t) => t.muc))];
    nd.innerHTML = `<div class="note small">Tiêu chí đánh giá xếp loại thi đua GVCN năm học 2026–2027 (QĐ 174/QĐ-THPT NT). Tính 100 điểm theo học kỳ. Quản trị viên sửa điểm ở mục Cấu hình & danh mục.</div>` +
      muc.map((m) => `<h3>${esc(m)}</h3>${bang([{ t: 'Mã', k: 'ma' }, { t: 'Nội dung', k: (t) => esc(t.ten) + (t.tu_dong ? ' <span class="pill ok">tự động</span>' : '') }, { t: 'Điểm', k: (t) => dau(t.diem), num: true }, { t: 'Theo dõi', k: (t) => pill(t.theo_doi, 'gray') }], S.tc.filter((t) => t.muc === m))}`).join('');
  }

  veTabs(); await tai();
}
