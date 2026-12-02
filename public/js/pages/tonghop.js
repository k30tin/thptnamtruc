// TỔNG HỢP & XẾP HẠNG NỘI BỘ: tuần – tháng – học kỳ – năm học – lao động vệ sinh. Có xuất Excel và in bảng ký.
import { get, put, taiVe } from '../api.js';
import { S, lamMoiTuan } from '../app.js';
import { esc, so, hangHtml, ngayVN, homNay, optionsTuan, tabs, hopThoai, lam, giaTri, toast, pill, dau, bang } from '../ui.js';
import { KHOI, choDuyet, bangChung, bangTuanHtml, ganChiTiet } from './_tonghopchung.js';
export { bangChung, bangTuanHtml, ganChiTiet }; // giữ tên cũ để nơi khác import vẫn chạy

export async function render(root) {
  await lamMoiTuan();
  const tuans = S.tuans;
  const st = { tab: 'tuan', tuan: null, thang: '', hk: 1 };
  const h = homNay();
  st.tuan = (tuans.find((t) => t.tu_ngay <= h && h <= t.den_ngay) || tuans.filter((t) => t.tu_ngay <= h).at(-1) || tuans[0])?.id;
  const thangs = [...new Set(tuans.map((t) => t.tu_ngay.slice(0, 7)))].sort();
  st.thang = thangs.includes(h.slice(0, 7)) ? h.slice(0, 7) : thangs.at(-1) || '';
  st.hk = tuans.find((t) => t.id === st.tuan)?.hoc_ky || 1;

  root.innerHTML = `<h1>Tổng hợp & xếp hạng</h1><div id="tb"></div><div id="nd"></div>`;
  const nd = root.querySelector('#nd');

  const veTabs = () => {
    root.querySelector('#tb').innerHTML = tabs([['tuan', 'Tuần'], ['thang', 'Tháng'], ['ky', 'Học kỳ'], ['nam', 'Cả năm'], ['ldvs', 'Lao động – vệ sinh']], st.tab);
    root.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.tab; veTabs(); tai(); }));
  };
  const chonKy = (id, giaTri_) => `<select id="${id}">${giaTri_}</select>`;
  const congCu = (xuat) => `<div class="row noprint">${xuat ? `<button class="btn sec sm" id="xu">⬇ Xuất Excel (CSV)</button>` : ''}<button class="btn sec sm" id="in">🖨 In</button></div>`;
  const ganCongCu = (xuat) => { nd.querySelector('#in')?.addEventListener('click', () => window.print()); nd.querySelector('#xu')?.addEventListener('click', (e) => lam(e.target, () => taiVe(xuat.path, xuat.ten))); };

  async function tai() {
    nd.innerHTML = '<p class="muted">Đang tính…</p>';
    try {
      if (st.tab === 'tuan') {
        const kq = await get(`/tong-hop/tuan/${st.tuan}`);
        nd.innerHTML = `<div class="row between noprint" style="margin-bottom:10px"><select id="s1" style="max-width:340px" aria-label="Chọn tuần">${optionsTuan(tuans, st.tuan)}</select>${congCu(true)}</div>${bangTuanHtml(kq)}`;
        nd.querySelector('#s1').addEventListener('change', (e) => { st.tuan = Number(e.target.value); tai(); });
        ganChiTiet(nd, kq, tai); ganCongCu({ path: `/xuat/tuan/${st.tuan}`, ten: `thi-dua-tuan-${kq.tuan.so_tuan}.csv` });
      } else if (st.tab === 'thang') {
        const kq = await get(`/tong-hop/thang?thang=${st.thang}`);
        nd.innerHTML = `<div class="row between noprint" style="margin-bottom:10px"><select id="s1" style="max-width:240px">${thangs.map((m) => `<option value="${m}" ${m === st.thang ? 'selected' : ''}>Tháng ${m.slice(5)}/${m.slice(0, 4)}</option>`).join('')}</select>${congCu(false)}</div>
          <p class="muted small">Cộng điểm ${kq.so_tuan} tuần có ngày bắt đầu trong tháng${kq.trung_binh ? ' (có tuần học trực tuyến → lấy trung bình)' : ''}.</p><div class="bang-tuan">${bangKhoi(kq.ds, [...(kq.cac_tuan || []).map((n) => ({ t: `<span title="${ngayVN(kq.cac_tuan_ngay?.[n]?.[0] || '')} – ${ngayVN(kq.cac_tuan_ngay?.[n]?.[1] || '')}">Tuần ${n}</span>`, k: (x) => (x.tuan_diem?.[n] == null ? '<span class="muted">—</span>' : so(x.tuan_diem[n], 1)), num: true })), { t: 'Tổng điểm', k: (x) => `<b>${so(x.tong, 1)}</b>`, num: true }])}</div>${bangChung(kq.ds, 'Tổng điểm')}`;
        nd.querySelector('#s1').addEventListener('change', (e) => { st.thang = e.target.value; tai(); });
        ganCongCu();
      } else if (st.tab === 'ky') {
        const kq = await get(`/tong-hop/ky/${st.hk}`);
        nd.innerHTML = `<div class="row between noprint" style="margin-bottom:10px"><div class="seg"><button data-hk="1" class="${st.hk === 1 ? 'on' : ''}">Học kỳ I</button><button data-hk="2" class="${st.hk === 2 ? 'on' : ''}">Học kỳ II</button></div>${congCu(true)}</div>
          <p class="muted small">Điểm học kỳ = <b>tổng điểm các tuần</b> (${kq.so_tuan}/${(kq.cac_tuan || []).length} tuần đã có số liệu${kq.trung_binh ? ', trung bình theo số tuần thực học' : ''}) + điểm hội thi/hoạt động tập thể (cộng giải, xung phong; trừ khi không tham gia) − 30 điểm cho mỗi học sinh vi phạm quy chế thi / thái độ sai trong kỳ thi chung (mỗi lần, ghi ở mục Vi phạm quy chế thi).</p>
          <div class="bang-tuan">${bangKhoi(kq.ds, [...(kq.cac_tuan || []).map((n) => ({ t: `Tuần ${n}`, k: (x) => (x.tuan_diem?.[n] == null ? '<span class="muted">—</span>' : so(x.tuan_diem[n], 1)), num: true })), { t: 'Tổng điểm các tuần', k: (x) => `<b>${so(x.diem_tuan, 1)}</b>`, num: true }, { t: 'Hội thi, hoạt động', k: (x) => dau(x.diem_hoat_dong), num: true }, { t: 'Vi phạm quy chế thi', k: (x) => (x.so_vi_pham_thi ? `<span class="neg">${x.diem_vi_pham_thi}</span> <span class="small muted">(${x.so_vi_pham_thi} lượt)</span>` : '<span class="muted">—</span>'), num: true }, { t: 'Tổng học kỳ', k: (x) => `<b>${so(x.tong, 1)}</b>`, num: true }, { t: 'Xếp hạng', k: (x) => hangHtml(x.hang_khoi), num: true }])}</div>${bangChung(kq.ds, 'Tổng học kỳ')}`;
        nd.querySelectorAll('[data-hk]').forEach((b) => b.addEventListener('click', () => { st.hk = Number(b.dataset.hk); tai(); }));
        ganCongCu({ path: `/xuat/ky/${st.hk}`, ten: `thi-dua-hoc-ky-${st.hk}.csv` });
      } else if (st.tab === 'nam') {
        const kq = await get('/tong-hop/nam');
        nd.innerHTML = `<div class="row between noprint" style="margin-bottom:10px"><span class="muted small">Năm học = Học kỳ I + Học kỳ II</span>${congCu(false)}</div>${bangKhoi(kq.ds, [{ t: 'Học kỳ I', k: (x) => so(x.hk1, 1), num: true }, { t: 'Học kỳ II', k: (x) => so(x.hk2, 1), num: true }, { t: 'Cả năm', k: (x) => `<b>${so(x.tong, 1)}</b>`, num: true }])}${bangChung(kq.ds, 'Cả năm')}`;
        ganCongCu();
      } else {
        const kq = await get(`/tong-hop/ld-vs/${st.hk}`);
        nd.innerHTML = `<div class="row between noprint" style="margin-bottom:10px"><div class="seg"><button data-hk="1" class="${st.hk === 1 ? 'on' : ''}">Học kỳ I</button><button data-hk="2" class="${st.hk === 2 ? 'on' : ''}">Học kỳ II</button></div>${congCu(false)}</div>
          <p class="muted small">Xếp hạng theo số lần bị ghi trong biên bản kiểm tra vệ sinh, bảo vệ CSVC: càng nhiều lần càng xếp cuối. Xếp hạng trong khối (đồng hạng nhận cùng số).</p>
          ${bangKhoi(kq.ds, [{ t: 'Số lần bị ghi', k: 'so_lan', num: true }], 'hang')}`;
        nd.querySelectorAll('[data-hk]').forEach((b) => b.addEventListener('click', () => { st.hk = Number(b.dataset.hk); tai(); }));
        ganCongCu();
      }
    } catch (e) { nd.innerHTML = `<div class="note bad">${esc(e.message)}</div>`; }
  }
  const bangKhoi = (ds, cot, truongHang = 'hang_khoi') => KHOI.map((k) => `<h3>Khối ${k}</h3>${bang([{ t: 'Hạng', k: (x) => hangHtml(x[truongHang]), num: true }, { t: 'Lớp', k: (x) => `<b>${esc(x.ten)}</b>` }, ...cot],
    ds.filter((x) => x.khoi === k).sort((a, b) => (a[truongHang] ?? 99) - (b[truongHang] ?? 99) || a.ten.localeCompare(b.ten, 'vi', { numeric: true })))}`).join('');

  if (!tuans.length) { root.innerHTML = '<h1>Tổng hợp & xếp hạng</h1><div class="note">Chưa có tuần học nào.</div>'; return; }
  veTabs(); await tai();
}
