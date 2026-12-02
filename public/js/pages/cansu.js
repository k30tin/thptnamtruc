// CÁN SỰ LỚP (công khai): học sinh được GVCN giao nhiệm vụ đăng nhập bằng Mã HS + mã nhập liệu.
// Từ 1.23.0 (sếp chốt 07/11/2026): mỗi lớp chỉ nhập HỌC TẬP + giờ học từ sổ đầu bài, tải ảnh sổ đầu bài, gửi trước 17h thứ Sáu
// → lớp trực tuần ĐỐI CHIẾU và DUYỆT trước 21h (từ 14/11/2026; trước đó BCH duyệt) thứ Sáu. Cán sự của lớp trực tuần còn vào nhập nề nếp các lớp.
import { esc, lam, toast, xacNhan, hopThoai, ngayVN, optionsTuan, pill } from '../ui.js';
import { thuNhoAnh } from './_anh.js';
import { bangDong, oGio, moTaDong } from '../bao-cao-dong.js';
import { vePhieu, inPhieu } from '../phieu-hoc-tap.js';
import { bangTich, chiaDong, COT_TICH } from '../bang-tich.js';
import { napNguoiDung } from '../app.js';
import { ganDocGio } from '../doc-gio-hoc.js';
import { ganAnhTheoNgay } from '../doc-so-dau-bai.js';

const TT = { nhap: ['Đang soạn, chưa gửi', 'gray'], cho_duyet: ['Đã gửi, chờ lớp trực tuần duyệt', 'warn'], tra_lai: ['Lớp trực tuần trả lại, em sửa và gửi lại', 'bad'], da_duyet: ['Lớp trực tuần đã duyệt', 'ok'] };
const KHOA = 'canSuPhien';
let P = null; // phiên: { t, hs_ma, lop_id, lop, tuans, loi }
try { P = JSON.parse(sessionStorage.getItem(KHOA) || 'null'); } catch { P = null; }
const luuPhien = () => { try { P ? sessionStorage.setItem(KHOA, JSON.stringify(P)) : sessionStorage.removeItem(KHOA); } catch { /* bỏ qua */ } };

