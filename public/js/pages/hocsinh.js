// HỌC SINH: danh sách theo MÃ, nhập từ Excel (CSV), phát mã tra cứu, cảnh báo cần Phê bình / tự kiểm điểm.
import { get, post, put, del } from '../api.js';
import { S } from '../app.js';
import { esc, lam, toast, hopThoai, xacNhan, hienKetQuaBiMat, optionsLop, tabs, bang, pill, ngayVN } from '../ui.js';
import { luuChuoi, taiVe } from '../api.js';

/** Đọc file văn bản có thể không phải UTF-8 (Excel "CSV Macintosh", "CSV MS-DOS", UTF-16…). Trả {text, ma: bảng mã đã dùng}. */
function docTepVanBan(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xFF && b[1] === 0xFE) return { text: new TextDecoder('utf-16le').decode(b), ma: 'utf-16le' };
  if (b[0] === 0xFE && b[1] === 0xFF) return { text: new TextDecoder('utf-16be').decode(b), ma: 'utf-16be' };
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(b), ma: 'utf-8' }; } catch { /* không phải UTF-8 */ }
  const dau = /^\W*m[aãàáạảâ]\s*(h|s)/i;
  for (const ma of ['macintosh', 'windows-1258', 'windows-1252']) {
    const text = new TextDecoder(ma).decode(b);
    if (dau.test(text.split(/\r\n|\r|\n/)[0].replace(/^﻿/, ''))) return { text, ma };
  }
  return { text: new TextDecoder('windows-1258').decode(b), ma: 'windows-1258' };
}

