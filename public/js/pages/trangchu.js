// TRANG CHỦ CÔNG KHAI: bảng xếp hạng thi đua các lớp trong khối theo tuần / tháng / học kỳ.
import { get } from '../api.js';
import { S } from '../app.js';
import { esc, so, hangHtml, ngayVN, ghimLop, optionsLop } from '../ui.js';

export async function render(root) {
  const tt = await get('/cong-khai/thong-tin');
  S.thongTin = tt;
  const st = { che: 'tuan', khoi: 0, tuan: tt.tuan[0]?.id, thang: '', hk: 1 };
  const lopMinh = ghimLop.lay();
  if (lopMinh) st.khoi = Number(lopMinh.slice(0, 2));
  else st.khoi = 10;
  const thangs = [...new Set(tt.tuan.map((t) => t.tu_ngay.slice(0, 7)))].sort().reverse();
  st.thang = thangs[0] || '';

  root.innerHTML = `
    <section class="hero"><h1>Lớp mình đang xếp thứ mấy?</h1>
      <p>Bảng xếp hạng thi đua nề nếp và học tập giữa các lớp trong khối · ${esc(S.cfg.truong || '')} · Năm học ${esc(S.cfg.nam_hoc || '')}</p></section>
    ${tt.thong_bao.length ? `<div class="card"><h2>📢 Thông báo</h2>${tt.thong_bao.map((t) => `<details ${t.ghim ? 'open' : ''}><summary>${t.ghim ? '📌 ' : ''}${esc(t.tieu_de)} <small class="muted">· ${ngayVN(t.luc.slice(0, 10))}</small></summary><p>${esc(t.noi_dung).replace(/\n/g, '<br>')}</p></details>`).join('')}</div>` : ''}
    <div class="card">
      <div class="row between" style="margin-bottom:12px">
        <div class="seg" id="che" role="group" aria-label="Kỳ xếp hạng"><button data-v="tuan">Theo tuần</button><button data-v="thang">Theo tháng</button><button data-v="hk1">Học kỳ I</button><button data-v="hk2">Học kỳ II</button></div>
        <div id="chonKy"></div>
      </div>
      <div class="row between" style="margin-bottom:12px">
        <div class="seg" id="khoi" role="group" aria-label="Khối"><button data-v="10">Khối 10</button><button data-v="11">Khối 11</button><button data-v="12">Khối 12</button></div>
        <div style="min-width:210px"><label for="lopEm" class="small muted" style="margin:0">Lớp của em (để lớp được tô sáng)</label>
          <select id="lopEm">${optionsLop(S.lops, lopMinh)}</select></div>
      </div>
      <div id="kq" aria-live="polite"></div>
    </div>
    <p class="small muted">Điểm xếp hạng chỉ hiện sau khi Ban chấp hành Đoàn trường công bố. Em thấy có điểm chưa đúng? Vào <a href="#/tra-cuu">Tra cứu của em</a> để gửi phản hồi.</p>`;

  const veChonKy = () => {
    const el = root.querySelector('#chonKy');
    if (st.che === 'tuan') el.innerHTML = tt.tuan.length ? `<select id="selTuan" aria-label="Chọn tuần">${tt.tuan.map((t) => `<option value="${t.id}" ${t.id === st.tuan ? 'selected' : ''}>Tuần ${t.so_tuan} · ${ngayVN(t.tu_ngay)} – ${ngayVN(t.den_ngay)}</option>`).join('')}</select>` : '';
    else if (st.che === 'thang') el.innerHTML = thangs.length ? `<select id="selThang" aria-label="Chọn tháng">${thangs.map((m) => `<option value="${m}" ${m === st.thang ? 'selected' : ''}>Tháng ${m.slice(5)}/${m.slice(0, 4)}</option>`).join('')}</select>` : '';
    else el.innerHTML = '';
    el.querySelector('#selTuan')?.addEventListener('change', (e) => { st.tuan = Number(e.target.value); tai(); });
    el.querySelector('#selThang')?.addEventListener('change', (e) => { st.thang = e.target.value; tai(); });
  };
  const danhDau = () => {
    root.querySelectorAll('#che button').forEach((b) => b.classList.toggle('on', b.dataset.v === (st.che === 'hk' ? 'hk' + st.hk : st.che)));
    root.querySelectorAll('#khoi button').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === st.khoi));
  };

  async function tai() {
    danhDau();
    const kq = root.querySelector('#kq');
    if (!tt.tuan.length) { kq.innerHTML = '<div class="note">Chưa có tuần nào được công bố. Em quay lại sau khi Đoàn trường tổng kết tuần nhé!</div>'; return; }
    kq.innerHTML = '<p class="muted">Đang tải…</p>';
    let url;
    if (st.che === 'tuan') url = `/cong-khai/xep-hang-tuan?tuan_id=${st.tuan}`;
    else if (st.che === 'thang') url = `/cong-khai/xep-hang-thang?thang=${st.thang}`;
    else url = `/cong-khai/xep-hang-ky?hoc_ky=${st.hk}`;
    const d = await get(url);
    const ds = d.ds.filter((x) => x.khoi === st.khoi).sort((a, b) => (a.hang_khoi ?? 99) - (b.hang_khoi ?? 99));
    const max = Math.max(1, ...ds.map((x) => x.tong || 0));
    let ghiChu = '';
    if (st.che === 'tuan' && d.tuan) ghiChu = `<p class="small muted">Tuần ${d.tuan.so_tuan}${d.tuan.lop_truc ? ` · Lớp trực tuần: <b>${esc(d.tuan.lop_truc)}</b>` : ''}</p>`;
    else ghiChu = `<p class="small muted">Tổng điểm ${d.so_tuan} tuần đã công bố${st.che === 'hk' ? ' (chưa gồm điểm hội thi, hoạt động tập thể)' : ''}.</p>`;
    kq.innerHTML = ghiChu + `<ol class="rk">${ds.map((x) => `
      <li class="${x.lop_id === lopMinh || x.lop_id === ghimLop.lay() ? 'me' : ''}">
        ${hangHtml(x.hang_khoi)}
        <div><a class="nm" href="#/lop/${x.lop_id}">Lớp ${esc(x.ten)}${x.la_lop_truc ? ' <span class="pill warn">lớp trực tuần</span>' : ''}</a>
          <div class="sub">${x.nenep != null ? `Nề nếp ${so(x.nenep, 1)} · Học tập ${so(x.hoctap, 1)}` : 'Điểm tổng hợp'}</div>
          <div class="bar" aria-hidden="true"><i style="width:${Math.max(3, ((x.tong || 0) / max) * 100)}%"></i></div></div>
        <div class="pts">${so(x.tong, 1)}<div class="sub right">điểm</div></div>
      </li>`).join('')}</ol>`;
  }

  root.querySelector('#che').addEventListener('click', (e) => {
    const v = e.target.dataset.v; if (!v) return;
    if (v.startsWith('hk')) { st.che = 'hk'; st.hk = Number(v[2]); } else st.che = v;
    veChonKy(); tai().catch((er) => { root.querySelector('#kq').innerHTML = `<div class="note bad">${esc(er.message)}</div>`; });
  });
  root.querySelector('#khoi').addEventListener('click', (e) => { if (e.target.dataset.v) { st.khoi = Number(e.target.dataset.v); tai(); } });
  root.querySelector('#lopEm').addEventListener('change', (e) => { ghimLop.dat(e.target.value); if (e.target.value) st.khoi = Number(e.target.value.slice(0, 2)); tai(); });
  veChonKy(); await tai();
}