async function goi(path, method = 'GET', body) {
  const res = await fetch('/api' + path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(P ? { 'X-Can-Su': P.t } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/can-su/dang-nhap') { P = null; luuPhien(); }
  if (!res.ok) { const e = new Error(d.loi || 'Có lỗi xảy ra, em thử lại nhé'); e.status = res.status; throw e; }
  return d;
}

const TT_NGAN = { nhap: ['đang soạn', 'gray'], cho_duyet: ['đã gửi, chờ duyệt', 'warn'], tra_lai: ['bị trả lại', 'bad'], da_duyet: ['đã duyệt', 'ok'] };
/** Đầu mỗi mục: tiêu đề + nút "Lưu mục" (lưu cả báo cáo, giữ nguyên trạng thái). */
/** "còn 1 ngày 3 giờ" đến mốc "YYYY-MM-DD HH:MM" (giờ máy). */
function conLai(moc) {
  const [n, g] = String(moc).split(' '); const [y, m, d] = n.split('-').map(Number); const [hh, mm] = (g || '0:0').split(':').map(Number);
  let ph = Math.floor((new Date(y, m - 1, d, hh, mm) - Date.now()) / 60000);
  if (ph <= 0) return 'đã hết hạn';
  const ngay = Math.floor(ph / 1440); ph -= ngay * 1440; const gio = Math.floor(ph / 60); ph -= gio * 60;
  return `còn ${ngay ? ngay + ' ngày ' : ''}${gio ? gio + ' giờ ' : ''}${!ngay ? ph + ' phút' : ''}`.trim();
}
const dauMuc = (so, tieuDe, phu, khoa, them = '') => `<div class="row between" style="align-items:center"><h2 style="margin:0">${so}. ${tieuDe}${phu ? ` <span class="small muted">${phu}</span>` : ''}</h2>
  <div class="row">${them}${khoa ? '' : `<button type="button" class="btn sec sm" data-luu="${so}" title="Lưu số liệu đang nhập (lưu cả báo cáo, chưa gửi)">💾 Lưu mục ${so}</button>`}</div></div>`;

const moNhapTuan = (con) => { try { sessionStorage.setItem('nhapTuanMo', con); } catch { /* bỏ qua */ } if (location.hash === '#/nhap-tuan') window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = '#/nhap-tuan'; };
export async function render(root) {
  try { P = JSON.parse(sessionStorage.getItem(KHOA) || 'null'); } catch { /* giữ phiên trong bộ nhớ */ }
  if (!P) return veDangNhap(root);
  const st = { tuan: P.tuans[0]?.id, daNhap: [] };
  root.innerHTML = `<h1>Nhập học tập lớp ${esc(P.lop)}</h1>
    ${P.thu ? `<div class="note warn"><b>Đang NHẬP THỬ thay lớp ${esc(P.lop)} bằng tài khoản admin</b> (giai đoạn chạy thử). Không bắt buộc ảnh; nhập được mọi tuần chưa khoá. Báo cáo vẫn phải được duyệt ở mục <a href="#/lop-tu-nhap">Duyệt số liệu các lớp</a> mới tính điểm.</div>` : ''}
    <div class="card"><div class="row between"><div>${P.thu ? 'Người nhập: <b>Admin (nhập thử)</b>' : `Cán sự: <b class="code">${esc(P.hs_ma)}</b>`} · Lớp <b>${esc(P.lop)}</b></div><button class="btn ghost sm" id="thoat">Thoát</button></div>
      ${P.tuans.length ? '<div class="fgrid" style="margin-top:10px"><div><label for="selT">Tuần</label><select id="selT"></select></div></div>' : ''}
      <div id="daNhap" class="small" style="margin-top:10px"></div></div>
    <div id="truc"></div>
    <div id="than"></div>`;
  root.querySelector('#thoat').addEventListener('click', () => { const thu = P.thu; P = null; luuPhien(); try { sessionStorage.removeItem('canSuTruc'); } catch { /* bỏ qua */ } if (thu) moNhapTuan('duyet'); else render(root); });
  // Lớp em đang là LỚP TRỰC TUẦN: vào nhập nề nếp các lớp, tải ảnh tổng hợp nề nếp, kiểm tra học tập các lớp (1.23.0)
  function veTruc() {
    const el = root.querySelector('#truc'); if (!el) return;
    const ds = (P.truc || []);
    if (!ds.length || P.thu) { el.innerHTML = ''; return; }
    const t = ds[0];
    el.innerHTML = `<div class="card" style="border-left:4px solid var(--pri)"><h2 style="margin-top:0">🛡️ Lớp ${esc(P.lop)} đang là lớp trực tuần ${t.so_tuan} <span class="small muted">(${ngayVN(t.tu_ngay)} – ${ngayVN(t.den_ngay)})</span></h2>
      <ol class="small"><li><b>Nhập nề nếp của các lớp</b> (đi muộn, trang phục, trực nhật, việc làm tốt, lỗi tính cho cả lớp…) và <b>tải ảnh bảng tổng hợp nề nếp</b> của tuần.</li>
      <li><b>Duyệt số liệu học tập</b> các lớp đã gửi: so với ảnh sổ đầu bài rồi bấm <b>Duyệt</b> (hoặc <b>Trả lại</b> nếu sai). Báo cáo của chính lớp em do BCH Đoàn duyệt.</li></ol>
      <div class="small">⏰ Nhập nề nếp xong trước <b>${esc(t.gio_nhap)} ngày ${ngayVN(t.han_nhap.slice(0, 10))}</b> ${t.qua_han_nhap ? pill('đã hết hạn', 'bad') : pill(conLai(t.han_nhap), 'warn')}</div>
      <div class="row" style="margin-top:10px"><button class="btn" data-truc="nhap-tuan">Nhập nề nếp các lớp</button><button class="btn sec" data-truc="lop-tu-nhap">Duyệt học tập các lớp</button></div></div>`;
    el.querySelectorAll('[data-truc]').forEach((b) => b.addEventListener('click', async () => {
      try { sessionStorage.setItem('canSuTruc', '1'); } catch { /* bỏ qua */ }
      await napNguoiDung();
      location.hash = `#/${b.dataset.truc}`;
    }));
  }
  veTruc();
  const veChonTuan = () => {
    const sel = root.querySelector('#selT'); if (!sel) return;
    const theo = new Map(st.daNhap.map((x) => [x.tuan_id, x]));
    sel.innerHTML = optionsTuan(P.tuans, st.tuan, (t) => `Tuần ${t.so_tuan} (${ngayVN(t.tu_ngay)} – ${ngayVN(t.den_ngay)})${theo.get(t.id) ? ` — ✓ đã nhập (${TT_NGAN[theo.get(t.id).trang_thai][0]})` : ''}`);
  };
  const veDaNhap = () => {
    const el = root.querySelector('#daNhap');
    const mo = new Set(P.tuans.map((t) => t.id));
    el.innerHTML = st.daNhap.length
      ? `<b>Lớp đã nhập:</b> ${st.daNhap.map((x) => `<button type="button" class="pill ${TT_NGAN[x.trang_thai][1]}" style="border:${x.tuan_id === st.tuan ? '2px solid var(--pri)' : '0'};cursor:${mo.has(x.tuan_id) ? 'pointer' : 'default'};font:inherit;margin:2px" ${mo.has(x.tuan_id) ? `data-tuan="${x.tuan_id}"` : 'disabled'} title="${x.so_dong} dòng${x.co_gio ? ', có giờ học' : ''}, ${x.so_anh} ảnh · sửa lúc ${esc(x.sua_luc)}">✓ Tuần ${x.so_tuan} · ${TT_NGAN[x.trang_thai][0]}</button>`).join(' ')}`
      : '<span class="muted">Lớp chưa nhập tuần nào.</span>';
    el.querySelectorAll('[data-tuan]').forEach((b) => b.addEventListener('click', () => { st.tuan = Number(b.dataset.tuan); veChonTuan(); veDaNhap(); ve(); }));
  };
  const taiDaNhap = async () => { try { st.daNhap = await goi('/can-su/cac-tuan'); } catch { st.daNhap = []; } veChonTuan(); veDaNhap(); };
  if (!P.tuans.length) { await taiDaNhap(); root.querySelector('#than').innerHTML = '<div class="note">Hiện chưa có tuần nào mở để nhập (tuần chưa bắt đầu hoặc đã khoá số liệu).</div>'; return; }
  veChonTuan();
  root.querySelector('#selT').addEventListener('change', (e) => { st.tuan = Number(e.target.value); veDaNhap(); ve(); });

  async function ve() {
    const than = root.querySelector('#than');
    than.innerHTML = '<p class="muted">Đang tải…</p>';
    let d;
    let dsHs = [];
    try { [d, dsHs] = await Promise.all([goi(`/can-su/bao-cao?tuan_id=${st.tuan}`), goi('/can-su/danh-sach')]); } catch (e) { if (e.status === 401) { toast(e.message, 'bad'); return render(root); } than.innerHTML = `<div class="note bad">${esc(e.message)}</div>`; return; }
    const bc = d.bao_cao; const tuan = P.tuans.find((t) => t.id === st.tuan);
    if (Array.isArray(d.loi)) P.loi = d.loi; // 1.23.0: cán sự chỉ nhập HỌC TẬP
    if (Array.isArray(d.truc)) { P.truc = d.truc; luuPhien(); veTruc(); }
    const han = d.han || {};
    const tt = bc ? bc.trang_thai : 'nhap';
    const quaHan = !P.thu && han.qua_han_nhap && !(tt === 'tra_lai' && !han.qua_han_duyet);
    const khoa = tt === 'da_duyet' || quaHan;
    const chia = chiaDong(bc?.dong || [], [COT_TICH]);
    const boDong = chia.khac; // dòng nề nếp nhập trước bản 1.23.0 — nay lớp trực tuần nhập nề nếp, khi lưu sẽ bỏ
    const kt = bc && bc.kt_ket_qua ? `<div class="note ${bc.kt_ket_qua === 'dung' ? 'ok' : 'bad'} small" style="margin-top:6px">${bc.kt_ket_qua === 'dung' ? '✓ <b>Lớp trực tuần đã kiểm tra: khớp với ảnh sổ đầu bài.</b>' : `⚠ <b>Lớp trực tuần báo có sai sót:</b> ${esc(bc.kt_ghi_chu)}. Em đối chiếu lại sổ, sửa và bấm Lưu &amp; gửi lại.`} <span class="muted">(${esc(bc.kt_boi)} · ${esc(bc.kt_luc || '')})</span></div>`
      : tt === 'cho_duyet' ? '<div class="small muted" style="margin-top:6px">Đang chờ lớp trực tuần đối chiếu và duyệt.</div>' : '';
    than.innerHTML = `
      <div class="note ${TT[tt][1] === 'bad' ? 'bad' : TT[tt][1] === 'ok' ? 'ok' : ''}">Tuần ${tuan.so_tuan} (${ngayVN(tuan.tu_ngay)} – ${ngayVN(tuan.den_ngay)}): ${pill(TT[tt][0], TT[tt][1])}
        ${tt === 'tra_lai' && bc.ly_do ? `<div style="margin-top:6px"><b>Lý do trả lại:</b> ${esc(bc.ly_do)}${han.han_duyet ? ` — em sửa và gửi lại trước <b>${esc(han.gio_duyet)} ${ngayVN(han.han_duyet.slice(0, 10))}</b>.` : ''}</div>` : ''}
        ${han.han_nhap && !P.thu ? `<div class="small" style="margin-top:6px">⏰ Hạn nhập &amp; gửi: <b>${esc(han.gio_nhap)} ngày ${ngayVN(han.han_nhap.slice(0, 10))}</b> ${han.qua_han_nhap ? pill('đã hết hạn', 'bad') : pill(conLai(han.han_nhap), 'warn')}</div>` : ''}
        ${quaHan && tt !== 'da_duyet' ? '<div class="small" style="margin-top:6px"><b>Đã quá hạn nhập, trang chỉ còn xem.</b> Nếu cần sửa, em báo GVCN hoặc BCH Đoàn trường.</div>' : ''}
        ${kt}
        ${tt === 'da_duyet' ? '<div class="small" style="margin-top:6px">Số liệu đã được ghi vào điểm thi đua của lớp. Nếu thấy sai, em báo GVCN hoặc BCH Đoàn.</div>' : khoa ? '' : '<div class="small" style="margin-top:6px">Nhập xong mục nào bấm <b>💾 Lưu mục</b> ở mục đó cho khỏi mất. Lưu chưa phải là gửi: cuối trang bấm <b>Lưu &amp; gửi</b>.</div>'}</div>
      <div class="card">${dauMuc(1, 'Ảnh sổ đầu bài của tuần', `(${P.thu ? 'không bắt buộc khi nhập thử' : 'bắt buộc'})`, khoa)}
        <p class="small muted">Chụp rõ, thẳng <b>các trang sổ đầu bài</b> của tuần (tối đa 6 ảnh). <b>Lớp trực tuần</b> sẽ so từng dòng em nhập với ảnh này. Ảnh tự lưu ngay khi tải lên.</p>
        <div class="row" id="dsAnh"></div>
        ${khoa ? '' : '<div class="fgrid" style="margin-top:10px"><div class="full"><label for="fa">Chọn ảnh (chụp bằng điện thoại cũng được)</label><input id="fa" type="file" accept="image/*" multiple><div class="hint">Tải lên xong thì <b>có thể xoá ảnh gốc trên điện thoại / máy tính</b>: web đã lưu bản ảnh để chấm, không cần giữ lại nguồn.</div></div></div><div class="hint" id="ttA"></div>'}</div>
      <div class="card">${dauMuc(2, 'Học tập — tích theo từng ngày', '(chép từ sổ đầu bài, theo mẫu Thống kê giờ học của BCH Đoàn)', khoa)}
        <p class="small muted">Lỗi nề nếp, việc làm tốt, lỗi tính cho cả lớp do <b>lớp trực tuần</b> nhập — lớp không nhập nữa (từ 07/11/2026).</p>
        ${boDong.length && !khoa ? `<div class="note warn small">Báo cáo này còn ${boDong.length} dòng nề nếp nhập theo cách cũ. Từ nay nề nếp do lớp trực tuần nhập nên các dòng này <b>sẽ bỏ khi em lưu</b>.</div>` : ''}
        <div id="bt" style="margin-top:8px"></div></div>
      <div class="card">${dauMuc(3, 'Giờ học trong tuần', '(chép từ ô “Tổng hợp chung” của sổ đầu bài)', khoa)}${khoa ? '' : '<div id="docGio" style="margin-top:8px"></div>'}<div id="gio" style="margin-top:8px"></div></div>
      <div class="card">${dauMuc(4, 'Phiếu thống kê giờ học (tạm tính)', '', khoa, '<button class="btn sec sm" id="tinhP">Tính phiếu</button><button class="btn ghost sm" id="inP" disabled>In phiếu</button>')}
        <p class="small muted">Bấm <b>Tính phiếu</b> để xem điểm thi đua học tập của lớp theo đúng mẫu BCH Đoàn từ số liệu em vừa nhập, đối chiếu với phiếu giấy của lớp trước khi gửi.</p><div id="phieu"></div></div>
      <div class="card"><label for="gcc">Ghi chú gửi lớp trực tuần (không bắt buộc)</label><textarea id="gcc" maxlength="500" ${khoa ? 'disabled' : ''}>${esc(bc?.ghi_chu || '')}</textarea>
        ${khoa ? '' : '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" id="nhap">Lưu nháp</button><button class="btn" id="gui">Lưu &amp; gửi</button></div>'}</div>`;
    const anh = bc ? [...bc.anh] : [];
    const loaiAnh = { ...(bc?.anh_loai || {}) }; // máy nhận ra ảnh là trang ngày ('so') hay Tổng hợp ('tong_hop') theo nội dung (1.33.0)
    const veAnh = () => {
      than.querySelector('#dsAnh').innerHTML = anh.length ? anh.map((id) => `<div style="text-align:center"><img src="/api/bao-cao-lop/anh/${id}?t=${P.t}" alt="Ảnh sổ đầu bài" data-xem="${id}" style="width:150px;height:150px;object-fit:cover;border:1px solid var(--line);border-radius:10px;cursor:zoom-in">${khoa ? '' : `<div><button class="btn sm ghost" data-xoa="${id}">Xoá ảnh</button></div>`}</div>`).join('') : '<p class="muted small">Chưa có ảnh nào.</p>';
      than.querySelectorAll('[data-xem]').forEach((i) => i.addEventListener('click', () => hopThoai(`<div style="overflow:auto;max-height:80vh"><img src="/api/bao-cao-lop/anh/${i.dataset.xem}?t=${P.t}" alt="Ảnh sổ đầu bài" style="max-width:none;width:1100px"></div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost sm" data-dong="no">Đóng</button></div>`, { rong: true })));
      than.querySelectorAll('[data-xoa]').forEach((b) => b.addEventListener('click', async () => {
        if (!(await xacNhan('Xoá ảnh này?', 'Xoá'))) return;
        if (await lam(b, () => goi(`/can-su/anh/${b.dataset.xoa}`, 'DELETE', {}), 'Đã xoá ảnh')) { anh.splice(anh.indexOf(Number(b.dataset.xoa)), 1); veAnh(); docGio?.lamMoi(); anhNgay?.lamMoi(); taiDaNhap(); }
      }));
    };
    veAnh();
    const gio = oGio(than.querySelector('#gio'), bc?.gio || {}, { khoa });
    // Mục 3 lấy số từ ảnh trang "Tổng hợp chung": ảnh thứ 3 (không dựa vào tên tệp — 1.33.0), ít hơn 3 ảnh thì ảnh cuối; chọn lại được ở ô chọn ảnh
    const anhTongHop = () => {
      const th = anh.find((id) => loaiAnh[id] === 'tong_hop'); if (th) return th;
      const ung = anh.filter((id) => loaiAnh[id] !== 'so'); // chưa nhận ra: ảnh thứ 3 trong số chưa phải trang ngày
      return ung[2] || ung[ung.length - 1] || anh[anh.length - 1] || null;
    };
    const baoLoai = (id, loai) => { // máy chủ vừa nhận ra loại ảnh: nếu ảnh Tổng hợp đổi thì chọn lại và lấy số
      if (!loai || loaiAnh[id] === loai) return;
      const truoc = anhTongHop(); loaiAnh[id] = loai; const nay = anhTongHop();
      docGio?.lamMoi();
      if (docGio && nay && nay !== truoc && gio.trong()) docGio.chay(nay);
    };
    const docGio = khoa ? null : ganDocGio(than.querySelector('#docGio'), {
      dsAnh: () => anh.map((id) => ({ id, ten: '', loai: loaiAnh[id] || '' })), anhMacDinh: anhTongHop,
      urlAnh: (id) => `/api/bao-cao-lop/anh/${id}?t=${P.t}`, dat: (v, nghi) => { gio.dat(v, nghi); than.querySelector('#tinhP')?.click(); }, soTuan: () => tuan.so_tuan, // điền xong tự tính lại phiếu mục 4
    });
    if (docGio && gio.trong() && anh.length && anh.length >= 3) docGio.chay(anhTongHop()); // mở trang thấy đã có ảnh tổng hợp mà mục 3 trống → tự điền
    const bangHt = bangTich(than.querySelector('#bt'), { tuan, hs: dsHs, loi: P.loi, dong: chia.nhom[0], khoa, cot: COT_TICH });
    const docDong = () => (khoa ? bc?.dong || [] : bangHt.doc());
    // Mục 2: mỗi tab ngày hiện ảnh cắt cột tên – điểm của đúng ngày đó (1.29.0)
    const moAnhNgay = () => ganAnhTheoNgay({ dsAnh: () => anh.map((id) => ({ id, ten: '', loai: loaiAnh[id] || '' })), anhTongHop, goiCat: (id) => goi('/bao-cao-lop/cat-sdb', 'POST', { anh_id: id }), baoLoai, bang: () => bangHt });
    let anhNgay = anh.length ? moAnhNgay() : null;
    let phieu = null;
    // 1.30.1: phiếu ĐÃ hiện mà sửa số ở mục 2, 3 (gõ ô, máy tự tích, bỏ tick dòng) → tự tính lại, khỏi lệch số (sếp báo 10A10 T1: mục 3 sửa 29 mà phiếu vẫn 28)
    let henTinh = null;
    const tinhLai = () => { if (!phieu) return; clearTimeout(henTinh); henTinh = setTimeout(() => { const n = than.querySelector('#tinhP'); if (n && !n.disabled) n.click(); }, 700); };
    for (const ev of ['input', 'change']) than.addEventListener(ev, (e) => { if (e.target.closest('#phieu, [data-tim], #docGio')) return; if (e.target.closest('#gio, #bt, #bn, #bv, #bd, #bdv, [data-dsdong]')) tinhLai(); });
    than.querySelector('#tinhP').addEventListener('click', async (e) => {
      const r = await lam(e.target, () => goi('/can-su/tam-tinh', 'POST', { tuan_id: st.tuan, dong: docDong(), gio: khoa ? bc.gio : gio.doc() }));
      if (r) { phieu = r; than.querySelector('#phieu').innerHTML = `<div style="overflow:auto;background:#fff;padding:10px;border-radius:10px">${vePhieu(r)}</div>`; than.querySelector('#inP').disabled = false; }
    });
    than.querySelector('#inP').addEventListener('click', () => phieu && inPhieu(phieu));
    if (khoa) return;
    than.querySelector('#fa').addEventListener('change', async (e) => {
      const tt_ = than.querySelector('#ttA');
      const truoc = anh.length;
      for (const [i, f] of [...e.target.files].entries()) {
        try { tt_.textContent = `Đang tải ảnh ${i + 1}/${e.target.files.length}…`; const a = await thuNhoAnh(f); const r = await goi('/can-su/anh', 'POST', { tuan_id: st.tuan, anh: a.b64 }); anh.push(r.id); loaiAnh[r.id] = r.loai || ''; veAnh(); }
        catch (er) { toast(er.message, 'bad'); }
      }
      tt_.textContent = ''; e.target.value = ''; taiDaNhap();
      // Vừa đủ ảnh thứ 3 (trang Tổng hợp chung) mà mục 3 còn trống → tự lấy số
      const tuChay = truoc < 3 && anh.length >= 3 ? anh[2] : null;
      if (tuChay && gio.trong()) { docGio.chay(tuChay); } else docGio.lamMoi();
      if (anh.length > truoc) { if (anhNgay) anhNgay.lamMoi(); else anhNgay = moAnhNgay(); }
    });
    // Nút "Lưu mục …": lưu cả báo cáo đang nhập, GIỮ trạng thái (đã gửi thì vẫn chờ duyệt), không vẽ lại trang để khỏi mất chỗ đang nhập
    than.querySelectorAll('[data-luu]').forEach((b) => b.addEventListener('click', async () => {
      const r = await lam(b, () => goi('/can-su/bao-cao', 'PUT', { tuan_id: st.tuan, dong: docDong(), gio: gio.doc(), ghi_chu: than.querySelector('#gcc').value, giu: true, muc: b.dataset.luu }), `Đã lưu mục ${b.dataset.luu}`);
      if (r) { b.textContent = `✓ Đã lưu mục ${b.dataset.luu}`; setTimeout(() => { b.textContent = `💾 Lưu mục ${b.dataset.luu}`; }, 2500); taiDaNhap(); }
    }));
    const luu = async (btn, gui) => {
      if (gui && !(await xacNhan('Gửi báo cáo học tập tuần này? Lớp trực tuần sẽ đối chiếu và duyệt. Em đã đối chiếu kỹ với sổ đầu bài chưa?', 'Gửi'))) return;
      const r = await lam(btn, () => goi('/can-su/bao-cao', 'PUT', { tuan_id: st.tuan, dong: docDong(), gio: gio.doc(), ghi_chu: than.querySelector('#gcc').value, gui }), gui ? 'Đã gửi. Em theo dõi trạng thái ở trang này nhé.' : 'Đã lưu nháp');
      if (r) { await taiDaNhap(); ve(); }
    };
    than.querySelector('#nhap').addEventListener('click', (e) => luu(e.target, false));
    than.querySelector('#gui').addEventListener('click', (e) => luu(e.target, true));
  }
  await taiDaNhap();
  ve();
}

function veDangNhap(root) {
  root.innerHTML = `<h1>Lớp nhập số liệu (cán sự)</h1>
    <div class="grid g2"><div class="card"><h2>Đăng nhập</h2>
      <p class="muted small">Dành cho học sinh được GVCN giao nhiệm vụ nhập nề nếp của lớp. Dùng <b>Mã học sinh</b> và <b>mã nhập liệu</b> (8 ký tự) do GVCN cấp — không phải mã tra cứu.</p>
      <form id="f" autocomplete="off"><div class="fgrid">
        <div><label for="ma">Mã học sinh</label><input id="ma" required maxlength="30" autocapitalize="characters" placeholder="VD: 10A1-05"></div>
        <div><label for="mn">Mã nhập liệu</label><input id="mn" type="password" required maxlength="20" autocomplete="off"></div>
        <div class="full"><button class="btn">Vào nhập</button></div></div></form></div>
    <div class="card"><h2>Em cần làm gì?</h2><ol class="small">
      <li>Mỗi tuần, chép <b>học tập</b> của lớp từ <b>sổ đầu bài</b>: bỏ giờ, ghi tên phê bình, điện thoại, điểm kém, điểm 10, điểm 8–9… và <b>giờ học</b> Tốt/Khá/Đ/CĐ.</li>
      <li>Chụp ảnh các trang sổ đầu bài và tải lên — lớp trực tuần đối chiếu từng dòng với ảnh.</li>
      <li>Bấm <b>Lưu &amp; gửi</b> <b>trước 17h thứ Sáu</b>. Lớp trực tuần duyệt xong mới tính điểm. Bị trả lại thì em xem lý do, sửa và gửi lại.</li>
      <li>Nề nếp (đi muộn, trang phục, trực nhật, việc tốt…) do <b>lớp trực tuần</b> nhập. Tuần lớp em trực, trang này sẽ có thêm nút <b>Nhập nề nếp các lớp</b>.</li>
      <li>Nhập trung thực, đúng như sổ. Không cho bạn khác biết mã nhập liệu.</li></ol></div></div>`;
  root.querySelector('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = await lam(e.submitter, () => goi('/can-su/dang-nhap', 'POST', { ma: root.querySelector('#ma').value, ma_nhap: root.querySelector('#mn').value }));
    if (d) { P = d; luuPhien(); render(root); }
  });
}
