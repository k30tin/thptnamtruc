// NHẬP SỐ LIỆU TUẦN: nề nếp, học tập (sổ đầu bài + giờ học), biên bản vệ sinh, xem trước bảng tổng hợp.
import { get, post, put, del, maCanSuTruc } from '../api.js';
const qT = () => { const t = maCanSuTruc(); return t ? `?t=${t}` : ''; }; // ảnh cho cán sự lớp trực (không có cookie đăng nhập)
import { S, lamMoiTuan } from '../app.js';
import { esc, so, lam, toast, xacNhan, ngayVN, homNay, optionsLop, optionsTuan, giaTri, tabs, pill, bang, dau } from '../ui.js';
import { bangTuanHtml, ganChiTiet } from './_tonghopchung.js';
import { thuNhoAnh } from './_anh.js';
import { docBangNenNep, COT_NEN_NEP } from '../doc-nen-nep.js';
import { khungNhapDs } from '../nhap-ds-hs.js';

const chonTuanMacDinh = (ds) => {
  const h = homNay();
  return (ds.find((t) => t.tu_ngay <= h && h <= t.den_ngay) || ds.filter((t) => t.tu_ngay <= h).at(-1) || ds[0]).id;
};

// Gắn lỗi với học sinh bằng MÃ: gõ SỐ THỨ TỰ trong lớp (5, 9 → 10A2-05, 10A2-09). Không cần tên học sinh.
const phanTichStt = (txt) => {
  const ds = String(txt || '').split(/[\s,;.]+/).filter(Boolean); const so = ds.map(Number);
  return { rong: ds.length === 0, hopLe: ds.length > 0 && so.every((n) => Number.isInteger(n) && n >= 1 && n <= 99), ds: [...new Set(so)] };
};
const maHs = (lop, n) => `${lop}-${String(n).padStart(2, '0')}`;
const oStt = (key, gtri = '') => `<input type="text" data-stt="${esc(key)}" value="${esc(gtri)}" placeholder="STT HS" title="Số thứ tự học sinh trong lớp, cách nhau bằng dấu phẩy. VD: 5, 9 → mã ${esc(key.split('|')[0])}-05, ${esc(key.split('|')[0])}-09. Để trống nếu chỉ ghi số lượng." style="width:70px;font-size:.78rem;margin-top:3px" autocomplete="off" aria-label="Số thứ tự học sinh ${esc(key)}">`;
/** Mã học sinh có trong dòng nhập nhưng chưa có trong danh sách lớp (chỉ BCH/quản trị mới tự thêm được). */
async function hsChuaCo(dong) {
  if (!['admin', 'bch'].includes(S.user.vai_tro)) return [];
  const thieu = [];
  for (const lop of new Set(dong.filter((d) => d.stt && d.stt.length).map((d) => d.lop_id))) {
    const co = new Set((await get(`/hoc-sinh?lop_id=${lop}`)).map((h) => h.ma));
    for (const d of dong.filter((x) => x.lop_id === lop && x.stt)) for (const n of d.stt) { const m = maHs(lop, n); if (!co.has(m) && !thieu.includes(m)) thieu.push(m); }
  }
  return thieu;
}
const hoiThemHs = (thieu) => `Có ${thieu.length} mã học sinh chưa có trong danh sách lớp (${thieu.slice(0, 8).join(', ')}${thieu.length > 8 ? '…' : ''}). Hệ thống sẽ tự thêm các mã này vào danh sách lớp (không có tên, GVCN có thể bổ sung sau). Tiếp tục?`;