export async function render(root) {
  const vt = S.user.vai_tro;
  const st = { lop: vt === 'gvcn' ? S.user.lop_id : '', tab: 'ds' };
  const sua = ['admin', 'bch', 'gvcn'].includes(vt);
  root.innerHTML = `<h1>Học sinh</h1>
    <div class="note small"><b>Bảo mật:</b> hệ thống lưu <b>Mã học sinh</b> (ví dụ 10A1-05) và <b>họ tên</b> (nếu GVCN nhập). Họ tên chỉ hiện cho BCH Đoàn, BGH, quản trị, GVCN lớp đó và cán sự nề nếp của chính lớp đó (ở bảng tích, phiếu thống kê). Trang tra cứu của học sinh <b>không hiện họ tên</b>: học sinh tra bằng Mã HS + mã 6 số và chỉ thấy thông tin của mình.</div>
    ${vt === 'gvcn' ? `<p><b>Lớp ${esc(st.lop)}</b></p>` : `<div style="max-width:240px;margin-bottom:12px"><label for="selL">Lớp</label><select id="selL">${optionsLop(S.lops)}</select></div>`}
    <div id="tb"></div><div id="nd"></div>`;
  const nd = root.querySelector('#nd');
  root.querySelector('#selL')?.addEventListener('change', (e) => { st.lop = e.target.value; tai(); });
  const veTabs = () => {
    root.querySelector('#tb').innerHTML = tabs([['ds', 'Danh sách'], ['th', 'Tốt – vi phạm của học sinh'], ['vp', 'Vi phạm theo tuần'], ...(['admin', 'bch'].includes(vt) ? [['tao', 'Tạo mã cả trường']] : []), ...(sua ? [['them', 'Thêm 1 học sinh'], ['nhap', 'Nhập danh sách từ Excel']] : []), ['cb', 'Cảnh báo xử lý vi phạm']], st.tab);
    root.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.tab; veTabs(); tai(); }));
  };
  const tai = () => {
    if (!st.lop && st.tab !== 'tao') { nd.innerHTML = '<p class="muted">Chọn lớp để xem.</p>'; return; }
    return ({ ds: veDs, th: veTongHop, vp: veViPham, tao: veTao, them: veThem, nhap: veNhap, cb: veCanhBao })[st.tab]().catch((e) => { nd.innerHTML = `<div class="note bad">${esc(e.message)}</div>`; });
  };

  async function veDs() {
    const ds = await get(`/hoc-sinh?lop_id=${st.lop}`);
    nd.innerHTML = `<div class="card"><div class="row between" style="flex-wrap:wrap;gap:8px"><h2 style="margin:0">${ds.length} học sinh</h2>${sua && ds.length ? '<button class="btn sec sm" id="capLop">Cấp mã tra cứu cả lớp &amp; tải file in</button>' : ''}</div>
      ${sua && ds.length ? '<p class="small muted">Mã tra cứu (6 số) để học sinh tự xem điểm, vi phạm của mình. Web chỉ lưu dạng mã hoá nên <b>không xem lại được</b>; nếu chưa phát hoặc làm mất file in, bấm nút trên để cấp mã mới cho cả lớp và tải file (mã cũ hết hiệu lực).</p>' : ''}${bang([
      { t: 'Mã HS', k: (h) => `<span class="code">${esc(h.ma)}</span>` },
      { t: 'Họ tên', k: (h) => (h.ho_ten ? esc(h.ho_ten) : '<span class="muted small">chưa có</span>') },
      { t: 'Vi phạm (lần)', k: (h) => (h.so_loi ? `<b>${h.so_loi}</b>` : '—'), num: true },
      { t: 'Trạng thái', k: (h) => (h.hoat_dong ? pill('Đang theo dõi', 'ok') : pill('Ngừng', 'gray')) },
      ...(sua ? [{ t: '', k: (h) => `<button class="btn sm sec" data-ten="${esc(h.ma)}" data-cu="${esc(h.ho_ten || '')}">Sửa tên</button> <button class="btn sm sec" data-pin="${esc(h.ma)}">Cấp lại mã tra cứu</button> <button class="btn sm ghost" data-tt="${esc(h.ma)}" data-v="${h.hoat_dong ? 0 : 1}">${h.hoat_dong ? 'Ngừng theo dõi' : 'Theo dõi lại'}</button> <button class="btn sm bad" data-xoa="${esc(h.ma)}">Chuyển đi / xóa</button>` }] : []),
    ], ds, { trong: 'Lớp này chưa có danh sách. Vào tab "Nhập danh sách từ Excel".' })}</div>`;
    nd.querySelector('#capLop')?.addEventListener('click', async (e) => {
      if (!(await xacNhan(`Cấp mã tra cứu MỚI cho cả lớp ${st.lop}? Mã cũ (nếu đã phát) sẽ không dùng được nữa.`, 'Cấp mã'))) return;
      const r = await lam(e.target, () => post('/hoc-sinh/cap-lai-pin-lop', { lop_id: st.lop }));
      if (r) await hienKetQuaBiMat(`Đã cấp mã tra cứu lớp ${st.lop} (${r.so} học sinh)`, '<p>Tải file về, in và cắt phát cho từng học sinh. File này chỉ tải được <b>một lần</b>.</p>', r.csv, `ma-tra-cuu-${st.lop}.csv`, luuChuoi);
    });
    nd.querySelectorAll('[data-pin]').forEach((b) => b.addEventListener('click', async () => {
      const r = await lam(b, () => post(`/hoc-sinh/${encodeURIComponent(b.dataset.pin)}/cap-lai-pin`));
      if (r) hienKetQuaBiMat('Mã tra cứu mới', `<p>Học sinh <b class="code">${esc(r.ma)}</b>: mã tra cứu mới là <b class="code" style="font-size:1.4rem">${esc(r.pin)}</b></p>`, null, '', luuChuoi);
    }));
    nd.querySelectorAll('[data-xoa]').forEach((b) => b.addEventListener('click', async () => {
      const ma = b.dataset.xoa;
      if (!(await xacNhan(`Xóa học sinh ${ma} khỏi danh sách (chuyển đi)? Điểm thi đua các tuần đã tính vẫn giữ nguyên.`, 'Chuyển đi / xóa'))) return;
      const r = await lam(b, () => del(`/hoc-sinh/${encodeURIComponent(ma)}`));
      if (r) { toast('Đã xóa học sinh khỏi danh sách', 'ok'); tai(); }
    }));
    nd.querySelectorAll('[data-ten]').forEach((b) => b.addEventListener('click', async () => {
      const t = window.prompt(`Họ tên học sinh ${b.dataset.ten}:`, b.dataset.cu);
      if (t === null) return;
      if (await lam(b, () => put(`/hoc-sinh/${encodeURIComponent(b.dataset.ten)}`, { ho_ten: t.trim() }), 'Đã lưu họ tên')) tai();
    }));
    nd.querySelectorAll('[data-tt]').forEach((b) => b.addEventListener('click', async () => { await lam(b, () => put(`/hoc-sinh/${encodeURIComponent(b.dataset.tt)}`, { hoat_dong: Number(b.dataset.v) }), 'Đã cập nhật'); tai(); }));
  }

  // Lịch sử vi phạm của từng học sinh theo tuần (liên kết bằng mã học sinh) + xuất Excel
  async function veViPham() {
    const d = await get(`/hoc-sinh/vi-pham?lop_id=${st.lop}`);
    const kemTen = sua;
    const gom = (h, tuanId) => { const m = new Map(); for (const c of h.chi_tiet.filter((x) => x.tuan_id === tuanId)) m.set(c.ten_ngan, (m.get(c.ten_ngan) || 0) + 1); return [...m]; };
    nd.innerHTML = `<div class="card"><div class="row between" style="flex-wrap:wrap;gap:8px"><h2 style="margin:0">Vi phạm của học sinh lớp ${esc(st.lop)} theo từng tuần</h2>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">${kemTen ? '<label class="chk"><input type="checkbox" id="kemTen"> Kèm họ tên khi xuất</label>' : ''}
        <button class="btn sec sm" id="xTuan">Xuất theo tuần (Excel)</button><button class="btn sec sm" id="xCt">Xuất chi tiết (Excel)</button>
        ${vt !== 'gvcn' ? '<button class="btn sec sm" id="xAll">Xuất cả trường (Excel)</button>' : ''}</div></div>
      <p class="small muted">Dữ liệu lấy từ mục <b>Nhập số liệu tuần</b> khi nhập có gắn <b>STT học sinh</b> (mã lớp-số thứ tự). Bấm vào mã học sinh để xem từng lần vi phạm. Lỗi tính cho cả lớp (trực nhật, vệ sinh…) không gắn với học sinh nên không hiện ở đây.</p>
      ${d.hs.length ? `<div class="tw"><table class="table-in"><thead><tr><th>Mã HS</th>${d.tuans.map((t) => `<th>Tuần ${t.so_tuan}</th>`).join('')}<th>Tổng lần</th><th>Điểm trừ</th></tr></thead><tbody>
      ${d.hs.map((h) => `<tr><td><a href="#" data-ct="${esc(h.ma)}"><span class="code">${esc(h.ma)}</span></a></td>${d.tuans.map((t) => `<td class="small">${gom(h, t.id).map(([k, n]) => esc(k) + (n > 1 ? ` ×${n}` : '')).join('<br>') || '<span class="muted">—</span>'}</td>`).join('')}<td class="num"><b>${h.tong_lan}</b></td><td class="num">${h.tong_diem_tru ? '−' + h.tong_diem_tru : ''}${h.co_muc_bac ? ' <span class="muted small" title="Có lỗi tính theo bậc (ghi tên Sổ đầu bài, thiếu sách vở…), điểm tính chung cả lớp">*</span>' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="muted">Chưa có học sinh nào được ghi lỗi theo mã. Khi nhập số liệu tuần, gõ STT học sinh vào ô nhỏ dưới số lượng.</div>'}</div>`;
    const ten = () => (nd.querySelector('#kemTen')?.checked ? '1' : '0');
    const xuat = (q, f) => lam(null, () => taiVe(`/xuat/hoc-sinh-vi-pham?${q}&kem_ten=${ten()}`, f)).catch((e) => toast(e.message, 'bad'));
    nd.querySelector('#xTuan').addEventListener('click', () => xuat(`lop_id=${st.lop}&kieu=tuan`, `vi-pham-hoc-sinh-${st.lop}-theo-tuan.csv`));
    nd.querySelector('#xCt').addEventListener('click', () => xuat(`lop_id=${st.lop}&kieu=chi-tiet`, `vi-pham-hoc-sinh-${st.lop}-chi-tiet.csv`));
    nd.querySelector('#xAll')?.addEventListener('click', () => xuat('lop_id=tat-ca&kieu=tuan', 'vi-pham-hoc-sinh-ca-truong-theo-tuan.csv'));
    nd.querySelectorAll('[data-ct]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault(); const h = d.hs.find((x) => x.ma === a.dataset.ct);
      hopThoai(`<h3 style="margin-top:0">${esc(h.ma)}</h3>${bang([{ t: 'Tuần', k: 'so_tuan' }, { t: 'Ngày', k: (c) => ngayVN(c.ngay) }, { t: 'Lỗi vi phạm', k: (c) => esc(c.ten) }, { t: 'Điểm trừ', k: (c) => (c.diem_tru == null ? '<span class="muted small">theo bậc</span>' : '−' + c.diem_tru), num: true }], h.chi_tiet, { trong: '' })}
        <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" data-dong="no">Đóng</button></div>`, { rong: true });
    }));
  }

  // 1.46.0 — Tổng hợp ĐIỂM TỐT và VI PHẠM của từng học sinh theo tuần / tháng / học kỳ (GVCN dùng để nhận xét mặt mạnh, mặt yếu)
  const TH = { chia: 'thang', pham: 'nam', loc: 'tat', xep: 'ma' };
  const gomN = (ghi) => { const m = new Map(); for (const g of ghi) m.set(g.ten_ngan, (m.get(g.ten_ngan) || 0) + g.n); return [...m]; };
  const soN = (ghi) => ghi.reduce((a, g) => a + g.n, 0);
  const nhanThang = (k) => `Tháng ${k.slice(5)}/${k.slice(0, 4)}`;
  const trongPham = (g, p) => p === 'nam' || (p === 'hk1' && g.hoc_ky === 1) || (p === 'hk2' && g.hoc_ky === 2) || (p.startsWith('t:') && g.thang === p.slice(2)) || (p.startsWith('w:') && g.so_tuan === Number(p.slice(2)));
  const cotCua = (ghiCaLop, chia) => {
    if (chia === 'nam') return [{ k: 'nam', t: 'Cả năm học', ok: () => true }];
    if (chia === 'hk') return [1, 2].filter((h) => ghiCaLop.some((g) => g.hoc_ky === h)).map((h) => ({ k: h, t: `Học kỳ ${h}`, ok: (g) => g.hoc_ky === h }));
    if (chia === 'tuan') return [...new Set(ghiCaLop.map((g) => g.so_tuan))].sort((a, b) => a - b).map((w) => ({ k: w, t: `Tuần ${w}`, ok: (g) => g.so_tuan === w }));
    return [...new Set(ghiCaLop.map((g) => g.thang))].sort().map((m) => ({ k: m, t: nhanThang(m), ok: (g) => g.thang === m }));
  };
  const chuTach = (ghi) => {
    const tot = gomN(ghi.filter((g) => g.loai === 'tot')); const vp = gomN(ghi.filter((g) => g.loai === 'vp'));
    return { tot, vp, text: [tot.length ? 'Tốt: ' + tot.map(([k, n]) => `${k}${n > 1 ? ' ×' + n : ''}`).join('; ') : '', vp.length ? 'Vi phạm: ' + vp.map(([k, n]) => `${k}${n > 1 ? ' ×' + n : ''}`).join('; ') : ''].filter(Boolean).join(' | ') };
  };
  /** Dùng cho cả bảng một lớp lẫn tệp tải về của cả trường: cùng một cách gom, cùng một số liệu. */
  function csvTongHop(cacLop, { chia, pham, kemTen, chiTiet }) {
    const dong = [];
    if (chiTiet) {
      dong.push(['Lớp', 'Mã HS', ...(kemTen ? ['Họ tên'] : []), 'Học kỳ', 'Tháng', 'Tuần', 'Ngày', 'Loại', 'Mảng', 'Nội dung', 'Số lần']);
      for (const l of cacLop) for (const h of l.hs) for (const g of h.ghi.filter((x) => trongPham(x, pham))) dong.push([l.lop_id, h.ma, ...(kemTen ? [h.ho_ten] : []), g.hoc_ky, g.thang, g.so_tuan, g.ngay, g.loai === 'tot' ? 'Điểm tốt' : 'Vi phạm', g.mang === 'hoc_tap' ? 'Học tập' : 'Nề nếp', g.ten, g.n]);
      return dong;
    }
    const cot = cotCua(cacLop.flatMap((l) => l.hs.flatMap((h) => h.ghi)).filter((g) => trongPham(g, pham)), chia);
    dong.push(['Lớp', 'Mã HS', ...(kemTen ? ['Họ tên'] : []), ...cot.map((c) => c.t), 'Tổng điểm tốt (lần)', 'Tổng vi phạm (lần)']);
    for (const l of cacLop) for (const h of l.hs) {
      const ghi = h.ghi.filter((g) => trongPham(g, pham));
      dong.push([l.lop_id, h.ma, ...(kemTen ? [h.ho_ten] : []), ...cot.map((c) => chuTach(ghi.filter(c.ok)).text), soN(ghi.filter((g) => g.loai === 'tot')), soN(ghi.filter((g) => g.loai === 'vp'))]);
    }
    return dong;
  }
  const taoCsvText = (dong) => '﻿' + dong.map((r) => r.map((c) => { const s = String(c ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n');

  async function veTongHop() {
    const d = await get(`/hoc-sinh/tong-hop?lop_id=${st.lop}`);
    const tatCa = d.hs.flatMap((h) => h.ghi);
    const thangs = [...new Set(tatCa.map((g) => g.thang))].sort(); const tuans = [...new Set(tatCa.map((g) => g.so_tuan))].sort((a, b) => a - b);
    const optPham = `<option value="nam">Cả năm học</option><option value="hk1">Học kỳ 1</option><option value="hk2">Học kỳ 2</option>${thangs.map((m) => `<option value="t:${m}">${nhanThang(m)}</option>`).join('')}${tuans.map((w) => `<option value="w:${w}">Tuần ${w}</option>`).join('')}`;
    nd.innerHTML = `<div class="card"><h2 style="margin:0 0 6px">Điểm tốt và vi phạm của từng học sinh — lớp ${esc(st.lop)}</h2>
      <p class="small muted">Dành cho GVCN xem mỗi em <b>mạnh ở đâu, còn yếu ở đâu</b> về học tập và nề nếp. Chỉ tính số liệu <b>đã được BCH Đoàn duyệt</b> và có <b>gắn mã học sinh</b> (lớp nhập kèm STT). Lỗi tính chung cả lớp không hiện ở đây. Bấm vào mã học sinh để xem từng lần và nhận xét gợi ý.</p>
      <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
        <div><label for="thPham">Phạm vi</label><select id="thPham">${optPham}</select></div>
        <div><label for="thChia">Chia cột theo</label><select id="thChia"><option value="thang">Tháng</option><option value="tuan">Tuần</option><option value="hk">Học kỳ</option><option value="nam">Không chia (tổng)</option></select></div>
        <div><label for="thLoc">Hiện</label><select id="thLoc"><option value="tat">Tất cả học sinh</option><option value="vp">Có vi phạm</option><option value="tot">Có điểm tốt</option></select></div>
        <div><label for="thXep">Sắp xếp</label><select id="thXep"><option value="ma">Theo mã</option><option value="vp">Nhiều vi phạm nhất</option><option value="tot">Nhiều điểm tốt nhất</option></select></div>
        ${sua ? '<label class="chk"><input type="checkbox" id="thTen"> Kèm họ tên khi xuất</label>' : ''}
        <button class="btn sec sm" id="thX1">Xuất bảng (Excel)</button><button class="btn sec sm" id="thX2">Xuất chi tiết từng lần (Excel)</button>${vt !== 'gvcn' ? '<button class="btn sec sm" id="thX3">Xuất cả trường (Excel)</button>' : ''}</div></div>
      <div id="thKq"></div>`;
    for (const [id, k] of [['thPham', 'pham'], ['thChia', 'chia'], ['thLoc', 'loc'], ['thXep', 'xep']]) { const e = nd.querySelector('#' + id); e.value = TH[k]; if (e.value !== TH[k]) { e.value = 'nam'; TH[k] = e.value; } e.addEventListener('change', () => { TH[k] = e.value; ve(); }); }
    const ve = () => {
      const kq = nd.querySelector('#thKq');
      const hs = d.hs.map((h) => { const ghi = h.ghi.filter((g) => trongPham(g, TH.pham)); return { h, ghi, tot: soN(ghi.filter((g) => g.loai === 'tot')), vp: soN(ghi.filter((g) => g.loai === 'vp')) }; });
      const cot = cotCua(hs.flatMap((x) => x.ghi), TH.chia);
      let ds = hs.filter((x) => TH.loc === 'tat' || (TH.loc === 'vp' && x.vp) || (TH.loc === 'tot' && x.tot));
      if (TH.xep === 'vp') ds = ds.sort((a, b) => b.vp - a.vp || a.h.ma.localeCompare(b.h.ma)); else if (TH.xep === 'tot') ds = ds.sort((a, b) => b.tot - a.tot || a.h.ma.localeCompare(b.h.ma));
      const top = gomN(hs.flatMap((x) => x.ghi).filter((g) => g.loai === 'vp')).sort((a, b) => b[1] - a[1]).slice(0, 5);
      const topT = gomN(hs.flatMap((x) => x.ghi).filter((g) => g.loai === 'tot')).sort((a, b) => b[1] - a[1]).slice(0, 5);
      const o = (x) => { const c = chuTach(x); return `${c.tot.map(([k, n]) => `<div style="color:#1b7a3c">✔ ${esc(k)}${n > 1 ? ` ×${n}` : ''}</div>`).join('')}${c.vp.map(([k, n]) => `<div style="color:#b42318">✖ ${esc(k)}${n > 1 ? ` ×${n}` : ''}</div>`).join('')}` || '<span class="muted">—</span>'; };
      kq.innerHTML = `<div class="card"><div class="row" style="gap:16px;flex-wrap:wrap">
          <div><b>${hs.filter((x) => x.vp).length}</b> học sinh có vi phạm · <b>${hs.filter((x) => x.tot).length}</b> học sinh có điểm tốt <span class="muted small">(lớp ${hs.length} học sinh)</span></div>
          <div class="small">Vi phạm hay gặp: ${top.length ? top.map(([k, n]) => `${esc(k)} <b>${n}</b>`).join(' · ') : '<span class="muted">chưa có</span>'}</div>
          <div class="small">Điểm tốt hay gặp: ${topT.length ? topT.map(([k, n]) => `${esc(k)} <b>${n}</b>`).join(' · ') : '<span class="muted">chưa có</span>'}</div></div></div>
        ${ds.length ? `<div class="tw"><table class="table-in"><thead><tr><th>Mã HS</th>${sua ? '<th>Họ tên</th>' : ''}${cot.map((c) => `<th>${esc(c.t)}</th>`).join('')}<th class="num">Tốt (lần)</th><th class="num">Vi phạm (lần)</th></tr></thead><tbody>
        ${ds.map((x) => `<tr><td><a href="#" data-ct="${esc(x.h.ma)}"><span class="code">${esc(x.h.ma)}</span></a></td>${sua ? `<td class="small">${esc(x.h.ho_ten || '')}</td>` : ''}${cot.map((c) => `<td class="small">${o(x.ghi.filter(c.ok))}</td>`).join('')}<td class="num"><b style="color:#1b7a3c">${x.tot || ''}</b></td><td class="num"><b style="color:#b42318">${x.vp || ''}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Không có học sinh nào phù hợp. Nếu chưa có gì: số liệu chỉ hiện sau khi BCH Đoàn duyệt báo cáo lớp và lớp có gõ STT học sinh.</p>'}`;
      kq.querySelectorAll('[data-ct]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); chiTiet(d.hs.find((h) => h.ma === a.dataset.ct)); }));
    };
    const chiTiet = (h) => {
      const ghi = h.ghi.filter((g) => trongPham(g, TH.pham));
      const theoMang = (loai, mang) => gomN(ghi.filter((g) => g.loai === loai && g.mang === mang)).map(([k, n]) => `${esc(k)}${n > 1 ? ` ×${n}` : ''}`).join('; ');
      const tuanCua = (loai, mang) => [...new Set(ghi.filter((g) => g.loai === loai && g.mang === mang).map((g) => g.so_tuan))].sort((a, b) => a - b).join(', ');
      const dong = (nhan, loai, mang, mau) => { const t = theoMang(loai, mang); return t ? `<li style="color:${mau}"><b>${nhan}:</b> ${t} <span class="muted small">(tuần ${tuanCua(loai, mang)})</span></li>` : ''; };
      const tot = dong('Học tập', 'tot', 'hoc_tap', '#1b7a3c') + dong('Nề nếp, việc tốt', 'tot', 'nen_nep', '#1b7a3c');
      const vp = dong('Học tập', 'vp', 'hoc_tap', '#b42318') + dong('Nề nếp', 'vp', 'nen_nep', '#b42318');
      hopThoai(`<h3 style="margin-top:0"><span class="code">${esc(h.ma)}</span>${sua && h.ho_ten ? ' — ' + esc(h.ho_ten) : ''}</h3>
        <div class="note small"><b>Gợi ý để GVCN nhận xét</b> (máy chỉ đếm số lần ghi nhận, GVCN xem lại và quyết định):
          <div style="margin-top:6px"><b>Mặt tích cực</b></div><ul style="margin:4px 0">${tot || '<li class="muted">Chưa có ghi nhận điểm tốt.</li>'}</ul>
          <div><b>Cần nhắc nhở, giúp đỡ</b></div><ul style="margin:4px 0">${vp || '<li class="muted">Chưa có vi phạm được ghi nhận.</li>'}</ul></div>
        ${bang([{ t: 'Tuần', k: 'so_tuan' }, { t: 'Ngày', k: (c) => ngayVN(c.ngay) }, { t: 'Loại', k: (c) => (c.loai === 'tot' ? pill('Điểm tốt', 'ok') : pill('Vi phạm', 'bad')) }, { t: 'Nội dung', k: (c) => esc(c.ten) }, { t: 'Số lần', k: 'n', num: true }], ghi, { trong: 'Chưa có ghi nhận trong phạm vi này.' })}
        <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" data-dong="no">Đóng</button></div>`, { rong: true });
    };
    const tenX = () => !!nd.querySelector('#thTen')?.checked;
    const xuat = async (cacLop, chiTietX, ten) => { luuChuoi(taoCsvText(csvTongHop(cacLop, { chia: TH.chia, pham: TH.pham, kemTen: tenX(), chiTiet: chiTietX })), ten); };
    nd.querySelector('#thX1').addEventListener('click', () => xuat([d], false, `tong-hop-hoc-sinh-${st.lop}.csv`));
    nd.querySelector('#thX2').addEventListener('click', () => xuat([d], true, `chi-tiet-hoc-sinh-${st.lop}.csv`));
    nd.querySelector('#thX3')?.addEventListener('click', (e) => lam(e.target, async () => { const a = await get('/hoc-sinh/tong-hop?lop_id=tat-ca'); await xuat(a.cac_lop, false, 'tong-hop-hoc-sinh-ca-truong.csv'); return true; }));
    ve();
  }

  // Tạo mã cả trường theo sĩ số (admin, BCH) + cấp lại mã cả lớp + gỡ họ tên cũ (admin)
  async function veTao() {
    const hienCo = new Map((await get('/hoc-sinh/thong-ke')).map((x) => [x.lop_id, x.so_hs]));
    const gan = (S.lops || []).map((l) => `${l.id},${hienCo.get(l.id) || ''}`).join('\n');
    nd.innerHTML = `<div class="card"><h2>Tạo mã học sinh cho cả trường theo sĩ số</h2>
      <ol class="small"><li>Mỗi dòng: <b>Mã lớp, Sĩ số</b> (ví dụ <span class="code">11A3,45</span>). Ô bên dưới đã điền sẵn sĩ số hiện có trong hệ thống, chỉ sửa khi sĩ số thay đổi.</li>
      <li>Hệ thống tạo mã <span class="code">11A3-01</span> … <span class="code">11A3-45</span>. Lớp đã có mã thì <b>chỉ bổ sung phần còn thiếu</b>, không đổi mã cũ.</li>
      <li>Tải file Excel về để in, cắt phát mã tra cứu cho học sinh. Muốn web hiện họ tên: điền cột Họ tên rồi nạp lại ở tab <b>Nhập danh sách từ Excel</b> (mã tra cứu giữ nguyên).</li></ol>
      <textarea id="ds" style="min-height:260px" spellcheck="false">${esc(gan)}</textarea>
      <div class="row" style="margin-top:10px"><button class="btn" id="go">Tạo mã</button></div></div>
      <div class="card"><h2>Cấp lại mã tra cứu cho cả lớp</h2>
      <p class="small muted">Dùng khi cần in lại bảng mã. Mã tra cứu cũ của cả lớp sẽ <b>không dùng được nữa</b>.</p>
      <div class="row"><select id="lopRe">${optionsLop(S.lops)}</select><button class="btn sec" id="re">Cấp lại cả lớp</button></div></div>
      ${vt === 'admin' ? `<div class="card"><h2>Gỡ họ tên học sinh cũ khỏi hệ thống</h2>
      <p class="small muted">Xoá hết họ tên đã nhập trước đây. Trước khi xoá, hệ thống đưa file <b>Mã ↔ Họ tên</b> để cất riêng ở máy mình. Lưu ý: các bản sao lưu cũ trong thư mục <span class="code">du-lieu\sao-luu</span> vẫn còn họ tên, cần xoá hoặc cất ra ngoài.</p>
      <button class="btn bad" id="go-ten">Gỡ họ tên…</button></div>` : ''}`;
    nd.querySelector('#go').addEventListener('click', async (e) => {
      const dsl = nd.querySelector('#ds').value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const [lop, n] = l.split(/[,;\t ]+/); return { lop_id: (lop || '').toUpperCase(), si_so: Number(n) }; }).filter((x) => x.lop_id && Number.isInteger(x.si_so) && x.si_so > 0);
      if (!dsl.length) return toast('Chưa có dòng nào có sĩ số. Gõ sĩ số sau dấu phẩy, ví dụ 11A3,45', 'bad');
      const r = await lam(e.target, () => post('/hoc-sinh/tao-theo-si-so', { ds: dsl }));
      if (!r) return;
      await hienKetQuaBiMat(`Đã tạo ${r.so_moi} mã mới cho ${r.tom_tat.length} lớp`,
        bang([{ t: 'Lớp', k: 'lop_id' }, { t: 'Sĩ số yêu cầu', k: 'yeu_cau', num: true }, { t: 'Đã có từ trước', k: 'da_co', num: true }, { t: 'Mới tạo', k: 'them', num: true }, { t: 'Ghi chú', k: (t) => (t.thua ? `<span class="muted small">đang có thừa ${t.thua} mã so với sĩ số</span>` : '') }], r.tom_tat),
        r.so_moi ? r.csv : null, 'ma-tra-cuu-ca-truong.csv', luuChuoi);
    });
    nd.querySelector('#re').addEventListener('click', async (e) => {
      const lop = nd.querySelector('#lopRe').value;
      if (!(await xacNhan(`Cấp lại mã tra cứu cho CẢ LỚP ${lop}? Mã cũ của cả lớp sẽ không dùng được nữa.`, 'Cấp lại'))) return;
      const r = await lam(e.target, () => post('/hoc-sinh/cap-lai-pin-lop', { lop_id: lop }));
      if (r) await hienKetQuaBiMat(`Đã cấp lại mã tra cứu lớp ${lop} (${r.so} học sinh)`, '<p>Tải file để in và phát lại cho học sinh.</p>', r.csv, `ma-tra-cuu-${lop}.csv`, luuChuoi);
    });
    nd.querySelector('#go-ten')?.addEventListener('click', async (e) => {
      const gt = window.prompt('Hệ thống sẽ đưa file Mã ↔ Họ tên để cất, rồi xoá họ tên khỏi web.\nGõ đúng chữ GO TEN để xác nhận:');
      if (gt !== 'GO TEN') return;
      const r = await lam(e.target, () => post('/hoc-sinh/go-ho-ten', { xac_nhan: gt }));
      if (r) await hienKetQuaBiMat(`Đã gỡ họ tên của ${r.so} học sinh`, '<p>Hãy tải file này về và <b>cất riêng ở máy mình</b>, đây là bản duy nhất còn tên thật theo mã.</p>', r.so ? r.csv : null, 'ma-va-ho-ten-CAT-RIENG.csv', luuChuoi);
    });
  }

  async function veThem() {
    nd.innerHTML = `<div class="card"><h2>Thêm học sinh vào lớp ${esc(st.lop)}</h2>
      <p class="small muted">Dùng khi có học sinh chuyển đến giữa năm. Hệ thống tạo <b>mã tra cứu 6 số</b> và chỉ hiện <b>một lần</b>.</p>
      <div class="fgrid"><div><label for="hMa">Mã HS (bắt buộc)</label><input id="hMa" maxlength="30" placeholder="${esc(st.lop)}-45"></div><div><label for="hTen">Họ tên</label><input id="hTen" maxlength="80"></div>
        <div><button class="btn" id="go">Thêm học sinh</button></div></div></div>`;
    nd.querySelector('#go').addEventListener('click', async (e) => {
      const r = await lam(e.target, () => post('/hoc-sinh', { lop_id: st.lop, ma: nd.querySelector('#hMa').value, ho_ten: nd.querySelector('#hTen').value }));
      if (!r) return;
      await hienKetQuaBiMat('Đã thêm học sinh', `<p>Học sinh <b class="code">${esc(r.ma)}</b>: mã tra cứu là <b class="code" style="font-size:1.4rem">${esc(r.pin)}</b></p>`, r.csv, `ma-tra-cuu-${r.ma}.csv`, luuChuoi);
      st.tab = 'ds'; veTabs(); tai();
    });
  }

  async function veNhap() {
    nd.innerHTML = `<div class="card"><h2>Nhập danh sách lớp ${esc(st.lop)}</h2>
      <ol><li>Tải <a href="#" id="mau">file mẫu</a>, mở bằng Excel, điền cột <b>Mã HS</b> và <b>Họ tên</b>. Lớp đã có mã thì nạp lại file có thêm họ tên để bổ sung tên — <b>mã tra cứu cũ giữ nguyên</b>.</li><li>Lưu thành (Excel: Lưu thành → <b>Unicode Text (*.txt)</b>, hoặc CSV UTF-8 nếu có) rồi chọn file bên dưới, hoặc dán trực tiếp vào ô.</li><li>Bấm Nhập. Hệ thống tạo <b>mã tra cứu 6 số</b> cho từng học sinh mới và cho bạn tải bảng mã <b>một lần duy nhất</b> để in, cắt phát.</li></ol>
      <div class="fgrid"><div class="full"><label for="fi">Chọn file (CSV hoặc TXT)</label><input type="file" id="fi" accept=".csv,.txt,text/csv,text/plain"></div>
        <div class="full"><label for="ta">Hoặc dán nội dung</label><textarea id="ta" placeholder="Mã HS,Họ tên&#10;${esc(st.lop)}-01,Nguyễn Văn A&#10;${esc(st.lop)}-02,Trần Thị B"></textarea></div>
        <div class="full" id="xem"></div>
        <div class="full"><button class="btn" id="go" disabled>💾 Lưu danh sách vào lớp ${esc(st.lop)}</button> <span class="small muted" id="goGc">Chọn file hoặc dán nội dung trước, rồi bấm nút này để LƯU vào hệ thống.</span></div></div></div>`;
    nd.querySelector('#mau').addEventListener('click', (e) => { e.preventDefault(); luuChuoi(`﻿Mã HS,Họ tên
${st.lop}-01,
${st.lop}-02,
`, 'mau-danh-sach-lop.csv'); });
    nd.querySelector('#fi').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const { text, ma } = docTepVanBan(await f.arrayBuffer());
        nd.querySelector('#ta').value = text; xem();
        if (ma !== 'utf-8') toast('File không lưu dạng UTF-8 nên em đã tự nhận bảng mã. Nếu họ tên bị dấu "?" thì lưu lại bằng "CSV UTF-8".', 'bad');
        else if (/[A-Za-zÀ-ỹ]\?[A-Za-zÀ-ỹ ]/.test(text)) toast('Họ tên có dấu "?": file đã mất dấu tiếng Việt khi lưu. Hãy lưu lại bằng "CSV UTF-8".', 'bad');
      } catch (er) { toast('Không đọc được file: ' + er.message, 'bad'); }
    });
    // xem trước: đếm số học sinh đọc được, cảnh báo mã không khớp lớp; nút Lưu chỉ sáng khi có dữ liệu
    const xem = () => {
      const dong = nd.querySelector('#ta').value.split(/\r\n|\r|\n/).map((l) => l.split(/\t|;|,/)[0].replace(/^﻿/, '').trim().toUpperCase()).filter((m) => /^[A-Z0-9]{2,6}-\d{1,3}$/.test(m));
      const k = nd.querySelector('#xem'); const nut = nd.querySelector('#go');
      nut.disabled = !dong.length;
      if (!dong.length) { k.innerHTML = nd.querySelector('#ta').value.trim() ? '<div class="note bad small">Chưa thấy mã học sinh nào dạng <b>10A1-01</b>. Kiểm tra lại file.</div>' : ''; return; }
      const lech = dong.filter((m) => !m.startsWith(st.lop + '-'));
      k.innerHTML = `<div class="note small"><b>Đã đọc ${dong.length} học sinh</b> (từ ${esc(dong[0])} đến ${esc(dong[dong.length - 1])}). <b>CHƯA LƯU</b> — bấm nút "Lưu danh sách" bên dưới để ghi vào lớp <b>${esc(st.lop)}</b>.</div>${lech.length ? `<div class="note bad small">⚠ ${lech.length} mã không bắt đầu bằng "${esc(st.lop)}-" (VD ${esc(lech[0])}). Nếu chọn nhầm lớp ở phía trên thì đổi lại lớp trước khi lưu.</div>` : ''}`;
    };
    nd.querySelector('#ta').addEventListener('input', xem);
    nd.querySelector('#go').addEventListener('click', async (e) => {
      const r = await lam(e.target, () => post('/hoc-sinh/nhap-csv', { lop_id: st.lop, csv: nd.querySelector('#ta').value }));
      if (!r) return;
      const moi = r.ket_qua.filter((k) => k.pin).length; const loi = r.ket_qua.filter((k) => k.loi);
      const daCo = r.ket_qua.filter((k) => !k.pin && !k.loi).length;
      await hienKetQuaBiMat(`Đã nhập ${r.ket_qua.length} dòng · ${moi} mã tra cứu mới`,
        `${daCo ? `<div class="note warn small"><b>${daCo} học sinh đã có mã tra cứu từ trước</b> nên web giữ nguyên, không in lại (web chỉ lưu mã dạng mã hoá). Nếu lớp <b>chưa được phát</b> mã tra cứu, vào tab <b>Danh sách</b> → <b>Cấp mã tra cứu cả lớp &amp; tải file in</b>.</div>` : ''}${loi.length ? `<div class="note bad small">${loi.length} dòng lỗi: ${loi.map((k) => `${esc(k.ma)} (${esc(k.loi)})`).join(', ')}</div>` : ''}${bang([{ t: 'Mã HS', k: 'ma' }, { t: 'Họ tên', k: (k) => esc(k.ho_ten || '') }, { t: 'Mã tra cứu', k: (k) => `<span class="code">${esc(k.pin || '—')}</span>` }, { t: 'Ghi chú', k: (k) => esc(k.loi || k.ghi_chu || '') }], r.ket_qua.slice(0, 60))}${r.ket_qua.length > 60 ? '<p class="small muted">… còn nữa, xem đủ trong file tải về.</p>' : ''}`,
        r.csv, `ma-tra-cuu-${st.lop}.csv`, luuChuoi);
      st.tab = 'ds'; veTabs(); tai();
    });
  }

  async function veCanhBao() {
    const d = await get(`/canh-bao-ky-luat?lop_id=${st.lop}`);
    nd.innerHTML = `<div class="note small">Gợi ý theo <b>Quy định xử lý học sinh vi phạm</b> của nhà trường (chỉ 3 biện pháp: Nhắc nhở → Phê bình → Yêu cầu viết bản tự kiểm điểm). Đây chỉ là gợi ý để GVCN xem xét; người có thẩm quyền quyết định. Mẫu bản tự kiểm điểm và phiếu theo dõi khắc phục nằm trong hướng dẫn.</div>
      ${bang([{ t: 'Tháng', k: (x) => `${x.thang.slice(5)}/${x.thang.slice(0, 4)}` }, { t: 'Mã HS', k: (x) => `<span class="code">${esc(x.ma)}</span>` }, { t: 'Vi phạm', k: (x) => esc(x.noi_dung) },
        { t: 'Gợi ý biện pháp', k: (x) => `${x.muc === 3 ? pill('Tự kiểm điểm', 'bad') : pill('Phê bình', 'warn')} ${esc(x.bien_phap)}` }], d, { trong: 'Chưa có học sinh nào chạm ngưỡng cần xử lý. 👍' })}`;
  }

  veTabs(); await tai();
}
