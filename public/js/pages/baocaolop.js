// LỚP TỰ NHẬP: GVCN giao cán sự (cấp mã nhập liệu) · cán sự nhập HỌC TẬP + ảnh sổ đầu bài trước 17h thứ Sáu · LỚP TRỰC TUẦN bấm KIỂM TRA
// · đồng chí BCH được giao DUYỆT trước 21h thứ Sáu (mới tính điểm) hoặc TRẢ LẠI. (quy trình sếp chốt 07/11/2026, bản 1.23.0)
import { get, post, put, del, luuChuoi, maCanSuTruc } from '../api.js';
const qT = () => { const t = maCanSuTruc(); return t ? `?t=${t}` : ''; }; // ảnh cho cán sự lớp trực (không có cookie)
import { S, lamMoiTuan } from '../app.js';
import { esc, lam, toast, xacNhan, hopThoai, hienKetQuaBiMat, ngayVN, homNay, optionsLop, optionsTuan, pill, bang } from '../ui.js';
import { bangDong, oGio, moTaDong } from '../bao-cao-dong.js';
import { vePhieu, inPhieu } from '../phieu-hoc-tap.js';
import { bangTich, chiaDong, COT_TICH, cotNeNepTru, cotViecTot } from '../bang-tich.js';
import { ganDocGio } from '../doc-gio-hoc.js';
import { ganAnhTheoNgay } from '../doc-so-dau-bai.js';

const TT = { nhap: ['Đang soạn', 'gray'], cho_duyet: ['Chờ duyệt', 'warn'], tra_lai: ['Đã trả lại', 'bad'], da_duyet: ['Đã duyệt', 'ok'] };
const chonTuanMacDinh = (ds) => { const h = homNay(); return (ds.find((t) => t.tu_ngay <= h && h <= t.den_ngay) || ds.filter((t) => t.tu_ngay <= h).at(-1) || ds[0])?.id; };
const loiTuNhap = () => S.loi.filter((l) => l.hoat_dong && l.kieu !== 'tu_dong' && l.kieu !== 'gio' && l.don_vi !== 'nv' && !l.chi_truc);
const xemAnh = (id) => hopThoai(`<div style="overflow:auto;max-height:80vh"><img src="/api/bao-cao-lop/anh/${id}${qT()}" alt="Ảnh sổ của lớp" style="max-width:none;width:1100px"></div><div class="row" style="justify-content:flex-end;margin-top:10px"><a class="btn sec sm" href="/api/bao-cao-lop/anh/${id}${qT()}" target="_blank" rel="noopener">Mở ảnh gốc ở tab mới</a><button class="btn ghost sm" data-dong="no">Đóng</button></div>`, { rong: true });