export async function render(root) {
  await lamMoiTuan();
  const vt = S.user.vai_tro;
  let ds = S.tuans;
  if (vt === 'gvcn') ds = ds.filter((t) => t.lop_truc === S.user.lop_id);
  if (!ds.length) {
    root.innerHTML = `<h1>Nhập số liệu tuần</h1><div class="note">${vt === 'gvcn' ? `Lớp ${esc(S.user.lop_id)} hiện chưa được phân công trực tuần nào. Khi đến lượt trực, quản trị viên sẽ chọn lớp em ở mục Quản lý tuần.` : 'Chưa có tuần học nào. Quản trị viên cần tạo lịch tuần trước.'}</div>`;
    return;
  }
  const st = { tuan: chonTuanMacDinh(ds), tab: 'nenep' };
  const laTruc = vt === 'gvcn'; // GVCN hoặc cán sự của lớp trực tuần: chỉ nhập NỀ NẾP các lớp (1.23.0)

  root.innerHTML = `<h1>${laTruc ? `Lớp trực tuần ${esc(S.user.lop_id)} — nhập nề nếp, duyệt học tập các lớp` : 'Nhập số liệu tuần'}</h1><div id="dau"></div><div id="than"></div>`;
  const dau_ = root.querySelector('#dau'); const than = root.querySelector('#than');
  const tuan = () => S.tuans.find((t) => t.id === st.tuan);

  function veDau() {
    const t = tuan();
    dau_.innerHTML = `<div class="card"><div class="fgrid">
      <div><label for="selT">Tuần</label><select id="selT">${optionsTuan(ds, st.tuan)}</select></div>
      <div><span class="muted small">Lớp trực tuần</span><div><b>${esc(t.lop_truc || 'chưa chọn')}</b> ${t.cong_bo ? pill('Đã công bố', 'ok') : pill('Chưa công bố', 'gray')} ${t.khoa ? pill('Đã khoá', 'bad') : ''} ${t.tinh_diem ? '' : pill('Không tính điểm', 'warn')}</div></div>
      ${['admin', 'bch'].includes(vt) ? `<div class="row"><button class="btn sec sm" id="cb">${t.cong_bo ? 'Gỡ công bố' : 'Công bố cho học sinh'}</button><button class="btn sec sm" id="kh">${t.khoa ? 'Mở khoá' : 'Khoá số liệu'}</button></div>` : ''}</div>
      ${t.khoa ? '<div class="note warn small">Tuần này đã khoá, chỉ quản trị viên được sửa.</div>' : ''}
      ${!t.lop_truc ? '<div class="note warn small">Tuần này chưa chọn lớp trực — GVCN lớp trực chưa nhập được. Quản trị viên chọn ở mục Quản lý tuần.</div>' : ''}
      ${t.han_nhap ? `<div class="note ${t.qua_han_nhap ? 'bad' : 'warn'} small" style="margin-top:8px">⏰ Hạn nhập học tập, nề nếp: <b>${esc(t.gio_nhap)} ngày ${ngayVN(t.han_nhap.slice(0, 10))}</b>${t.qua_han_nhap ? ' — <b>đã hết hạn</b>' + (laTruc ? ', lớp trực không sửa được nữa; cần sửa thì báo BCH Đoàn trường.' : ' (BCH Đoàn vẫn sửa được).') : ''} · Hạn duyệt thi đua: <b>${esc(t.gio_duyet)} ngày ${ngayVN(t.han_duyet.slice(0, 10))}</b>.</div>` : ''}
      ${laTruc ? `<div class="note small" style="margin-top:8px"><b>Việc của lớp trực tuần:</b> (1) nhập nề nếp của các lớp và <b>tải ảnh bảng tổng hợp nề nếp</b> của tuần ở khung dưới; (2) <b>duyệt số liệu học tập các lớp</b> ở tab <b>Học tập &amp; giờ học</b> (so với ảnh sổ đầu bài rồi bấm Duyệt hoặc Trả lại). Học tập do cán sự từng lớp tự nhập. <b>Nề nếp do lớp trực nhập là số liệu chính thức, không cần ai duyệt lại.</b></div><div id="ttAnhNn" class="small" style="margin-top:6px"></div>` : ''}</div>`;
    if (laTruc) get(`/nen-nep/anh?tuan_id=${t.id}`).then((a) => { const el = dau_.querySelector('#ttAnhNn'); if (el) el.innerHTML = a.length ? `✓ Đã gửi <b>${a.length}</b> ảnh bảng tổng hợp nề nếp tuần ${t.so_tuan}.` : `<span class="pill bad">Chưa gửi ảnh bảng tổng hợp nề nếp tuần ${t.so_tuan}</span> — bắt buộc, để BCH Đoàn đối chiếu.`; }).catch(() => {});
    dau_.querySelector('#selT').addEventListener('change', (e) => { st.tuan = Number(e.target.value); veDau(); veTab(); });
    dau_.querySelector('#cb')?.addEventListener('click', async (e) => { if (await lam(e.target, () => post(`/tuan/${t.id}/cong-bo`, { cong_bo: !t.cong_bo }), t.cong_bo ? 'Đã gỡ công bố' : 'Đã công bố cho học sinh') !== undefined) { await lamMoiTuan(); veDau(); } });
    dau_.querySelector('#kh')?.addEventListener('click', async (e) => { if (await lam(e.target, () => post(`/tuan/${t.id}/khoa`, { khoa: !t.khoa }), t.khoa ? 'Đã mở khoá' : 'Đã khoá số liệu tuần') !== undefined) { await lamMoiTuan(); veDau(); } });
  }

  function veTab() {
    // Lớp trực (1.23.0): chỉ tab Nề nếp; học tập do các lớp tự nhập. Vệ sinh – CSVC: đồng chí được giao nhập lao động – vệ sinh.
    // Từ 1.47.1 (sếp chốt 14/11/2026): bỏ tab con; học tập & giờ học = dữ liệu cán sự các lớp nhập; duyệt, vệ sinh, ghi trực tiếp là tab riêng
    const dsTab = laTruc ? [['nenep', 'Nề nếp các lớp'], ['hoctap', 'Học tập & giờ học (cán sự lớp nhập)'], ...(S.user.can_su ? [] : [['xem', 'Xem điểm tạm tính']])]
      : [['nenep', 'Nề nếp'], ['hoctap', 'Học tập & giờ học (cán sự lớp nhập)'], ...(S.user.quyen?.ldvs_cl ? [['vesinh', 'Vệ sinh – CSVC']] : []), ['truc', 'Ghi trực tiếp (BCH)'], ['xem', 'Xem điểm tạm tính']];
    try { const mo = sessionStorage.getItem('nhapTuanMo'); if (mo) { sessionStorage.removeItem('nhapTuanMo'); st.tab = 'hoctap'; } } catch { /* bỏ qua */ }
    if (!dsTab.some(([k]) => k === st.tab)) st.tab = 'nenep';
    than.innerHTML = tabs(dsTab, st.tab) + '<div id="nd"></div>';
    than.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.tab; veTab(); }));
    const nd = than.querySelector('#nd');
    ({ nenep: () => { const kA = nd.appendChild(document.createElement('div')); kA.innerHTML = '<div class="card"><div class="muted small">Đang mở khung tải ảnh nề nếp (bản 1.6.0)…</div></div>'; nhapTuAnh(kA).catch((e) => { kA.innerHTML = `<div class="card"><div class="note bad small">Khung tải ảnh bị lỗi: ${esc(e.message || e)}. Sếp bấm Ctrl+F5 rồi thử lại; nếu vẫn lỗi, chụp màn hình báo em.</div></div>`; }); formGhiNhan(nd.appendChild(document.createElement('div')), 'nenep'); }, hoctap: () => hocTap(nd), truc: () => ghiTruc(nd), vesinh: () => veSinh(nd), xem: () => xem(nd) })[st.tab]();
  }

  // ------- HỌC TẬP & GIỜ HỌC = dữ liệu do CÁN SỰ CÁC LỚP nhập (sếp chốt 14/11/2026). Bảng tất cả lớp trong tuần (đúng theo từng lớp) + trang nhập của cán sự.
  // Lớp trực tuần duyệt ở mục Duyệt số liệu các lớp (menu Nhập liệu); nề nếp lớp trực nhập là chính thức, không cần duyệt lại.
  const banDung = () => document.querySelector('meta[name="ban-dung"]')?.content || '';
  async function hocTap(nd) {
    const TT = { nhap: ['Đang soạn', 'gray'], cho_duyet: ['Đã gửi, chờ duyệt', 'warn'], tra_lai: ['Bị trả lại', 'bad'], da_duyet: ['Đã duyệt', 'ok'] };
    nd.innerHTML = '<div class="card"><div class="row between"><h2 style="margin:0">Học tập &amp; giờ học các lớp đã nhập</h2></div><p class="small muted">Dữ liệu do cán sự từng lớp nhập từ sổ đầu bài (tuần đang chọn ở trên). Bấm <b>Xem</b> để mở chi tiết lớp đó ở tab Duyệt số liệu các lớp.</p><div id="dsLop" class="muted small">Đang tải…</div></div><div id="trangCs"></div>';
    const t = tuan();
    try {
      const ds = await get(`/bao-cao-lop?tuan_id=${t.id}`);
      const theo = new Map(ds.map((b) => [b.lop_id, b]));
      const dsLop = vt === 'gvcn' && !laTruc ? S.lops.filter((l) => l.id === S.user.lop_id) : S.lops;
      nd.querySelector('#dsLop').innerHTML = bang([{ t: 'Lớp', k: (l) => `<b>${esc(l.ten)}</b>` },
        { t: 'Trạng thái', k: (l) => { const b = theo.get(l.id); return b ? pill(TT[b.trang_thai][0], TT[b.trang_thai][1]) : '<span class="muted small">Chưa nhập</span>'; } },
        { t: 'Cán sự', k: (l) => esc(theo.get(l.id)?.hs_ma || '') }, { t: 'Số dòng', k: (l) => theo.get(l.id)?.so_dong ?? '', num: true },
        { t: 'Giờ học', k: (l) => (theo.get(l.id) ? (theo.get(l.id).co_gio ? '✓' : '—') : '') }, { t: 'Ảnh sổ', k: (l) => theo.get(l.id)?.so_anh ?? '', num: true },
        { t: 'Gửi lúc', k: (l) => esc(theo.get(l.id)?.gui_luc || '') },
        { t: '', k: (l) => (theo.get(l.id) ? `<button class="btn sm sec" data-xem="${theo.get(l.id).id}">Xem</button>` : '') }], dsLop, { trong: 'Chưa có lớp nào.' });
      nd.querySelectorAll('[data-xem]').forEach((b) => b.addEventListener('click', () => { try { sessionStorage.setItem('moBaoCao', JSON.stringify({ id: Number(b.dataset.xem), tuan: t.id })); } catch { /* bỏ qua */ } location.hash = '#/lop-tu-nhap'; }));
    } catch (e) { nd.querySelector('#dsLop').innerHTML = `<div class="note bad small">Không tải được danh sách: ${esc(e.message || e)}</div>`; }
    try {
      const box = nd.querySelector('#trangCs');
      if (!S.user.can_su) box.innerHTML = `<div class="note small" style="margin-top:10px">Trang nhập của cán sự: đăng nhập bằng <b>Mã học sinh</b> + <b>mã nhập liệu</b> do GVCN cấp.${vt === 'admin' ? ' Quản trị viên muốn nhập thử thay một lớp: tab <b>Duyệt số liệu các lớp</b> → khung <i>Nhập thử thay lớp</i>.' : ''}</div><div id="csBox"></div>`;
      await (await import(`./cansu.js?v=${banDung()}`)).render(S.user.can_su ? box : box.querySelector('#csBox'));
    } catch (e) { nd.querySelector('#trangCs').innerHTML = `<div class="card"><div class="note bad small">Không mở được trang nhập của cán sự: ${esc(e.message || e)}. Sếp bấm Ctrl+F5 rồi thử lại.</div></div>`; }
  }
  function ghiTruc(nd) {
    const gh = nd.appendChild(document.createElement('div')); const bt = nd.appendChild(document.createElement('div')); const det = nd.appendChild(document.createElement('details')); det.className = 'card';
    det.innerHTML = '<summary><b>Ghi riêng từng học sinh (theo mã HS) · xem và xoá các dòng đã ghi</b></summary>'; const lo = det.appendChild(document.createElement('div'));
    gioHoc(gh); bangHocTap(bt).catch((e) => { bt.innerHTML = `<div class="card"><div class="note bad small">Bảng học tập bị lỗi: ${esc(e.message || e)}. Sếp bấm Ctrl+F5 rồi thử lại.</div></div>`; }); formGhiNhan(lo, 'hoctap');
  }

  // ------- Biểu mẫu ghi lỗi dùng cho cả nề nếp và học tập
  async function formGhiNhan(nd, nhom) {
    const t = tuan();
    const quy = S.loi.filter((l) => l.hoat_dong && l.kieu !== 'tu_dong' && l.kieu !== 'gio' && l.nhom.startsWith(nhom));
    const goc = (n) => quy.filter((l) => l.nhom === n).map((l) => `<option value="${l.ma}">${esc(l.ten)}</option>`).join('');
    nd.insertAdjacentHTML('beforeend', `
      <div class="card"><h2>${nhom === 'nenep' ? 'Ghi lỗi nề nếp / việc làm tốt' : 'Ghi lỗi & điểm tốt về học tập (từ Sổ đầu bài)'}</h2>
      <form class="fn"><div class="fgrid">
        <div><label>Lớp</label><select name="lop_id" required>${optionsLop(S.lops)}</select></div>
        <div class="full" style="grid-column:span 2"><label>Nội dung</label><select name="ma_loi" required><option value="">— Chọn nội dung —</option>
          <optgroup label="Điểm trừ">${goc(nhom + '_tru')}</optgroup><optgroup label="Điểm cộng">${goc(nhom + '_cong')}</optgroup></select></div>
        <div><label>Số lượng</label><input name="so_luong" type="number" min="1" max="500" step="1" value="1"><div class="hint un"></div></div>
        <div><label>Mã học sinh (nếu có)</label><input name="hs_ma" list="dlhs${nhom}" autocapitalize="characters" placeholder="VD: 10A1-05"><datalist id="dlhs${nhom}"></datalist></div>
        <div><label>Ngày (nếu có)</label><input name="ngay" type="date" min="${t.tu_ngay}" max="${t.den_ngay}" value=""><div class="hint">Lớp trực ghi rõ ngày thì chọn; không ghi thì để trống.</div></div>
        <div class="full"><label>Ghi chú</label><input name="ghi_chu" maxlength="300"></div>
        <div><label class="chk"><input type="checkbox" name="cho_phep_trung"> Cho phép ghi trùng trong ngày</label></div>
        <div><button class="btn">💾 Lưu</button><div class="hint">Bấm Lưu để ghi vào tuần; điểm được trừ/cộng ngay vào điểm tuần của lớp.</div></div></div></form></div>
      <div class="card"><div class="row between"><h2 style="margin:0">Các dòng đã ghi trong tuần</h2><div style="min-width:170px"><select class="loc">${optionsLop(S.lops, '', { })}</select></div></div><div class="ds"></div></div>`);
    const f = nd.querySelector('form.fn');
    const card = f.closest('.card').nextElementSibling; const dsEl = card.querySelector('.ds'); const loc = card.querySelector('.loc');
    const hint = f.querySelector('.un');
    f.ma_loi.addEventListener('change', () => {
      const l = quy.find((x) => x.ma === f.ma_loi.value);
      hint.textContent = l ? `${l.ghi_chu || ''}${l.kieu === 'bac' ? '' : ` · ${l.nhom.endsWith('_tru') ? 'trừ' : 'cộng'} ${l.diem} điểm mỗi lần`} · ${l.don_vi === 'lop' ? 'tính cho cả lớp' : l.don_vi === 'nv' ? 'tính theo nhiệm vụ' : 'tính theo học sinh'}${l.kieu === 'bac' ? ' (mức tính theo tổng số HS trong tuần)' : ''}` : '';
      const choLop = !!l && (l.don_vi === 'lop' || l.don_vi === 'nv'); // lỗi tính cho cả lớp: không cần mã học sinh nên ẩn ô
      if (choLop) f.hs_ma.value = '';
      f.hs_ma.parentElement.style.display = choLop ? 'none' : '';
    });
    f.lop_id.addEventListener('change', async () => {
      const dl = f.querySelector('datalist'); dl.innerHTML = '';
      if (!f.lop_id.value || (vt === 'gvcn' && f.lop_id.value !== S.user.lop_id)) return;
      try { const hs = await get(`/hoc-sinh?lop_id=${f.lop_id.value}`); dl.innerHTML = hs.filter((h) => h.hoat_dong).map((h) => `<option value="${esc(h.ma)}"></option>`).join(''); } catch { /* bỏ qua */ }
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = giaTri(f);
      const r = await lam(e.submitter, () => post('/ghi-nhan', { ...v, tuan_id: st.tuan, so_luong: Number(v.so_luong) }), (() => { const l = quy.find((x) => x.ma === v.ma_loi); return l && l.kieu !== 'bac' ? `Đã lưu: lớp ${v.lop_id} ${l.nhom.endsWith('_tru') ? 'bị trừ' : 'được cộng'} ${l.diem * Number(v.so_luong)} điểm` : 'Đã lưu'; })());
      if (r) { f.ma_loi.value = ''; f.hs_ma.value = ''; f.so_luong.value = 1; f.ghi_chu.value = ''; f.cho_phep_trung.checked = false; hint.textContent = ''; tai(); }
    });
    loc.addEventListener('change', tai);
    async function tai() {
      const dsGn = await get(`/ghi-nhan?tuan_id=${st.tuan}&nhom=${nhom}${loc.value ? '&lop_id=' + loc.value : ''}`);
      dsEl.innerHTML = bang([
        { t: 'Ngày', k: (g) => (g.ngay_chua_ro ? '<span class="muted small">chưa ghi ngày</span>' : ngayVN(g.ngay)) }, { t: 'Lớp', k: 'lop_id' },
        { t: 'Nội dung', k: (g) => esc(g.ten) + (g.ghi_chu ? `<div class="small muted">${esc(g.ghi_chu)}</div>` : '') },
        { t: 'SL', k: 'so_luong', num: true },
        { t: 'Học sinh', k: (g) => (g.hs_ma ? `<span class="code">${esc(g.hs_ma)}</span>${g.hs_ten ? ' ' + esc(g.hs_ten) : ''}` : '—') },
        { t: 'Điểm', k: (g) => (g.kieu === 'bac' ? '<span class="muted small">theo bậc</span>' : dau((g.nhom.endsWith('_tru') ? -1 : 1) * g.diem_don * g.so_luong)), num: true },
        { t: 'Người ghi', k: (g) => esc(g.nguoi_ghi_ten || '') },
        { t: '', k: (g) => (vt !== 'gvcn' || g.nguoi_ghi === (S.user.id ?? null) ? `<button class="btn sm ghost" data-xoa="${g.id}">Xoá</button>` : '') }, // lớp trực chỉ xoá dòng mình nhập
      ], dsGn, { trong: 'Chưa có dòng nào trong tuần này.' });
      dsEl.querySelectorAll('[data-xoa]').forEach((b) => b.addEventListener('click', async () => {
        if (await xacNhan('Xoá dòng ghi nhận này?', 'Xoá')) { await lam(b, () => del(`/ghi-nhan/${b.dataset.xoa}`), 'Đã xoá'); tai(); }
      }));
    }
    tai();
  }

  // ------- Nhập từ ảnh bảng tổng hợp nề nếp của tuần: tải ảnh (lưu theo tuần) → máy tự tìm các ô có chữ viết và điền vào lớp tương ứng
  // → sếp xem hình từng ô, đếm và sửa số học sinh → Lưu. Chạy trên trình duyệt, không cần AI hay mã khoá.
  async function nhapTuAnh(el) {
    const t = tuan();
    const moi = ['admin', 'bch'].includes(vt);
    const COT = COT_NEN_NEP.map((c) => ({ ...c, loi: S.loi.find((l) => l.ma === c.ma && l.hoat_dong) })).filter((c) => c.loi);
    const ngayMd = (() => { const d = new Date(`${t.tu_ngay}T00:00:00`); d.setDate(d.getDate() + 4); const x = d.toISOString().slice(0, 10); return x > t.den_ngay ? t.den_ngay : x; })();
    const gt = new Map(); const nghi = new Set(); const hinh = new Map(); const stt = new Map(); const vs = new Map();
    let khoi = 10; let anhId = null; let urlAnh = null; let docKq = null;
    const docKhoi = new Map(); const anhKhoi = new Map(); let urlAnhs = []; // nhiều tờ: kết quả đọc và ảnh theo từng khối
    const xem = ['admin', 'bch', 'bgh'].includes(vt);
    let ai = { bat: false };
    try { ai = await Promise.race([get('/trich-xuat/trang-thai'), new Promise((_, no) => setTimeout(() => no(new Error('hết giờ')), 4000))]); } catch { /* không bắt buộc */ }
    // Cột "Khác": mọi lỗi nề nếp (điểm trừ) còn lại trong danh mục, VD đi xe trong sân trường, đánh nhau, hút thuốc…
    const LOI_KHAC = S.loi.filter((l) => l.hoat_dong && l.nhom === 'nenep_tru' && l.kieu !== 'tu_dong' && l.kieu !== 'gio' && !COT.some((c) => c.ma === l.ma));
    const khacSel = new Map();
    const diemKhac = (l) => (Number(gt.get(`${l}|KHAC`)) || 0) * (LOI_KHAC.find((x) => x.ma === khacSel.get(l))?.diem || 0);
    const chonKhac = (l, rieng = '') => `<select data-ksel="${l}" aria-label="Lỗi ở cột Khác của ${l}" style="max-width:190px"><option value="">— chọn lỗi —</option>${LOI_KHAC.map((x) => `<option value="${x.ma}"${khacSel.get(l) === x.ma ? ' selected' : ''}>${esc(x.ten.length > 48 ? x.ten.slice(0, 46) + '…' : x.ten)} (−${x.diem}${x.don_vi === 'lop' ? '/lớp' : x.don_vi === 'nv' ? '/nv' : ''})</option>`).join('')}</select>${rieng}`;
    const soLanVs = (l) => vs.get(l) || 0;
    const diemLop = (l) => COT.reduce((a, c) => a + (c.ma === 'TRUC_NHAT' ? soLanVs(l) : Number(gt.get(`${l}|${c.ma}`)) || 0) * c.loi.diem, 0) + diemKhac(l);
    const cotVs = (l) => `<td class="num" title="Tự động từ biên bản kiểm tra vệ sinh của tuần này (mục Lao động – vệ sinh). Mỗi lần bị ghi trừ ${COT.find((c) => c.ma === 'TRUC_NHAT')?.loi.diem ?? 5} điểm.">${soLanVs(l) ? `<b>${soLanVs(l)}</b> lần<div class="small neg">−${soLanVs(l) * (COT.find((c) => c.ma === 'TRUC_NHAT')?.loi.diem ?? 5)} đ</div>` : '<span class="muted">—</span>'}</td>`;
    const tongDiem = () => S.lops.reduce((a, l) => a + diemLop(l.id), 0);
    const tenCot = (ma) => COT.find((c) => c.ma === ma)?.ten || ma;
    el.innerHTML = `<div class="card"><h2>Tải ảnh bảng tổng hợp nề nếp của tuần ${t.so_tuan}</h2>
      <p class="small muted">Chụp bảng "Tổng hợp học sinh vi phạm nề nếp" của lớp trực tuần (mỗi tờ một khối) rồi tải lên. Máy tự tìm <b>lớp nào, cột nào có chữ viết</b> và điền vào bảng; chữ viết tay máy không đọc chính xác nên số học sinh máy tạm điền 1 (nền vàng), sếp xem hình ô rồi gõ số đúng. Ảnh được lưu vào tuần để đối chiếu. Hệ thống không lưu tên học sinh: muốn ghi lỗi cho từng em, gõ <b>STT học sinh trong lớp</b> vào ô nhỏ dưới số (VD <code>5, 9</code> → mã lớp-05, lớp-09), số lượng tự đếm theo STT; lỗi sẽ hiện ở mục <b>Học sinh → Vi phạm theo tuần</b>.</p>
      <div class="fgrid"><div><label for="anhNn">Ảnh bảng tổng hợp (chọn được nhiều tờ: mỗi khối một tờ)</label><input id="anhNn" type="file" accept="image/*" multiple><div class="hint">Giữ Ctrl để chọn cùng lúc tờ khối 10, 11, 12. Máy đọc lần lượt, tự nhận tờ của khối nào. Tải lên xong thì <b>có thể xoá ảnh gốc trên điện thoại / máy tính</b>: web đã lưu bản ảnh để chấm, không cần giữ lại nguồn.</div></div>
        <div><label for="ngayNn">Ngày ghi nhận (để trống nếu bảng không ghi ngày)</label><input id="ngayNn" type="date" min="${t.tu_ngay}" max="${t.den_ngay}" value=""></div>
        ${ai.bat ? `<div class="full" style="grid-column:span 2"><label class="chk"><input type="checkbox" id="aiNn"> Nhờ thêm AI đếm số học sinh (ảnh gửi qua Internet, có tên học sinh viết tay)</label></div>` : ''}</div>
      <div id="canhBaoNn"></div>
      <div class="row" style="align-items:flex-start;gap:14px;flex-wrap:wrap"><div id="khuAnh" style="flex:1 1 340px;min-width:280px"></div>${moi ? '<div id="khuDs" style="flex:3 1 600px;min-width:300px"></div>' : ''}<div id="khuBang" style="${moi ? 'display:none' : 'flex:1 1 420px;min-width:300px'}"></div></div>
      <div id="khuKt"></div></div>
      <div class="card"><h2>Ảnh đã tải của tuần ${t.so_tuan}</h2><div id="dsAnh"></div></div>`;
    if (moi) { // admin/BCH: nhập theo danh sách học sinh (1.48.x); ẩn khung ảnh + bảng số lượng cũ. Lớp trực tuần (GVCN) vẫn dùng bảng cũ.
      for (const x of ['.fgrid', 'p.small.muted']) { const n = el.querySelector(x); if (n) n.style.display = 'none'; }
      const dsA = el.querySelector('#dsAnh')?.closest('.card'); if (dsA) dsA.style.display = 'none';
      el.querySelector('#khuAnh').style.display = 'none'; el.querySelector('#khuKt').style.display = 'none';
      khungNhapDs(el.querySelector('#khuDs'), t);
    }
    const khuAnh = el.querySelector('#khuAnh'); const khuBang = el.querySelector('#khuBang'); const khuKt = el.querySelector('#khuKt'); const cb = el.querySelector('#canhBaoNn');
    const hienCb = (txt, loai = 'warn') => { cb.innerHTML = txt ? `<div class="note ${loai} small">${esc(txt)}</div>` : ''; };
    const lopId = (idx) => `${khoi}A${idx}`;

    async function taiDsAnh() {
      const ds = el.querySelector('#dsAnh');
      if (!xem) { ds.innerHTML = '<div class="muted small">Chỉ BCH Đoàn, BGH và quản trị viên xem được danh sách ảnh.</div>'; return; }
      const d = await get(`/nen-nep/anh?tuan_id=${st.tuan}`);
      ds.innerHTML = bang([
        { t: 'Ảnh', k: (a) => `<a href="/api/nen-nep/anh/${a.id}/tep${qT()}" target="_blank" rel="noopener">Xem ảnh #${a.id}</a>` },
        { t: 'Tải lúc', k: 'tao_luc' }, { t: 'Người tải', k: (a) => esc(a.nguoi_tai || '') },
        { t: 'Đã ghi', k: (a) => (a.so_dong ? `${a.so_dong} dòng · ${a.so_hs} lượt HS` : '<span class="muted">chưa ghi số liệu</span>') },
        { t: '', k: (a) => (['admin', 'bch'].includes(vt) ? `<button class="btn sm ghost" data-hoan="${a.id}">Hoàn tác</button>` : '') },
      ], d, { trong: 'Chưa có ảnh nào cho tuần này.' });
      ds.querySelectorAll('[data-hoan]').forEach((b) => b.addEventListener('click', async () => {
        if (!(await xacNhan('Hoàn tác ảnh này? Mọi dòng số liệu đã ghi từ ảnh này sẽ bị xoá khỏi tuần (ảnh cũng bị huỷ).', 'Hoàn tác'))) return;
        if (await lam(b, () => post(`/nen-nep/anh/${b.dataset.hoan}/hoan-tac`, {}), 'Đã hoàn tác') !== undefined) { if (Number(b.dataset.hoan) === anhId) anhId = null; veTab(); }
      }));
    }

    // Điền kết quả máy đọc vào bảng theo khối đang chọn: ô có chữ → 1 học sinh (nền vàng = chưa xác nhận)
    const apDung = () => {
      for (const d of docKq?.dong || []) {
        if (d.ma === 'TRUC_NHAT') continue;
        const key = `${lopId(d.idx)}|${d.ma}`;
        // ô máy CHƯA CHẮC có chữ (⚠): không tự điền số, chỉ hiện hình để sếp quyết định
        if (!gt.has(key) && !d.nghiNgo) { gt.set(key, 1); nghi.add(key); }
        hinh.set(key, d.anhO);
      }
      for (const k of docKq?.khac || []) {
        const key = `${lopId(k.idx)}|KHAC`;
        if (!gt.has(key)) { gt.set(key, 1); nghi.add(key); }
        hinh.set(key, k.anhO);
      }
    };
    const veKt = () => {
      if (!docKq) { khuKt.innerHTML = ''; return; }
      const ds = (docKq.dong || []).filter((d) => d.ma !== 'TRUC_NHAT').filter((d) => gt.has(`${lopId(d.idx)}|${d.ma}`) || hinh.has(`${lopId(d.idx)}|${d.ma}`));
      khuKt.innerHTML = `<h3 style="margin:14px 0 6px">Các ô máy thấy có chữ viết — sếp đếm số học sinh và sửa số (${ds.length} ô)</h3>
        ${ds.length ? `<div class="tw"><table class="table-in"><thead><tr><th>Lớp</th><th>Cột</th><th>Hình ô trên ảnh</th><th>Số học sinh</th><th></th></tr></thead><tbody>
        ${ds.map((d) => { const key = `${lopId(d.idx)}|${d.ma}`; return `<tr><td><b>${lopId(d.idx)}</b></td><td>${esc(tenCot(d.ma))}${d.nghiNgo ? ' <span class="pill warn">⚠ chưa chắc</span>' : ''}</td>
          <td><img src="${d.anhO}" alt="Ô ${esc(lopId(d.idx))} ${esc(tenCot(d.ma))}" style="max-width:300px;width:100%;border:1px solid #ccc"></td>
          <td><input type="number" min="0" max="500" step="1" data-kt="${key}" value="${gt.get(key) ?? 0}" style="width:70px">${d.nghiNgo && !gt.get(key) ? '<div class="hint">máy chưa chắc — có chữ thì gõ số</div>' : ''}</td>
          <td><button class="btn sm ghost" data-bo="${key}">Không phải lỗi</button></td></tr>`; }).join('')}</tbody></table></div>` : '<div class="muted small">Máy không thấy ô nào có chữ viết ở khối này.</div>'}
        ${(docKq.khac || []).length ? `<h3 style="margin:14px 0 6px">Cột "Khác" có chữ viết — sếp chọn lỗi, đếm số học sinh (hoặc số lần/lớp)</h3><div class="tw"><table class="table-in"><thead><tr><th>Lớp</th><th>Hình ô trên ảnh</th><th>Lỗi vi phạm</th><th>Số lượng</th><th></th></tr></thead><tbody>
        ${docKq.khac.map((k) => { const l = lopId(k.idx); const key = `${l}|KHAC`; return `<tr><td><b>${l}</b></td><td><img src="${k.anhO}" alt="Ô Khác của ${esc(l)}" style="max-width:300px;width:100%;border:1px solid #ccc"></td>
          <td>${chonKhac(l)}</td><td><input type="number" min="0" max="500" step="1" data-kt="${key}" value="${gt.get(key) ?? 0}" style="width:70px"></td>
          <td><button class="btn sm ghost" data-bo="${key}">Không phải lỗi</button></td></tr>`; }).join('')}</tbody></table></div>` : ''}`;
      khuKt.querySelectorAll('select[data-ksel]').forEach((x) => x.addEventListener('change', () => { khacSel.set(x.dataset.ksel, x.value); ve(); }));
      khuKt.querySelectorAll('input[data-kt]').forEach((i) => i.addEventListener('input', () => { gt.set(i.dataset.kt, i.value); nghi.delete(i.dataset.kt); ve(); }));
      khuKt.querySelectorAll('[data-bo]').forEach((b) => b.addEventListener('click', () => { gt.set(b.dataset.bo, 0); nghi.delete(b.dataset.bo); hinh.delete(b.dataset.bo); ve(); veKt(); }));
    };

    el.querySelector('#anhNn').addEventListener('change', async (e) => {
      const tep = [...e.target.files]; urlAnhs.forEach((u) => URL.revokeObjectURL(u));
      urlAnhs = tep.map((f) => URL.createObjectURL(f)); urlAnh = urlAnhs[0] || null; anhId = null; docKq = null; docKhoi.clear(); anhKhoi.clear(); hienCb('');
      khuAnh.innerHTML = urlAnhs.map((u, i) => `<div style="margin-bottom:10px"><a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="Ảnh bảng tổng hợp nề nếp ${i + 1}" style="max-width:100%;border:1px solid #ccc;border-radius:6px"></a><div class="hint" data-tt="${i}">${tep.length > 1 ? `Tờ ${i + 1}/${tep.length}: ` : ''}chờ đọc…</div></div>`).join('');
      if (!tep.length) return;
      const dungAi = !!el.querySelector('#aiNn')?.checked; const tomTat = []; const canhBao = [];
      for (const [i, f] of tep.entries()) {
        const tt = khuAnh.querySelector(`[data-tt="${i}"]`); const dau = tep.length > 1 ? `Tờ ${i + 1}/${tep.length}: ` : '';
        try {
          tt.textContent = `${dau}đang lưu ảnh…`;
          const { b64 } = await thuNhoAnh(f);
          const r = await post('/nen-nep/anh', { tuan_id: st.tuan, anh: b64, dung_ai: dungAi });
          anhId = r.anh_id; tt.textContent = `${dau}đã lưu ảnh #${r.anh_id}. Đang tìm các ô có chữ viết… (khoảng 10–20 giây)`;
          // 1) máy tìm ô có chữ (luôn chạy, không cần mạng)
          let kq = null;
          try { kq = await docBangNenNep(f, (p) => { tt.textContent = `${dau}đã lưu ảnh #${r.anh_id}. Đang đọc bảng… ${p}%`; }); } catch (err) { kq = { ok: false, loi: err.message || 'Lỗi khi đọc ảnh' }; }
          const k = (kq.ok && kq.khoi) || khoi;
          if (!anhKhoi.has(k)) anhKhoi.set(k, r.anh_id);
          if (kq.ok) {
            const cu = docKhoi.get(k); // hai tờ cùng một khối (bảng dài chụp hai lần): gộp
            docKq = cu ? { ...kq, dong: [...cu.dong, ...kq.dong], khac: [...(cu.khac || []), ...(kq.khac || [])], canhBao: [...cu.canhBao, ...kq.canhBao] } : kq;
            docKhoi.set(k, docKq); khoi = k;
            apDung();
            // 2) nếu bật AI và đọc được thì dùng số AI đếm thay cho số tạm 1
            for (const d of (r.ban_nhap?.dong || []).filter((x) => x.lop_id.startsWith(`${k}A`))) { const key = `${d.lop_id}|${d.ma_loi}`; if (gt.has(key)) gt.set(key, d.so_luong); }
            tt.textContent = `${dau}đã lưu ảnh #${r.anh_id} · khối ${k} · ${kq.dong.length} ô có chữ. Bấm vào ảnh để xem to.`;
            tomTat.push(`khối ${k}: ${kq.dong.length} ô`); canhBao.push(...kq.canhBao); if (r.canh_bao) canhBao.push(r.canh_bao);
          } else { tt.textContent = `${dau}đã lưu ảnh #${r.anh_id}, nhưng ${kq.loi}`; canhBao.push(`${dau}${kq.loi}`); }
        } catch (err) { tt.textContent = `${dau}${err.message || 'Không lưu được ảnh'}`; canhBao.push(`${dau}${err.message || 'không lưu được ảnh'}`); }
      }
      hienCb(`Đã lưu ${tep.length - canhBao.filter((x) => /lưu/i.test(x)).length}/${tep.length} ảnh. Sếp xem ảnh bên cạnh, chọn khối → chọn lớp rồi tick từng học sinh và bấm Lưu.`, 'ok');

      ve(); veKt(); taiDsAnh();
    });

    const ve = () => {
      const ds = S.lops.filter((l) => l.khoi === khoi);
      khuBang.innerHTML = `<div class="seg" role="group">${[10, 11, 12].map((k) => `<button data-k="${k}" class="${k === khoi ? 'on' : ''}">Khối ${k}</button>`).join('')}</div>
        <div class="tw"><table class="table-in"><thead><tr><th>Lớp</th>${COT.map((c) => `<th title="${esc(c.loi.ten)}">${esc(c.ten)}<div class="small muted">−${c.loi.diem} đ</div></th>`).join('')}<th title="Lỗi nề nếp khác, VD đi xe trong sân trường">Khác<div class="small muted">chọn lỗi</div></th><th>Trừ</th></tr></thead><tbody>
        ${ds.map((l) => `<tr data-lop="${l.id}"><td><b>${l.ten}</b></td>${COT.map((c) => c.ma === 'TRUC_NHAT' ? cotVs(l.id) : `<td><input type="number" min="0" max="500" step="1" data-ma="${c.ma}" value="${gt.get(`${l.id}|${c.ma}`) ?? ''}" style="width:64px${nghi.has(`${l.id}|${c.ma}`) ? ';background:#fff3bf' : ''}" aria-label="${esc(l.ten + ' ' + c.ten)}">${c.loi.don_vi === 'hs' ? '<br>' + oStt(`${l.id}|${c.ma}`, stt.get(`${l.id}|${c.ma}`)) : ''}</td>`).join('')}<td style="white-space:nowrap"><input type="number" min="0" max="500" step="1" data-ma="KHAC" value="${gt.get(`${l.id}|KHAC`) ?? ''}" style="width:56px${nghi.has(`${l.id}|KHAC`) ? ';background:#fff3bf' : ''}" aria-label="${esc(l.ten + ' Khác')}"> ${chonKhac(l.id)}<br>${oStt(`${l.id}|KHAC`, stt.get(`${l.id}|KHAC`))}</td><td class="num" data-tru>${diemLop(l.id) ? '−' + diemLop(l.id) : ''}</td></tr>`).join('')}</tbody></table></div>
        <div class="row between" style="margin-top:10px"><div class="small"><span id="tongNn"></span></div><button class="btn" id="luuNn">Lưu số liệu vào tuần ${t.so_tuan}</button></div>`;
      khuBang.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { khoi = Number(b.dataset.k); docKq = docKhoi.get(khoi) || null; if (docKq) apDung(); ve(); veKt(); }));
      khuBang.querySelectorAll('input[data-stt]').forEach((i) => {
        const num = () => i.closest('td').querySelector('input[type=number]');
        const ap = () => {
          const p = phanTichStt(i.value); stt.set(i.dataset.stt, i.value); i.style.background = !p.rong && !p.hopLe ? '#fdecea' : '';
          if (!p.rong && p.hopLe) { gt.set(i.dataset.stt, p.ds.length); nghi.delete(i.dataset.stt); num().value = p.ds.length; num().readOnly = true; num().style.background = ''; } else num().readOnly = false;
          const tr = i.closest('tr'); const d = diemLop(tr.dataset.lop); tr.querySelector('[data-tru]').textContent = d ? '−' + d : ''; tong();
          const ktI = khuKt.querySelector(`input[data-kt="${i.dataset.stt}"]`); if (ktI) ktI.value = gt.get(i.dataset.stt) ?? 0;
        };
        i.addEventListener('input', ap); if (i.value) { num().readOnly = true; }
      });
      khuBang.querySelectorAll('input[data-ma]').forEach((i) => i.addEventListener('input', () => {
        const l = i.closest('tr').dataset.lop; const key = `${l}|${i.dataset.ma}`; gt.set(key, i.value); nghi.delete(key); i.style.background = '';
        const ktI = khuKt.querySelector(`input[data-kt="${key}"]`); if (ktI) ktI.value = i.value;
        const d = diemLop(l); i.closest('tr').querySelector('[data-tru]').textContent = d ? '−' + d : ''; tong();
      }));
      khuBang.querySelectorAll('select[data-ksel]').forEach((x) => x.addEventListener('change', () => {
        khacSel.set(x.dataset.ksel, x.value);
        khuKt.querySelectorAll(`select[data-ksel="${x.dataset.ksel}"]`).forEach((y) => { y.value = x.value; });
        const tr = x.closest('tr'); const d = diemLop(tr.dataset.lop); tr.querySelector('[data-tru]').textContent = d ? '−' + d : ''; tong();
      }));
      khuBang.querySelector('#luuNn').addEventListener('click', async (e) => {
        const co = [...gt].filter(([, v]) => Number(v) > 0);
        if (!co.length) return toast('Chưa nhập ô nào', 'bad');
        const thieu = co.filter(([k]) => k.endsWith('|KHAC') && !khacSel.get(k.split('|')[0])).map(([k]) => k.split('|')[0]);
        if (thieu.length) return toast(`Cột Khác của ${thieu.join(', ')} chưa chọn lỗi vi phạm`, 'bad');
        const hong = co.map(([k]) => k).filter((k) => stt.get(k) && stt.get(k).trim() && !phanTichStt(stt.get(k)).hopLe);
        if (hong.length) return toast(`STT học sinh chưa đúng ở ${hong.map((k) => k.replace('|', ' ')).join(', ')} (gõ số 1–99, cách nhau bằng dấu phẩy)`, 'bad');
        const khacLop = co.filter(([k]) => k.endsWith('|KHAC') && stt.get(k) && stt.get(k).trim()).filter(([k]) => LOI_KHAC.find((x) => x.ma === khacSel.get(k.split('|')[0]))?.don_vi !== 'hs').map(([k]) => k.split('|')[0]);
        if (khacLop.length) return toast(`Lỗi đã chọn ở cột Khác của ${khacLop.join(', ')} tính cho cả lớp nên không gắn mã học sinh được, hãy xoá STT`, 'bad');
        const dong = co.map(([k, v]) => { const [lop_id, ma] = k.split('|'); const p = phanTichStt(stt.get(k)); return { lop_id, ma_loi: ma === 'KHAC' ? khacSel.get(lop_id) : ma, so_luong: Number(v), ...(!p.rong && p.hopLe ? { stt: p.ds } : {}) }; });
        const thieuHs = await hsChuaCo(dong);
        if (thieuHs.length && !(await xacNhan(hoiThemHs(thieuHs), 'Tiếp tục'))) return;
        const chuaXn = co.filter(([k]) => nghi.has(k)).length;
        if (chuaXn && !(await xacNhan(`Còn ${chuaXn} ô nền vàng (số học sinh máy tạm điền, chưa được sếp sửa hay xác nhận). Lưu với số đang hiện?`, 'Lưu'))) return;
        // mỗi khối ghi thành một lô gắn với ảnh tờ của khối đó (để Hoàn tác theo từng ảnh)
        const theoKhoi = new Map(); for (const d of dong) { const k = Number(String(d.lop_id).slice(0, 2)); (theoKhoi.get(k) || theoKhoi.set(k, []).get(k)).push(d); }
        const r = await lam(e.target, async () => { let hsMoi = []; for (const [k, ds] of theoKhoi) { const x = await post('/ghi-nhan/lo', { tuan_id: st.tuan, ngay: el.querySelector('#ngayNn').value, anh_id: anhKhoi.get(k) ?? (theoKhoi.size === 1 ? anhId : null), dong: ds }); hsMoi = hsMoi.concat(x.hs_moi || []); } return { hs_moi: hsMoi }; }, `Đã lưu ${dong.length} dòng vào tuần ${t.so_tuan}`);
        if (r) { if (r.hs_moi && r.hs_moi.length) toast(`Đã tự thêm ${r.hs_moi.length} mã học sinh mới vào danh sách lớp`, 'ok'); veTab(); }
      });
      tong();
    };
    const tong = () => { const e = khuBang.querySelector('#tongNn'); if (e) e.textContent = `Tổng điểm trừ đang nhập (cả 3 khối): −${tongDiem()} điểm`; };
    // Lớp vi phạm trong biên bản vệ sinh của tuần này: tự động hiện điểm trừ (đã ghi sẵn vào điểm nề nếp, không nhập lại)
    try { for (const x of await get(`/ve-sinh/dong?hoc_ky=${t.hoc_ky}`)) if (x.so_tuan === t.so_tuan && x.lop_id && x.diem_tru) vs.set(x.lop_id, (vs.get(x.lop_id) || 0) + 1); } catch { /* không bắt buộc */ }
    ve(); taiDsAnh();
  }

  // ------- Bảng lỗi & điểm tốt về học tập theo lớp (tiêu chí học tập của Tiêu chí thi đua HS): mỗi lớp một dòng, mỗi tiêu chí một cột, gõ SỐ HỌC SINH
  async function bangHocTap(el) {
    const t = tuan();
    const NGAN = { BO_GIO: 'Bỏ giờ', PHE_BINH_SDB: 'Ghi tên SĐB', DIEN_THOAI: 'Điện thoại', THAI_DO_KT: 'Thái độ KT', QUY_CHE_THI: 'Quy chế thi', DIEM_KEM: 'Điểm kém', THIEU_SACH: 'Thiếu sách vở', DIEM_10: 'Điểm 10', DIEM_8_9: 'Điểm 8–9' };
    const quy = S.loi.filter((l) => l.hoat_dong && l.nhom.startsWith('hoctap') && l.kieu !== 'tu_dong' && l.kieu !== 'gio')
      .sort((a, b) => (a.nhom === 'hoctap_tru' ? 0 : 1) - (b.nhom === 'hoctap_tru' ? 0 : 1) || a.thu_tu - b.thu_tu);
    const tru = quy.filter((l) => l.nhom === 'hoctap_tru'); const cong = quy.filter((l) => l.nhom === 'hoctap_cong');
    const ngayMd = (() => { const d = new Date(`${t.tu_ngay}T00:00:00`); d.setDate(d.getDate() + 4); const x = d.toISOString().slice(0, 10); return x > t.den_ngay ? t.den_ngay : x; })();
    const gt = new Map(); const stt = new Map(); let khoi = 10; let daGhi = new Map();
    const taiDaGhi = async () => {
      const ds = await get(`/ghi-nhan?tuan_id=${st.tuan}&nhom=hoctap`); daGhi = new Map();
      for (const g of ds) daGhi.set(`${g.lop_id}|${g.ma_loi}`, (daGhi.get(`${g.lop_id}|${g.ma_loi}`) || 0) + g.so_luong);
    };
    await taiDaGhi();
    // cùng công thức với máy chủ (scoring.js): mức "bậc" tính trên TỔNG số HS của lớp trong tuần
    const diemMuc = (r, n) => {
      if (n <= 0) return 0;
      if (r.kieu === 'bac') { const p = typeof r.tham_so === 'string' ? JSON.parse(r.tham_so) : (r.tham_so || {}); if (n < 5) return n * p.duoi5; if (n <= 10) return p.tu5; return p.tu11 ?? p.tu5; }
      return r.diem * n;
    };
    const soLuong = (l, r) => (daGhi.get(`${l}|${r.ma}`) || 0) + (Number(gt.get(`${l}|${r.ma}`)) || 0);
    const tong = (l, ds) => ds.reduce((a, r) => a + diemMuc(r, soLuong(l, r)), 0);
    const f = (x) => (Math.round(x * 100) / 100).toString().replace('.', ',');
    el.innerHTML = `<div class="card"><h2>Lỗi vi phạm & điểm tốt về học tập của các lớp (tuần ${t.so_tuan})</h2>
      <p class="small muted">Theo tiêu chí học tập của Tiêu chí thi đua học sinh: mỗi lớp một dòng, mỗi tiêu chí một cột. Sếp gõ <b>số học sinh</b> (hoặc số lần) từ Sổ đầu bài vào ô tương ứng; cột <b>Trừ</b> và <b>Cộng</b> tự tính đúng theo bảng điểm (các tiêu chí tính theo bậc như ghi tên Sổ đầu bài, thiếu sách vở, điểm 10, điểm 8–9 được tính trên tổng số học sinh của lớp trong cả tuần). Số "đã ghi" dưới ô là số đã lưu trước đó, số mới gõ sẽ được cộng thêm. <b>Muốn biết học sinh nào vi phạm</b>, gõ <b>STT học sinh trong lớp</b> vào ô nhỏ dưới số (VD <code>5, 9</code> → mã lớp-05, lớp-09); số lượng tự đếm theo STT, và lỗi được ghi vào hồ sơ từng học sinh ở mục Học sinh.</p>
      <div class="fgrid"><div><label for="ngayHt">Ngày ghi nhận (để trống nếu bảng không ghi ngày)</label><input id="ngayHt" type="date" min="${t.tu_ngay}" max="${t.den_ngay}" value=""></div></div>
      <div id="khuHt"></div></div>`;
    const khu = el.querySelector('#khuHt');
    const ve = () => {
      const ds = S.lops.filter((l) => l.khoi === khoi);
      const th = (r, dau) => `<th title="${esc(r.ten)}${r.ghi_chu ? ' — ' + esc(r.ghi_chu) : ''}">${esc(NGAN[r.ma] || r.ten)}<div class="small muted">${r.kieu === 'bac' ? 'theo bậc' : dau + r.diem + ' đ/HS'}</div></th>`;
      const o = (l, r) => { const k = `${l}|${r.ma}`; const da = daGhi.get(k); return `<td><input type="number" min="0" max="500" step="1" data-ma="${r.ma}" value="${gt.get(k) ?? ''}" style="width:60px" aria-label="${esc(l + ' ' + (NGAN[r.ma] || r.ten))}">${da ? `<div class="small muted">đã ghi ${da}</div>` : ''}${r.don_vi === 'hs' ? '<br>' + oStt(k, stt.get(k)) : ''}</td>`; };
      khu.innerHTML = `<div class="seg" role="group">${[10, 11, 12].map((k) => `<button data-k="${k}" class="${k === khoi ? 'on' : ''}">Khối ${k}</button>`).join('')}</div>
        <div class="tw"><table class="table-in"><thead><tr><th rowspan="2">Lớp</th><th colspan="${tru.length}" style="text-align:center">Điểm trừ (lỗi)</th><th colspan="${cong.length}" style="text-align:center">Điểm cộng (điểm tốt)</th><th rowspan="2">Trừ</th><th rowspan="2">Cộng</th></tr>
        <tr>${tru.map((r) => th(r, '−')).join('')}${cong.map((r) => th(r, '+')).join('')}</tr></thead><tbody>
        ${ds.map((l) => `<tr data-lop="${l.id}"><td><b>${l.ten}</b></td>${quy.map((r) => o(l.id, r)).join('')}<td class="num" data-tru>${tong(l.id, tru) ? '−' + f(tong(l.id, tru)) : ''}</td><td class="num" data-cong>${tong(l.id, cong) ? '+' + f(tong(l.id, cong)) : ''}</td></tr>`).join('')}</tbody></table></div>
        <div class="row between" style="margin-top:10px"><div class="small muted">Điểm học tập tuần = hệ số × (100 − Trừ + Cộng ± giờ học) ÷ tổng giờ thực học; xem kết quả ở tab "Xem điểm tạm tính".</div><button class="btn" id="luuHt">Lưu số liệu học tập vào tuần ${t.so_tuan}</button></div>`;
      khu.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { khoi = Number(b.dataset.k); ve(); }));
      khu.querySelectorAll('input[data-stt]').forEach((i) => {
        const num = () => i.closest('td').querySelector('input[type=number]');
        const ap = () => {
          const p = phanTichStt(i.value); stt.set(i.dataset.stt, i.value); i.style.background = !p.rong && !p.hopLe ? '#fdecea' : '';
          if (!p.rong && p.hopLe) { gt.set(i.dataset.stt, p.ds.length); num().value = p.ds.length; num().readOnly = true; } else num().readOnly = false;
          const tr = i.closest('tr'); const a = tong(tr.dataset.lop, tru); const c = tong(tr.dataset.lop, cong);
          tr.querySelector('[data-tru]').textContent = a ? '−' + f(a) : ''; tr.querySelector('[data-cong]').textContent = c ? '+' + f(c) : '';
        };
        i.addEventListener('input', ap); if (i.value) num().readOnly = true;
      });
      khu.querySelectorAll('input[data-ma]').forEach((i) => i.addEventListener('input', () => {
        const tr = i.closest('tr'); gt.set(`${tr.dataset.lop}|${i.dataset.ma}`, i.value);
        const a = tong(tr.dataset.lop, tru); const c = tong(tr.dataset.lop, cong);
        tr.querySelector('[data-tru]').textContent = a ? '−' + f(a) : ''; tr.querySelector('[data-cong]').textContent = c ? '+' + f(c) : '';
      }));
      khu.querySelector('#luuHt').addEventListener('click', async (e) => {
        const hong = [...stt].filter(([k, tx]) => tx && tx.trim() && Number(gt.get(k)) > 0 && !phanTichStt(tx).hopLe).map(([k]) => k.replace('|', ' '));
        if (hong.length) return toast(`STT học sinh chưa đúng ở ${hong.join(', ')} (gõ số 1–99, cách nhau bằng dấu phẩy)`, 'bad');
        const dong = [...gt].filter(([, v]) => Number(v) > 0).map(([k, v]) => { const [lop_id, ma_loi] = k.split('|'); const p = phanTichStt(stt.get(k)); return { lop_id, ma_loi, so_luong: Number(v), ...(!p.rong && p.hopLe ? { stt: p.ds } : {}) }; });
        if (!dong.length) return toast('Chưa nhập ô nào', 'bad');
        const thieuHs = await hsChuaCo(dong);
        if (thieuHs.length && !(await xacNhan(hoiThemHs(thieuHs), 'Tiếp tục'))) return;
        const r = await lam(e.target, () => post('/ghi-nhan/lo', { tuan_id: st.tuan, ngay: el.querySelector('#ngayHt').value, nhom: 'hoctap', cho_phep_trung: true, dong }), `Đã lưu ${dong.length} dòng học tập vào tuần ${t.so_tuan}`);
        if (r) veTab();
      });
    };
    ve();
  }

  // ------- Giờ học và sổ tự quản của từng lớp
  async function gioHoc(nd) {
    let khoi = 10;
    const card = document.createElement('div'); card.className = 'card'; nd.appendChild(card);
    const cur = await get(`/hoc-tap-tuan?tuan_id=${st.tuan}`);
    const m = new Map(cur.map((c) => [c.lop_id, c]));
    const ve = () => {
      card.innerHTML = `<div class="row between"><h2 style="margin:0">Giờ học & Sổ tự quản (theo Sổ đầu bài)</h2>
        <div class="seg" role="group">${[10, 11, 12].map((k) => `<button data-k="${k}" class="${k === khoi ? 'on' : ''}">Khối ${k}</button>`).join('')}</div></div>
        <p class="small muted">Nhập số giờ học xếp loại Tốt / Khá / Đ (Đạt) / CĐ (Chưa đạt) của lớp trong tuần. <b>Tổng số giờ thực học</b> là mẫu số của công thức điểm học tập.</p>
        <div class="tw"><table class="table-in"><thead><tr><th>Lớp</th><th>Tổng giờ</th><th>Tốt</th><th>Khá</th><th title="Đạt">Đ</th><th title="Chưa đạt">CĐ</th><th>Nộp sổ đúng hạn</th><th>Nộp sổ không đúng hạn</th><th>Kê khai sai</th><th></th></tr></thead><tbody>
        ${S.lops.filter((l) => l.khoi === khoi).map((l) => { const c = m.get(l.id); const n = (k) => (c ? c[k] : 0);
    return `<tr data-lop="${l.id}"><td><b>${l.ten}</b>${c ? '' : ' <span class="pill warn">chưa nhập</span>'}</td>
          ${['tong_gio', 'gio_tot', 'gio_kha', 'gio_tb', 'gio_yeu'].map((k) => `<td><input name="${k}" type="number" min="0" max="80" step="0.5" value="${c ? n(k) : ''}" style="width:78px"></td>`).join('')}
          <td><input name="nop" type="checkbox" aria-label="${l.ten} nộp sổ đúng hạn" ${!c || c.nop_so_dung_han ? 'checked' : ''}></td><td><input name="tre" type="checkbox" aria-label="${l.ten} nộp sổ không đúng hạn" ${c && !c.nop_so_dung_han ? 'checked' : ''}></td><td><input name="sai" type="checkbox" aria-label="${l.ten} kê khai sai" ${c && c.ke_khai_sai ? 'checked' : ''}></td>
          <td><button class="btn sm">Lưu</button></td></tr>`; }).join('')}</tbody></table></div>
        <div class="hint">Lớp <b>nộp sổ không đúng hạn</b> (không nộp sổ tự quản trước 11h00 thứ Sáu) hoặc <b>kê khai sai</b> thì <b>không được tính điểm học tập</b> tuần đó (điểm = 0): tick "Nộp sổ không đúng hạn" hoặc "Kê khai sai" rồi bấm Lưu. Hai ô "đúng hạn" và "không đúng hạn" chỉ chọn được một.</div>`;
      const dongBo = (tr) => { const mau = tr.querySelector('[name=tre]').checked || tr.querySelector('[name=sai]').checked; tr.style.background = mau ? '#fdecea' : ''; };
      card.querySelectorAll('tbody tr').forEach((tr) => {
        const nop = tr.querySelector('[name=nop]'); const tre = tr.querySelector('[name=tre]');
        nop.addEventListener('change', () => { tre.checked = !nop.checked; dongBo(tr); });
        tre.addEventListener('change', () => { nop.checked = !tre.checked; dongBo(tr); });
        tr.querySelector('[name=sai]').addEventListener('change', () => dongBo(tr)); dongBo(tr);
      });
      card.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { khoi = Number(b.dataset.k); ve(); }));
      card.querySelectorAll('tbody tr').forEach((tr) => tr.querySelector('button').addEventListener('click', async (e) => {
        const g = (n) => tr.querySelector(`[name=${n}]`);
        const body = { tuan_id: st.tuan, lop_id: tr.dataset.lop, tong_gio: g('tong_gio').value, gio_tot: g('gio_tot').value || 0, gio_kha: g('gio_kha').value || 0, gio_tb: g('gio_tb').value || 0, gio_yeu: g('gio_yeu').value || 0, nop_so_dung_han: g('nop').checked && !g('tre').checked ? 1 : 0, ke_khai_sai: g('sai').checked ? 1 : 0 };
        if (body.tong_gio === '') return toast('Cần nhập tổng số giờ thực học', 'bad');
        const r = await lam(e.target, () => put('/hoc-tap-tuan', body), `Đã lưu lớp ${tr.dataset.lop}`);
        if (r) { m.set(tr.dataset.lop, { ...body }); tr.querySelector('.pill')?.remove(); }
      }));
    };
    ve();
  }

  // ------- Biên bản kiểm tra vệ sinh – bảo vệ CSVC
  async function veSinh(nd) {
    const t = tuan();
    nd.innerHTML = `<div class="card"><h2>Biên bản kiểm tra vệ sinh, bảo vệ CSVC</h2>
      <p class="small muted">Mỗi dòng ghi một lỗi của một lớp (như biên bản giấy). Điểm trừ này cộng dồn theo học kỳ để xếp hạng lao động – vệ sinh. Có thể đồng thời trừ điểm nề nếp tuần ("trực nhật bẩn").</p>
      <form id="vs"><div class="fgrid">
        <div><label>Lớp</label><select name="lop_id" required>${optionsLop(S.lops)}</select></div>
        <div><label>Ngày kiểm tra</label><input name="ngay" type="date" min="${t.tu_ngay}" max="${t.den_ngay}" value="${homNay() >= t.tu_ngay && homNay() <= t.den_ngay ? homNay() : t.tu_ngay}" required></div>
        <div class="full" style="grid-column:span 2"><label>Nội dung vi phạm</label><input name="noi_dung" required maxlength="300" placeholder="VD: Không vệ sinh lớp, không đổ rác"></div>
        <div><label>Số điểm trừ (xếp hạng lao động)</label><input name="diem_tru" type="number" min="0" max="10" step="0.5" value="0"></div>
        <div><label>Người kiểm tra</label><input name="nguoi_kt" maxlength="80"></div>
        <div><label class="chk"><input type="checkbox" name="tru_nenep"> Đồng thời trừ ${S.loi.find((l) => l.ma === 'TRUC_NHAT')?.diem ?? 5} điểm nề nếp (trực nhật bẩn)</label></div>
        <div><button class="btn">Ghi biên bản</button></div></div></form></div><div class="card"><h2>Biên bản trong tuần</h2><div id="dsvs"></div></div>`;
    const f = nd.querySelector('#vs'); const el = nd.querySelector('#dsvs');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = await lam(e.submitter, () => post('/ve-sinh', { ...giaTri(f), tuan_id: st.tuan }), 'Đã ghi biên bản');
      if (r) { f.noi_dung.value = ''; tai(); }
    });
    async function tai() {
      const d = await get(`/ve-sinh?tuan_id=${st.tuan}`);
      el.innerHTML = bang([{ t: 'Ngày', k: (v) => ngayVN(v.ngay) }, { t: 'Lớp', k: 'lop_id' }, { t: 'Nội dung', k: 'noi_dung' }, { t: 'Trừ LĐ', k: 'diem_tru', num: true },
        { t: 'Nề nếp', k: (v) => (v.ghi_nhan_id ? pill('có trừ', 'warn') : '—') }, { t: 'Người KT', k: 'nguoi_kt' }, { t: '', k: (v) => `<button class="btn sm ghost" data-xoa="${v.id}">Xoá</button>` }], d, { trong: 'Chưa có biên bản nào.' });
      el.querySelectorAll('[data-xoa]').forEach((b) => b.addEventListener('click', async () => { if (await xacNhan('Xoá biên bản này?', 'Xoá')) { await lam(b, () => del(`/ve-sinh/${b.dataset.xoa}`), 'Đã xoá'); tai(); } }));
    }
    tai();
  }

  async function xem(nd) {
    const kq = await get(`/tong-hop/tuan/${st.tuan}`);
    nd.innerHTML = `<div class="note small">Đây là điểm <b>tạm tính</b> theo số liệu đang có. Lớp nào "chưa nhập" thì đang được tính điểm gốc.</div>` + bangTuanHtml(kq);
    ganChiTiet(nd, kq, () => xem(nd));
  }

  veDau(); veTab();
}