const moNhapTuan = (con) => { try { sessionStorage.setItem('nhapTuanMo', con); } catch { /* bỏ qua */ } if (location.hash === '#/nhap-tuan') window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = '#/nhap-tuan'; };
export async function render(root) {
  await lamMoiTuan();
  const vt = S.user.vai_tro;
  // bch: được DUYỆT / TRẢ LẠI / SỬA (đồng chí được giao "Duyệt thi đua tuần"; chưa giao ai thì mọi BCH như cũ) — máy chủ kiểm tra lại
  const bch = !!S.user.quyen?.duyet;
  const csTruc = !!S.user.can_su;
  const laTruc = (t) => vt === 'gvcn' && !!t && t.lop_truc === S.user.lop_id; // lớp trực tuần đó (GVCN hoặc cán sự lớp trực)
  // Từ 14/11/2026: LỚP TRỰC TUẦN duyệt báo cáo học tập của các lớp khác; BCH (đ/c được giao) và admin duyệt báo cáo của chính lớp trực. Máy chủ kiểm tra lại.
  const duyetDuoc = (t, lopId) => bch || (laTruc(t) && lopId !== S.user.lop_id);
  if (!S.tuans.length) { root.innerHTML = '<h1>Duyệt số liệu các lớp</h1><div class="note">Chưa có tuần học nào.</div>'; return; }
  const dsTuan = csTruc ? S.tuans.filter((t) => t.lop_truc === S.user.lop_id) : S.tuans;
  const st = { tuan: chonTuanMacDinh(dsTuan.length ? dsTuan : S.tuans), lopCs: vt === 'gvcn' ? S.user.lop_id : '' };
  const nguoiDuyet = (S.user.giao?.duyet || []).join(', ');
  const thuHan = ((t) => (t === 8 ? 'Chủ nhật' : 'thứ ' + ['', '', 'Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy'][t]))(Number(S.cfg.han_nhap_thu) || 6);
  root.innerHTML = `<h1>${csTruc ? 'Duyệt học tập các lớp (lớp trực tuần)' : 'Duyệt số liệu các lớp'}</h1>
    <p class="muted small">Quy trình mỗi tuần: <b>cán sự từng lớp</b> nhập học tập + giờ học từ sổ đầu bài, tải <b>ảnh sổ đầu bài</b>, gửi trước <b>${esc(S.cfg.han_nhap_gio || '17:00')} ${thuHan}</b> → <b>lớp trực tuần</b> đối chiếu với ảnh rồi <b>duyệt</b> (báo cáo của chính lớp trực do ${nguoiDuyet ? `đ/c <b>${esc(nguoiDuyet)}</b>` : 'BCH Đoàn'} duyệt) trước <b>${esc(S.cfg.han_duyet_gio || '21:00')} ${thuHan}</b>. <b>Chưa duyệt thì không tính điểm.</b> Nề nếp do lớp trực tuần nhập ở mục Nhập số liệu tuần.</p>
    ${!bch && vt === 'bch' && nguoiDuyet ? `<div class="note small">Việc duyệt thi đua tuần đã giao cho đ/c <b>${esc(nguoiDuyet)}</b>. Tài khoản của đồng chí xem được, không duyệt / trả lại được.</div>` : ''}
    <div class="card" id="tienDo"></div>
    ${vt === 'admin' ? `<div class="card" style="border-left:4px solid var(--warn,#e6a700)"><h2>Nhập thử thay lớp <span class="small muted">(chỉ admin · giai đoạn chạy thử)</span></h2>
      <p class="small muted">Mở đúng trang nhập của cán sự cho một lớp để chạy thử cả quy trình: nhập lỗi – việc tốt – giờ học, <b>Tính phiếu</b>, gửi, rồi quay lại đây duyệt. Không cần cấp mã cho học sinh, không bắt buộc ảnh. Khi có tên miền và giao cho lớp trưởng nhập thì không dùng chức năng này nữa.</p>
      <div class="fgrid"><div><label for="lopThu">Lớp</label><select id="lopThu">${optionsLop(S.lops, '')}</select></div><div><button class="btn" id="moThu">Mở trang nhập của lớp</button></div></div></div>` : ''}
    ${vt !== 'bgh' && !csTruc ? '<div class="card" id="cs"></div>' : ''}
    <div class="card"><div class="row between"><h2 style="margin:0" id="tdDs">Báo cáo học tập các lớp</h2><div style="min-width:260px"><select id="selT">${optionsTuan(dsTuan.length ? dsTuan : S.tuans, st.tuan)}</select></div></div><div id="ds" style="margin-top:10px"></div></div>
    <div id="ct"></div>`;
  root.querySelector('#selT').addEventListener('change', (e) => { st.tuan = Number(e.target.value); root.querySelector('#ct').innerHTML = ''; taiDs(); });

  // ---------- Tiến độ tuần: hạn nhập / hạn duyệt, số lớp đã gửi – đã kiểm tra – đã duyệt, ảnh nề nếp của lớp trực
  async function veTienDo() {
    const el = root.querySelector('#tienDo'); if (!el) return;
    let d; try { d = await get(`/bao-cao-lop/tien-do?tuan_id=${st.tuan}`); } catch (e) { el.innerHTML = `<div class="note bad small">${esc(e.message)}</div>`; return; }
    const h = d.han; const moc = (s) => `${s.slice(11)} ${ngayVN(s.slice(0, 10))}`;
    const conLai = (s) => { const [n, g] = s.split(' '); const [y, m, dd] = n.split('-').map(Number); const [hh, mm] = g.split(':').map(Number); let p = Math.floor((new Date(y, m - 1, dd, hh, mm) - Date.now()) / 60000); if (p <= 0) return null; const ng = Math.floor(p / 1440); p -= ng * 1440; const gi = Math.floor(p / 60); return `còn ${ng ? ng + ' ngày ' : ''}${gi ? gi + ' giờ ' : ''}${!ng ? (p - gi * 60) + ' phút' : ''}`.trim(); };
    const mocHtml = (ten, s, qua) => `<div><span class="muted small">${ten}</span><div><b>${esc(moc(s))}</b> ${qua ? pill('đã qua', 'bad') : pill(conLai(s) || '', 'warn')}</div></div>`;
    el.innerHTML = `<h2 style="margin-top:0">Tiến độ tuần ${d.tuan.so_tuan} <span class="small muted">· lớp trực: ${esc(d.tuan.lop_truc || 'chưa chọn')}</span></h2>
      <div class="grid g4">${mocHtml('Hạn nhập học tập, nề nếp', h.han_nhap, h.qua_han_nhap)}${mocHtml('Hạn duyệt thi đua', h.han_duyet, h.qua_han_duyet)}
        <div><span class="muted small">Người duyệt</span><div><b>${esc(d.nguoi_duyet.join(', ') || 'BCH Đoàn (chưa giao riêng)')}</b></div></div>
        <div><span class="muted small">Nề nếp của lớp trực</span><div>${d.anh_nen_nep ? pill(`✓ ${d.anh_nen_nep} ảnh tổng hợp`, 'ok') : pill('chưa có ảnh tổng hợp', 'bad')} <span class="small">${d.dong_nen_nep} dòng</span></div></div></div>
      <div class="row small" style="margin-top:10px">${pill(`Đã gửi: ${d.da_gui}/${d.so_lop}`, d.da_gui >= d.so_lop ? 'ok' : 'warn')} ${pill(`Lớp trực đã kiểm tra: ${d.da_kiem_tra}`, 'ok')}${d.kt_sai ? ' ' + pill(`Báo sai sót: ${d.kt_sai}`, 'bad') : ''} ${pill(`Đã duyệt: ${d.da_duyet}`, 'ok')} ${pill(`Trả lại: ${d.tra_lai}`, 'bad')} ${pill(`Đang soạn: ${d.dang_soan}`, 'gray')}</div>
      ${h.qua_han_duyet && d.da_duyet < d.da_gui ? `<div class="note bad small" style="margin-top:8px">Đã quá hạn duyệt nhưng còn ${d.da_gui - d.da_duyet} lớp đã gửi chưa được duyệt.</div>` : ''}`;
  }
  root.querySelector('#moThu')?.addEventListener('click', async (e) => {
    const lop = root.querySelector('#lopThu').value;
    if (!lop) return toast('Chọn lớp trước đã', 'bad');
    const d = await lam(e.target, () => post('/can-su/nhap-thu', { lop_id: lop }));
    if (d) { try { sessionStorage.setItem('canSuPhien', JSON.stringify(d)); } catch { /* bỏ qua */ } moNhapTuan('cansu'); }
  });

  // ---------- Giao cán sự
  async function veCanSu() {
    const el = root.querySelector('#cs'); if (!el) return;
    const lop = st.lopCs;
    el.innerHTML = `<h2>Cán sự nề nếp ${lop ? 'lớp ' + esc(lop) : ''}</h2>
      ${vt !== 'gvcn' ? `<div class="fgrid" style="margin-bottom:10px"><div><label for="lopCs">Lớp</label><select id="lopCs">${optionsLop(S.lops, lop)}</select></div></div>` : ''}
      <div id="csDs">${lop ? '<p class="muted">Đang tải…</p>' : '<p class="muted small">Chọn lớp để xem và giao cán sự.</p>'}</div>`;
    el.querySelector('#lopCs')?.addEventListener('change', (e) => { st.lopCs = e.target.value; veCanSu(); });
    if (!lop) return;
    const [ds, hs] = await Promise.all([get(`/can-su?lop_id=${lop}`), get(`/hoc-sinh?lop_id=${lop}`)]);
    el.querySelector('#csDs').innerHTML = `${bang([{ t: 'Mã học sinh', k: (c) => `<span class="code">${esc(c.hs_ma)}</span>` }, { t: 'Giao lúc', k: (c) => esc(c.giao_luc) }, { t: 'Người giao', k: (c) => esc(c.giao_boi_ten || '') },
      { t: '', k: (c) => `<button class="btn sm sec" data-cap="${esc(c.hs_ma)}">Cấp lại mã</button> <button class="btn sm ghost" data-bo="${esc(c.hs_ma)}">Thôi giao</button>` }], ds, { trong: 'Lớp chưa có cán sự nề nếp.' })}
      <form id="fGiao" class="fgrid" style="margin-top:10px"><div><label for="hsCs">Giao cho học sinh (theo mã)</label><select id="hsCs" required><option value="">— Chọn mã HS —</option>${hs.filter((h) => h.hoat_dong && !ds.some((c) => c.hs_ma === h.ma)).map((h) => `<option>${esc(h.ma)}</option>`).join('')}</select></div>
        <div><button class="btn">Giao & cấp mã nhập liệu</button></div></form>
      <div class="hint">Mỗi lớp tối đa 3 em. Mã nhập liệu (8 ký tự) chỉ hiện <b>một lần</b>: GVCN chép đưa riêng cho em. Quên mã → bấm "Cấp lại mã" (mã cũ hết hiệu lực).</div>`;
    const hienMa = (r) => hienKetQuaBiMat('Mã nhập liệu của cán sự', `<p>Học sinh <b class="code">${esc(r.hs_ma)}</b> (lớp ${esc(r.lop_id)}) đăng nhập ở mục <b>Lớp nhập số liệu (cán sự)</b> bằng:</p><p style="font-size:1.3rem">Mã HS: <b class="code">${esc(r.hs_ma)}</b> · Mã nhập liệu: <b class="code">${esc(r.ma_nhap)}</b></p>`,
      `﻿Mã học sinh,Lớp,Mã nhập liệu\r\n${r.hs_ma},${r.lop_id},${r.ma_nhap}`, `ma-nhap-lieu-${r.hs_ma}.csv`, luuChuoi);
    el.querySelector('#fGiao').addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = await lam(e.submitter, () => post('/can-su', { hs_ma: el.querySelector('#hsCs').value }));
      if (r) { await hienMa(r); veCanSu(); }
    });
    el.querySelectorAll('[data-cap]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await xacNhan(`Cấp mã nhập liệu mới cho ${b.dataset.cap}? Mã cũ sẽ hết hiệu lực.`, 'Cấp lại'))) return;
      const r = await lam(b, () => post('/can-su', { hs_ma: b.dataset.cap })); if (r) await hienMa(r);
    }));
    el.querySelectorAll('[data-bo]').forEach((b) => b.addEventListener('click', async () => {
      if (await xacNhan(`Thôi giao nhiệm vụ cho ${b.dataset.bo}? Báo cáo em đã gửi vẫn được giữ.`, 'Thôi giao')) { await lam(b, () => del(`/can-su/${encodeURIComponent(b.dataset.bo)}`), 'Đã thôi giao'); veCanSu(); }
    }));
  }

  // ---------- Danh sách báo cáo trong tuần
  async function taiDs() {
    veTienDo();
    const tuanDs = S.tuans.find((t) => t.id === st.tuan);
    const [ds, cacTuan] = await Promise.all([get(`/bao-cao-lop?tuan_id=${st.tuan}`), csTruc ? Promise.resolve({}) : get('/bao-cao-lop/cac-tuan').catch(() => ({}))]);
    const TTN = { nhap: 'đang soạn', cho_duyet: 'chờ duyệt', tra_lai: 'trả lại', da_duyet: 'đã duyệt' };
    const daNhap = (l) => (cacTuan[l.id] || []).map((x) => `<span class="pill ${TT[x.trang_thai][1]}" title="Tuần ${x.so_tuan}: ${TTN[x.trang_thai]} · ${x.so_dong} dòng${x.co_gio ? ', có giờ học' : ''}, ${x.so_anh} ảnh" style="margin:1px;${x.tuan_id === st.tuan ? 'outline:2px solid var(--pri)' : ''}">T${x.so_tuan}</span>`).join('') || '<span class="muted small">chưa nhập</span>';
    const theo = new Map(ds.map((b) => [b.lop_id, b]));
    const truc = laTruc(tuanDs);
    const lops = vt === 'gvcn' && !truc ? S.lops.filter((l) => l.id === S.user.lop_id) : S.lops;
    root.querySelector('#tdDs').textContent = vt === 'gvcn' && !truc ? 'Báo cáo học tập của lớp em' : truc ? `Báo cáo học tập các lớp — lớp ${S.user.lop_id} trực tuần, bấm Đối chiếu & duyệt` : 'Báo cáo học tập các lớp';
    const ktHtml = (b) => (!b ? '' : b.kt_ket_qua === 'dung' ? `<span class="pill ok" title="${esc(b.kt_boi)} · ${esc(b.kt_luc || '')}">✓ Khớp</span>` : b.kt_ket_qua === 'sai' ? `<span class="pill bad" title="${esc(b.kt_ghi_chu)} — ${esc(b.kt_boi)}">⚠ Sai sót</span>` : b.trang_thai === 'cho_duyet' ? '<span class="muted small">chưa kiểm tra</span>' : '');
    const dem = (k) => ds.filter((b) => b.trang_thai === k).length;
    const choDuyetDuoc = ds.filter((b) => b.trang_thai === 'cho_duyet' && duyetDuoc(tuanDs, b.lop_id));
    root.querySelector('#ds').innerHTML = `${vt !== 'gvcn' || truc ? `<div class="row small" style="margin-bottom:8px">${pill(`Chờ duyệt: ${dem('cho_duyet')}`, 'warn')} ${pill(`Đã duyệt: ${dem('da_duyet')}`, 'ok')} ${pill(`Trả lại: ${dem('tra_lai')}`, 'bad')} ${pill(`Chưa gửi: ${lops.length - dem('cho_duyet') - dem('da_duyet') - dem('tra_lai')}`, 'gray')} ${choDuyetDuoc.length ? `<button class="btn ok" id="duyetTatCa" type="button" style="margin-left:auto">✅ Duyệt cùng lúc ${choDuyetDuoc.length} lớp chờ duyệt</button>` : ''}</div>` : ''}
      ${csTruc ? '' : '<div class="hint" style="margin-bottom:6px">Cột <b>Đã nhập tuần</b>: các tuần lớp đã nhập số liệu (T1, T2…) — xanh: đã duyệt · vàng: chờ duyệt · đỏ: trả lại · xám: đang soạn. Ô viền xanh là tuần đang xem. Cột <b>Lớp trực KT</b>: kết quả lớp trực tuần kiểm tra so với ảnh sổ đầu bài.</div>'}
      ${bang([{ t: 'Lớp', k: (l) => `<b>${esc(l.ten)}</b>` }, { t: 'Trạng thái', k: (l) => { const b = theo.get(l.id); return b ? pill(TT[b.trang_thai][0], TT[b.trang_thai][1]) : '<span class="muted small">Chưa có</span>'; } },
        { t: 'Cán sự', k: (l) => esc(theo.get(l.id)?.hs_ma || '') }, { t: 'Số dòng', k: (l) => theo.get(l.id)?.so_dong ?? '', num: true },
        { t: 'Giờ học', k: (l) => (theo.get(l.id) ? (theo.get(l.id).co_gio ? '✓' : '—') : '') }, { t: 'Ảnh', k: (l) => theo.get(l.id)?.so_anh ?? '', num: true },
        { t: 'Gửi lúc', k: (l) => esc(theo.get(l.id)?.gui_luc || '') },
        { t: 'Lớp trực KT', k: (l) => ktHtml(theo.get(l.id)) },
        ...(csTruc ? [] : [{ t: 'Đã nhập tuần', k: daNhap },
          { t: 'Phiếu', k: (l) => `<button class="btn sm ghost" data-phieu="${esc(l.id)}" title="Phiếu thống kê giờ học chính thức của tuần">Phiếu</button>` }]),
        { t: '', k: (l) => { const b = theo.get(l.id); if (!b) return ''; const nut = b.trang_thai === 'cho_duyet' && duyetDuoc(tuanDs, l.id) ? 'Đối chiếu & duyệt' : 'Xem'; return `<button class="btn sm ${nut === 'Xem' ? 'sec' : ''}" data-mo="${b.id}">${nut}</button>`; } }],
      [...lops].sort((a, b) => ((theo.get(a.id)?.trang_thai === 'cho_duyet' ? 0 : 1) - (theo.get(b.id)?.trang_thai === 'cho_duyet' ? 0 : 1))), { trong: 'Chưa có lớp nào.' })}`;
    root.querySelectorAll('[data-mo]').forEach((b) => b.addEventListener('click', () => moChiTiet(Number(b.dataset.mo))));
    root.querySelector('#duyetTatCa')?.addEventListener('click', async (e) => {
      const chuaKt = choDuyetDuoc.filter((b) => !b.kt_ket_qua).length; const sai = choDuyetDuoc.filter((b) => b.kt_ket_qua === 'sai').length;
      const ok = await xacNhan(`Duyệt cùng lúc ${choDuyetDuoc.length} lớp chờ duyệt của tuần ${tuanDs?.so_tuan}? Máy ghi số liệu của từng lớp vào điểm thi đua như khi bấm Duyệt riêng (tự bỏ phần trùng, ghi cả bảng giờ học nếu có).${sai ? ` ${sai} lớp bị lớp trực báo sai sót sẽ được BỎ QUA để sếp duyệt riêng.` : ''}${chuaKt ? ` Lưu ý: ${chuaKt} lớp chưa có kết quả kiểm tra của lớp trực.` : ''}`, 'Duyệt tất cả');
      if (!ok) return;
      const r = await lam(e.target, () => post('/bao-cao-lop/duyet-hang-loat', { tuan_id: st.tuan }));
      if (!r) return;
      toast(`Đã duyệt ${r.da_duyet.length}/${r.tong} lớp${r.bo_qua.length ? `, bỏ qua ${r.bo_qua.length} lớp` : ''}`, r.bo_qua.length ? 'warn' : 'ok');
      if (r.hs_moi.length) toast(`Đã thêm mã học sinh mới: ${r.hs_moi.join(', ')}`, 'ok');
      await taiDs();
      if (r.bo_qua.length) root.querySelector('#ds').insertAdjacentHTML('afterbegin', `<div class="note warn small"><b>Chưa duyệt ${r.bo_qua.length} lớp:</b> ${r.bo_qua.map((b) => `${esc(b.lop_id)} (${esc(b.ly_do)})`).join('; ')}</div>`);
    });
    root.querySelectorAll('[data-phieu]').forEach((b) => b.addEventListener('click', async () => {
      const p = await lam(b, () => get(`/phieu-hoc-tap?tuan_id=${st.tuan}&lop_id=${encodeURIComponent(b.dataset.phieu)}`));
      if (!p) return;
      const nb = p.bao_cao && p.bao_cao !== 'da_duyet' ? `<div class="note warn small">Báo cáo lớp tự nhập tuần này đang ở trạng thái "${esc(TT[p.bao_cao][0])}": phiếu dưới đây <b>chưa gồm</b> số liệu của báo cáo đó.</div>` : '';
      hopThoai(`<h3 style="margin-top:0">Phiếu thống kê giờ học chính thức — lớp ${esc(p.lop)}, tuần ${p.tuan.so_tuan}</h3>${nb}<div style="overflow:auto;max-height:70vh;background:#fff;padding:10px">${vePhieu(p)}</div>
        <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn sec" id="inPh">In phiếu</button><button class="btn ghost" data-dong="no">Đóng</button></div>`, { rong: true, onMo: (m) => m.querySelector('#inPh').addEventListener('click', () => inPhieu(p)) });
    }));
  }

  // ---------- Chi tiết: ảnh bên trái, số liệu bên phải
  async function moChiTiet(id, suaSD = false) {
    const ct = root.querySelector('#ct');
    const bc = await get(`/bao-cao-lop/${id}`);
    const dsHs = bc.ds_hs || []; // máy chủ gửi kèm mã HS của lớp (lớp trực chỉ thấy mã, không thấy tên)
    const kiemTra = laTruc(bc.tuan) && bc.lop_id !== S.user.lop_id && bc.trang_thai === 'cho_duyet'; // lớp trực ghi kết quả đối chiếu (không bắt buộc) rồi duyệt
    const nhomCot = [COT_TICH, cotNeNepTru(S.loi), cotViecTot(S.loi)];
    const chia = chiaDong(bc.dong, nhomCot);
    const loi = loiTuNhap();
    const bchBc = duyetDuoc(bc.tuan, bc.lop_id); // được duyệt báo cáo này
    const daDuyet = bc.trang_thai === 'da_duyet'; const coQuyenSD = !!S.user.quyen?.sua_sau_duyet; // 1.37.0: sửa sau duyệt — chỉ BCH Đoàn trường và admin
    suaSD = suaSD && daDuyet && coQuyenSD;
    const sua = (bchBc && !daDuyet) || suaSD;
    const tenLoi = (ma) => S.loi.find((l) => l.ma === ma)?.ten || ma;
    const khac = bc.hien_co.filter((g) => g.bao_cao_id !== bc.id);
    // Dòng theo lớp: việc tốt → 2c, lỗi → 2d (sếp chốt 06/11/2026)
    const laCong = (ma) => !!S.loi.find((l) => l.ma === ma)?.nhom.endsWith('_cong');
    const khacCong = chia.khac.filter((x) => laCong(x.ma_loi)); const khacTru = chia.khac.filter((x) => !laCong(x.ma_loi));
    const maCong = new Set(khacCong.map((x) => x.ma_loi)); const maTru = new Set(khacTru.map((x) => x.ma_loi));
    // Bỏ "việc tốt tính cho cả lớp" (sếp chốt 06/11/2026). Dòng cũ (nếu có) giữ nguyên khi lưu/duyệt, không hiện.
    const loiVtLop = [];
    const loiLop = loi.filter((l) => (!l.nhom.endsWith('_cong') && l.don_vi !== 'hs') || maTru.has(l.ma));
    const dsChu = (ds) => `<ul>${ds.map((d) => `<li>${moTaDong(d, S.loi, bc.lop_id)}</li>`).join('') || '<li class="muted">Không có dòng nào</li>'}</ul>`;
    const coNnCu = chia.nhom[1].length + chia.nhom[2].length + chia.khac.length > 0;
    const h3 = (so, t) => `<div class="row between" style="align-items:center;margin-top:16px"><h3 style="margin:0">${so}. ${t}</h3>${sua && !suaSD ? `<button type="button" class="btn sec sm" data-luu="${so}" title="Lưu phần đã sửa (chưa duyệt, chưa tính điểm)">💾 Lưu mục ${so}</button>` : ''}</div>`;
    ct.innerHTML = `<div class="card"><div class="row between"><h2 style="margin:0">Lớp ${esc(bc.lop_id)} · Tuần ${bc.tuan.so_tuan} ${pill(TT[bc.trang_thai][0], TT[bc.trang_thai][1])}</h2><button class="btn ghost sm" id="dongCt">Đóng</button></div>
      <p class="small muted">Cán sự <span class="code">${esc(bc.hs_ma)}</span> · sửa lúc ${esc(bc.sua_luc)}${bc.gui_luc ? ' · gửi lúc ' + esc(bc.gui_luc) : ''}${bc.duyet_luc ? ' · duyệt lúc ' + esc(bc.duyet_luc) : ''}</p>
      ${suaSD ? '<div class="note warn small"><b>Đang sửa báo cáo ĐÃ DUYỆT.</b> Sửa số liệu bên dưới rồi bấm <b>Lưu chỉnh sửa</b>: điểm thi đua của lớp được cập nhật ngay và việc sửa được ghi vào nhật ký kèm lý do. Bấm <b>Huỷ sửa</b> nếu không muốn đổi.</div>' : ''}
      ${bc.trang_thai === 'tra_lai' ? `<div class="note bad small"><b>Lý do trả lại:</b> ${esc(bc.ly_do)}</div>` : ''}
      ${bc.ghi_chu ? `<div class="note small"><b>Ghi chú của cán sự:</b> ${esc(bc.ghi_chu)}</div>` : ''}
      ${bc.kt_ket_qua ? `<div class="note ${bc.kt_ket_qua === 'dung' ? 'ok' : 'bad'} small">${bc.kt_ket_qua === 'dung' ? '✓ <b>Lớp trực tuần đã kiểm tra: khớp với ảnh sổ đầu bài.</b>' : `⚠ <b>Lớp trực tuần báo sai sót:</b> ${esc(bc.kt_ghi_chu)}`} <span class="muted">(${esc(bc.kt_boi)} · ${esc(bc.kt_luc || '')})</span></div>`
        : bc.trang_thai === 'cho_duyet' && bchBc ? '<div class="note warn small">Chưa có kết quả kiểm tra. Đối chiếu số liệu với ảnh sổ đầu bài rồi bấm <b>Duyệt</b> hoặc <b>Trả lại</b>.</div>' : ''}
      ${kiemTra ? `<div class="card" style="border:2px solid var(--pri);margin:8px 0"><h3 style="margin-top:0">Lớp trực tuần kiểm tra</h3><p class="small">So <b>từng ngày</b> trong bảng tích và bảng giờ học bên dưới với <b>ảnh sổ đầu bài</b> bên trái. Khớp thì bấm <b>✓ Khớp với ảnh</b>; thấy chỗ sai thì ghi rõ rồi bấm <b>⚠ Có sai sót</b> (lớp đó sẽ thấy để sửa, BCH Đoàn xem khi duyệt).</p>
        <label for="ktGc">Ghi chú (bắt buộc khi có sai sót)</label><textarea id="ktGc" maxlength="300" placeholder="VD: Ngày 05/11 sổ ghi 2 bạn bỏ giờ (STT 4, 12) nhưng lớp nhập 1.">${esc(bc.kt_ghi_chu || '')}</textarea>
        <div class="row" style="justify-content:flex-end;margin-top:8px">${bc.kt_ket_qua ? '<button class="btn ghost sm" data-kt="">Bỏ kết quả</button>' : ''}<button class="btn bad" data-kt="sai">⚠ Có sai sót</button><button class="btn ok" data-kt="dung">✓ Khớp với ảnh</button></div></div>` : ''}
      <div class="grid" style="align-items:start;grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
        <div style="position:sticky;top:8px;max-height:92vh;overflow:auto"><h3>Ảnh sổ của lớp (${bc.anh.length})</h3>${bc.anh.length ? bc.anh.map((a) => `<img src="/api/bao-cao-lop/anh/${a}${qT()}" alt="Ảnh sổ của lớp" data-xem="${a}" style="width:100%;border:1px solid var(--line);border-radius:10px;cursor:zoom-in;margin-bottom:8px">`).join('') + '<div class="hint">Bấm vào ảnh để phóng to và đối chiếu từng dòng.</div>' : '<div class="note warn small">Báo cáo chưa có ảnh.</div>'}</div>
        <div>${h3('2a', 'Học tập — bảng tích theo ngày')}${sua ? '<div class="hint" style="margin:6px 0">Đối chiếu từng ngày với ảnh sổ; bấm ô để sửa nếu cán sự tích nhầm. Tab <b>Tổng cả tuần</b> để xem gộp. Sửa xong mục nào bấm <b>💾 Lưu mục</b> (chưa duyệt, chưa tính điểm).</div>' : ''}<div id="bt"></div>
          <div ${coNnCu ? '' : 'hidden'}>${coNnCu ? '<div class="note warn small" style="margin-top:12px">Báo cáo này có số liệu <b>nề nếp nhập theo cách cũ</b> (trước 07/11/2026). Từ nay nề nếp do lớp trực tuần nhập.</div>' : ''}
          ${h3('2b', 'Lỗi nề nếp (theo học sinh)')}<div id="bn"></div>
          ${h3('2c', 'Việc làm tốt (theo học sinh)')}<div id="bv"></div>
          ${h3('2d', 'Lỗi tính cho cả lớp')}${sua ? '<div class="hint" style="margin-bottom:6px">Bỏ tick dòng không khớp ảnh hoặc đã có ở số liệu chính thức (bên dưới); sửa trực tiếp nếu cán sự ghi nhầm.</div><div id="bd"></div>' : dsChu(khacTru)}</div>
          ${h3(3, 'Giờ học (sổ đầu bài)')}${sua && bc.anh.length ? '<div id="docGio" style="margin-bottom:8px"></div>' : ''}<div id="gio"></div>
          ${sua ? `<label class="chk"><input type="checkbox" id="ghiGio" ${bc.gio ? 'checked' : ''}> Ghi bảng giờ học này vào số liệu tuần</label>${bc.gio_hien_co ? `<div class="note warn small">Lớp đã có bảng giờ học tuần này (tổng ${bc.gio_hien_co.tong_gio} giờ: T ${bc.gio_hien_co.gio_tot} · K ${bc.gio_hien_co.gio_kha} · Đ ${bc.gio_hien_co.gio_tb} · CĐ ${bc.gio_hien_co.gio_yeu}). Tick ô trên sẽ <b>thay</b> bằng số của cán sự.</div>` : ''}` : ''}
          ${h3(4, 'Phiếu thống kê giờ học theo báo cáo này')}
          <div class="row" style="margin-top:6px"><button class="btn sec sm" id="tinhP">${sua ? 'Tính phiếu theo số liệu đang xem' : 'Xem phiếu'}</button><button class="btn ghost sm" id="inP" disabled>In phiếu</button></div>
          <div class="hint">Phiếu tính từ các dòng còn tick và bảng giờ học ở trên (chưa gồm số liệu chính thức đã có bên dưới). So với phiếu giấy của lớp trong ảnh.</div><div id="phieu"></div>
          <h3>Số liệu chính thức đã có của lớp trong tuần (${khac.length})</h3>
          ${khac.length ? `<ul class="small">${khac.map((g) => `<li>${g.ngay_chua_ro ? 'chưa ghi ngày' : ngayVN(g.ngay)} · ${esc(tenLoi(g.ma_loi))}${g.hs_ma ? ' · ' + esc(g.hs_ma) : ` ×${g.so_luong}`}${g.bao_cao_id ? ' <span class="muted">(từ báo cáo khác)</span>' : ''}</li>`).join('')}</ul>` : '<p class="muted small">Chưa có dòng nào do BCH / lớp trực nhập.</p>'}
          <div class="row" style="justify-content:flex-end;margin-top:14px">
            ${sua && !suaSD ? '<button class="btn bad" id="traLai">Trả lại cho cán sự</button><button class="btn ok" id="duyet">Duyệt & ghi điểm</button>' : ''}
            ${suaSD ? '<button class="btn ghost" id="huySD">Huỷ sửa</button><button class="btn ok" id="luuSD">Lưu chỉnh sửa & cập nhật điểm</button>' : ''}
            ${daDuyet && coQuyenSD && !suaSD ? '<button class="btn pri" id="suaSD" title="Chỉ BCH Đoàn trường và quản trị viên">✏️ Sửa sau duyệt</button>' : ''}
            ${bch && daDuyet && !suaSD ? '<button class="btn sec" id="hoanTac">Hoàn tác duyệt</button>' : ''}</div></div></div></div>`;
    ct.querySelector('#dongCt').addEventListener('click', () => { ct.innerHTML = ''; });
    ct.querySelectorAll('[data-kt]').forEach((b) => b.addEventListener('click', async () => {
      const kq = b.dataset.kt; const gc = ct.querySelector('#ktGc').value;
      if (kq === 'sai' && !gc.trim()) { toast('Ghi rõ chỗ sai vào ô ghi chú trước đã', 'bad'); ct.querySelector('#ktGc').focus(); return; }
      if (await lam(b, () => post(`/bao-cao-lop/${bc.id}/kiem-tra`, { ket_qua: kq, ghi_chu: gc }), kq === 'dung' ? `Đã kiểm tra lớp ${bc.lop_id}: khớp` : kq === 'sai' ? `Đã báo sai sót cho lớp ${bc.lop_id}` : 'Đã bỏ kết quả kiểm tra') !== undefined) { moChiTiet(bc.id); taiDs(); }
    }));
    ct.querySelectorAll('[data-xem]').forEach((i) => i.addEventListener('click', () => xemAnh(i.dataset.xem)));
    const gio = oGio(ct.querySelector('#gio'), bc.gio || {}, { khoa: !sua });
    const docGio = sua && bc.anh.length ? ganDocGio(ct.querySelector('#docGio'), {
      dsAnh: () => bc.anh.map((id) => ({ id, ten: '', loai: bc.anh_loai?.[id] || '' })), anhMacDinh: () => bc.anh_tong_hop,
      urlAnh: (id) => `/api/bao-cao-lop/anh/${id}${qT()}`, dat: (v, nghi) => { gio.dat(v, nghi); const gg = ct.querySelector('#ghiGio'); if (gg) gg.checked = true; ct.querySelector('#tinhP')?.click(); }, soTuan: () => bc.tuan?.so_tuan, // điền xong: tick ghi giờ học khi duyệt + tính lại phiếu
    }) : null;
    if (docGio && !bc.gio) docGio.chay(bc.anh_tong_hop); // báo cáo chưa có giờ học → tự lấy số từ ảnh tổng hợp
    const hsLop = dsHs.filter((h) => h.hoat_dong);
    // Ô trùng: lượt đã có trong số liệu chính thức của tuần (BCH, lớp trực, báo cáo khác) cùng ngày, cùng học sinh, cùng lỗi
    const trung = new Map();
    for (const g of khac) if (g.hs_ma) { const n = Number(String(g.hs_ma).split('-').pop()); if (n) { const kk = `${g.ngay}|${g.ma_loi}|${n}`; trung.set(kk, (trung.get(kk) || 0) + (Number(g.so_luong) || 1)); } }
    const bangs = ['#bt', '#bn', '#bv'].map((id, i) => bangTich(ct.querySelector(id), { tuan: bc.tuan, hs: hsLop, loi, dong: chia.nhom[i], khoa: !sua, cot: nhomCot[i], trung }));
    if (bc.anh.length) ganAnhTheoNgay({ dsAnh: () => bc.anh.map((id) => ({ id, ten: '', loai: bc.anh_loai?.[id] || '' })), anhTongHop: () => bc.anh_tong_hop, goiCat: (id) => post('/bao-cao-lop/cat-sdb', { anh_id: id }), bang: () => bangs[0],
      baoLoai: (id, loai) => { // 1.33.0: máy nhận ra loại ảnh theo nội dung → chọn lại ảnh Tổng hợp
        if (!loai || bc.anh_loai?.[id] === loai) return; (bc.anh_loai ||= {})[id] = loai;
        if (loai === 'tong_hop' && bc.anh_tong_hop !== id) { bc.anh_tong_hop = id; if (docGio) { docGio.lamMoi(); if (!bc.gio) docGio.chay(id); } }
      } }); // 1.29.0: ảnh cắt theo ngày trên bảng tích
    const soTrung = bangs.reduce((t, b) => t + (b.soTrung ? b.soTrung() : 0), 0);
    if (sua && soTrung) ct.querySelector('#bt').insertAdjacentHTML('beforebegin', `<div class="note bad small"><b>${soTrung} ô trùng</b> với số liệu chính thức đã có (BCH / lớp trực đã ghi cùng ngày, cùng học sinh, cùng lỗi) — ô viền đỏ, ghi "đã có". <label class="chk" style="display:inline-flex;margin-left:6px"><input type="checkbox" id="boTrung" checked> Khi duyệt, không ghi lại phần trùng (khuyên dùng)</label></div>`);
    // dòng "khác" (lỗi tính cho cả lớp) trùng ngày + nội dung với số liệu chính thức: bỏ tick sẵn
    const lopTrung = new Set(khac.filter((g) => !g.hs_ma).map((g) => `${g.ngay}|${g.ma_loi}`));
    const bdv = sua && loiVtLop.length ? bangDong(ct.querySelector('#bdv'), { loi: loiVtLop, tuan: bc.tuan, lopId: bc.lop_id, dong: khacCong, coTick: true }) : null;
    const bd = sua ? bangDong(ct.querySelector('#bd'), { loi: loiLop, tuan: bc.tuan, lopId: bc.lop_id, dong: khacTru, coTick: true }) : null;
    if (sua && lopTrung.size) ct.querySelectorAll('#bd tbody tr, #bdv tbody tr').forEach((tr) => { if (lopTrung.has(`${tr.querySelector('.ng').value}|${tr.querySelector('.nd').value}`)) { tr.querySelector('.giu').checked = false; tr.style.outline = '2px solid #d93025'; tr.title = 'Trùng với số liệu chính thức đã có — đã bỏ tick'; } });
    const docDong = () => { const bo = !!ct.querySelector('#boTrung')?.checked; return [...bangs.flatMap((b) => b.doc(bo)), ...(bdv ? bdv.doc() : khacCong), ...(bd ? bd.doc() : khacTru)]; };
    // Lưu giữa chừng: giữ nguyên mọi dòng (kể cả ô trùng, dòng bỏ tick) — chỉ khi Duyệt mới lọc
    const docDongLuu = () => [...bangs.flatMap((b) => b.doc(false)), ...(bdv ? bdv.doc(true) : khacCong), ...(bd ? bd.doc(true) : khacTru)];
    ct.querySelectorAll('[data-luu]').forEach((b) => b.addEventListener('click', async () => {
      const r = await lam(b, () => put(`/bao-cao-lop/${bc.id}`, { dong: docDongLuu(), gio: gio.doc(), muc: b.dataset.luu }), `Đã lưu mục ${b.dataset.luu} (chưa duyệt, chưa tính điểm)`);
      if (r) { b.textContent = `✓ Đã lưu mục ${b.dataset.luu}`; setTimeout(() => { b.textContent = `💾 Lưu mục ${b.dataset.luu}`; }, 2500); taiDs(); }
    }));
    let phieu = null;
    // 1.30.1: phiếu ĐÃ hiện mà sửa số ở mục 2, 3 (gõ ô, máy tự tích, bỏ tick dòng) → tự tính lại, khỏi lệch số (sếp báo 10A10 T1: mục 3 sửa 29 mà phiếu vẫn 28)
    let henTinh = null;
    const tinhLai = () => { if (!phieu) return; clearTimeout(henTinh); henTinh = setTimeout(() => { const n = ct.querySelector('#tinhP'); if (n && !n.disabled) n.click(); }, 700); };
    for (const ev of ['input', 'change']) ct.addEventListener(ev, (e) => { if (e.target.closest('#phieu, [data-tim], #docGio')) return; if (e.target.closest('#gio, #bt, #bn, #bv, #bd, #bdv, [data-dsdong]')) tinhLai(); });
    ct.querySelector('#tinhP').addEventListener('click', async (e) => {
      const r = await lam(e.target, () => post(`/bao-cao-lop/${bc.id}/tam-tinh`, sua ? { dong: docDong(), gio: gio.doc() } : {}));
      if (r) { phieu = r; ct.querySelector('#phieu').innerHTML = `<div style="overflow:auto;background:#fff;padding:10px;border-radius:10px;margin-top:8px">${vePhieu(r)}</div>`; ct.querySelector('#inP').disabled = false; }
    });
    ct.querySelector('#inP').addEventListener('click', () => phieu && inPhieu(phieu));
    ct.querySelector('#duyet')?.addEventListener('click', async (e) => {
      const dong = docDong(); const ghiGio = ct.querySelector('#ghiGio').checked;
      const nhacKt = !bc.kt_ket_qua ? ' Lưu ý: chưa ghi kết quả kiểm tra (khớp / sai sót) cho báo cáo này.' : bc.kt_ket_qua === 'sai' ? ` Lưu ý: lớp trực tuần báo SAI SÓT: "${bc.kt_ghi_chu}".` : '';
      if (!(await xacNhan(`Duyệt và ghi ${dong.length} dòng${ghiGio ? ' + bảng giờ học' : ''} vào điểm thi đua của lớp ${bc.lop_id}?${nhacKt}`, 'Duyệt'))) return;
      const r = await lam(e.target, () => post(`/bao-cao-lop/${bc.id}/duyet`, { dong, ghi_gio: ghiGio, gio: gio.doc() }), 'Đã duyệt và ghi điểm');
      if (r) { if (r.hs_moi.length) toast(`Đã thêm mã học sinh mới: ${r.hs_moi.join(', ')}`, 'ok'); moChiTiet(bc.id); taiDs(); }
    });
    ct.querySelector('#suaSD')?.addEventListener('click', () => moChiTiet(bc.id, true));
    ct.querySelector('#huySD')?.addEventListener('click', () => moChiTiet(bc.id));
    ct.querySelector('#luuSD')?.addEventListener('click', (e) => {
      const dong = docDong(); const ghiGio = ct.querySelector('#ghiGio').checked;
      hopThoai(`<h3 style="margin-top:0">Lưu chỉnh sửa báo cáo đã duyệt · lớp ${esc(bc.lop_id)}</h3><p class="small">Thay các dòng đã ghi bằng <b>${dong.length} dòng</b> đang xem${ghiGio ? ' và cập nhật bảng giờ học' : ''}. Điểm thi đua của lớp đổi ngay.</p>
        <label for="ldSD">Lý do sửa (bắt buộc, lưu vào nhật ký)</label><textarea id="ldSD" maxlength="300" placeholder="VD: Duyệt nhầm ngày 05/11, ảnh sổ ghi 2 bạn đi muộn chứ không phải 3."></textarea>
        <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-dong="no">Huỷ</button><button class="btn ok" id="okSD">Lưu chỉnh sửa</button></div>`, {
        onMo: (m, dongHop) => m.querySelector('#okSD').addEventListener('click', async (ev) => {
          const ly = m.querySelector('#ldSD').value;
          if (!ly.trim()) { toast('Cần ghi lý do sửa', 'bad'); m.querySelector('#ldSD').focus(); return; }
          const r = await lam(ev.target, () => post(`/bao-cao-lop/${bc.id}/sua-sau-duyet`, { dong, ghi_gio: ghiGio, gio: gio.doc(), ly_do: ly }), 'Đã lưu chỉnh sửa và cập nhật điểm');
          if (r) { dongHop(null); if (r.hs_moi.length) toast(`Đã thêm mã học sinh mới: ${r.hs_moi.join(', ')}`, 'ok'); moChiTiet(bc.id); taiDs(); }
        }),
      });
    });
    ct.querySelector('#traLai')?.addEventListener('click', () => hopThoai(`<h3 style="margin-top:0">Trả lại báo cáo lớp ${esc(bc.lop_id)}</h3><label for="ld">Lý do (cán sự sẽ thấy để sửa)</label><textarea id="ld" maxlength="300" placeholder="VD: Ảnh sổ đầu bài mờ; ngày 05/11 sổ ghi 2 bạn đi muộn nhưng em nhập 3."></textarea>
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-dong="no">Huỷ</button><button class="btn bad" id="okTl">Trả lại</button></div>`, {
      onMo: (m, dong) => m.querySelector('#okTl').addEventListener('click', async (e) => {
        if (await lam(e.target, () => post(`/bao-cao-lop/${bc.id}/tra-lai`, { ly_do: m.querySelector('#ld').value }), 'Đã trả lại cho cán sự')) { dong(null); moChiTiet(bc.id); taiDs(); }
      }),
    }));
    ct.querySelector('#hoanTac')?.addEventListener('click', async (e) => {
      if (!(await xacNhan('Hoàn tác: xoá các dòng đã ghi từ báo cáo này và trả bảng giờ học về như trước?', 'Hoàn tác'))) return;
      if (await lam(e.target, () => post(`/bao-cao-lop/${bc.id}/hoan-tac`), 'Đã hoàn tác duyệt')) { moChiTiet(bc.id); taiDs(); }
    });
    ct.scrollIntoView({ behavior: 'smooth' });
  }

  await Promise.all([veCanSu(), taiDs()]);
  try { const mo = JSON.parse(sessionStorage.getItem('moBaoCao') || 'null'); sessionStorage.removeItem('moBaoCao'); if (mo?.id) { if (mo.tuan && root.querySelector('#selT')) { st.tuan = mo.tuan; root.querySelector('#selT').value = String(mo.tuan); await taiDs(); } await moChiTiet(mo.id); } } catch { /* bỏ qua */ }
}
