// BẢNG TÍCH THEO NGÀY: cả danh sách lớp × các cột (học tập theo mẫu "Thống kê giờ học" của BCH Đoàn; lỗi nề nếp; việc làm tốt).
// Hiện Thứ Hai – Thứ Bảy (1.31.0: có tuần dạy bù Thứ Bảy; CN chỉ hiện nếu đã có số liệu cũ). Gõ SỐ LƯỢT vào ô của học sinh.
// Lưu thành các dòng { ngay, ma_loi, stt[], so_lan } (mỗi HS trong dòng có so_lan lượt), nên BCH duyệt, phiếu, xếp hạng dùng chung.
import { esc, ngayVN } from './ui.js';

/** Cột học tập (mẫu Thống kê giờ học): [mã, nhãn, 'tru' | 'cong'] */
export const COT_TICH = [
  ['BO_GIO', 'Bỏ giờ', 'tru'], ['PHE_BINH_SDB', 'Ghi tên PB trong SĐB', 'tru'], ['DIEN_THOAI', 'SD ĐTDĐ, máy nghe nhạc', 'tru'], ['THAI_DO_KT', 'Thái độ sai trong KT', 'tru'],
  ['QUY_CHE_THI', 'Thái độ sai trong kì thi chung', 'tru'], ['DIEM_KEM', 'Điểm kém (0–4)', 'tru'], ['THIEU_SACH', 'Thiếu sách, vở, ĐDHT', 'tru'], ['DIEM_10', 'Đạt điểm 10', 'cong'], ['DIEM_8_9', 'Đạt điểm 8–9', 'cong'],
];
const NHAN_NGAN = {
  NGHI_KP: 'Nghỉ học không phép', MUON_KP: 'Đi muộn không phép', MUON_CP: 'Đi muộn có phép', TRANG_PHUC: 'Trang phục, đầu tóc', MU_BH: 'Mũ bảo hiểm sai quy định',
  DI_XE_SAN: 'Đi xe trong sân trường', DANH_NHAU: 'Đánh nhau', THAI_DO: 'Thái độ không đúng với GV, CB-CNV', GIAO_THONG: 'Vi phạm luật giao thông', HUT_THUOC: 'Hút thuốc trong trường',
  PHAP_LUAT_KHAC: 'Vi phạm pháp luật khác', TT_CA_NHAN: 'Mất trật tự khi tập trung', VIEC_TOT: 'Việc làm tốt',
};
const ngan = (l) => NHAN_NGAN[l.ma] || (l.ten.length > 40 ? l.ten.slice(0, 38) + '…' : l.ten);
/** Cột lỗi nề nếp tính cho TỪNG học sinh (lấy theo danh mục điểm trừ; mục mới thêm sẽ tự hiện). */
export const cotNeNepTru = (loi) => loi.filter((l) => l.nhom === 'nenep_tru' && l.don_vi === 'hs' && l.kieu !== 'tu_dong').map((l) => [l.ma, ngan(l), 'tru']);
/** Cột việc làm tốt (điểm cộng nề nếp) tính cho từng học sinh. */
export const cotViecTot = (loi) => loi.filter((l) => l.nhom === 'nenep_cong' && l.don_vi === 'hs' && l.kieu !== 'tu_dong').map((l) => [l.ma, ngan(l), 'cong']);

const boDau = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
/** Hàng có khớp từ khoá tìm không: gõ số = đúng số thứ tự; gõ chữ = mọi từ đều có trong "STT mã họ tên" (không phân biệt dấu). */
const khopTim = (h, q) => {
  q = String(q || '').normalize('NFC').toLowerCase().trim(); if (!q) return true;
  if (/^\d+$/.test(q)) return String(h.stt) === String(Number(q));
  const coDau = boDau(q) !== q.replace(/đ/g, 'd'); // gõ có dấu thì so đúng dấu ("Ánh" ≠ "Anh"), không dấu thì so bỏ dấu
  const chuan = (x) => (coDau ? String(x || '').normalize('NFC').toLowerCase() : boDau(x));
  const tu = chuan(`${h.ma} ${h.ho_ten || ''}`).split(/\s+/);
  return chuan(q).split(/\s+/).every((w) => tu.some((t) => t.startsWith(w))); // mỗi chữ gõ vào khớp ĐẦU một chữ trong họ tên
};
const THU = ['CN', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const sttCuaMa = (ma) => { const m = /-(\d{1,2})$/.exec(ma || ''); return m ? Number(m[1]) : null; };
const ngayCuaTuan = (tuan, coSoLieu = new Set()) => {
  const ds = []; const d = new Date(tuan.tu_ngay + 'T00:00:00'); const het = new Date(tuan.den_ngay + 'T00:00:00');
  while (d <= het && ds.length < 14) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if ((d.getDay() >= 1 && d.getDay() <= 6) || coSoLieu.has(iso)) ds.push(iso); // Thứ Hai – Thứ Bảy (1.31.0: tuần dạy bù có Thứ Bảy)
    d.setDate(d.getDate() + 1);
  }
  return ds;
};
const MAX_LUOT = 50;
const tenThu = (iso) => THU[new Date(iso + 'T00:00:00').getDay()];
const coStt = (d) => Array.isArray(d.stt) && d.stt.length;

/** Chia các dòng theo từng nhóm cột (dòng có STT thuộc nhóm nào thì vào bảng đó); còn lại → khac. */
export function chiaDong(dong = [], nhomCot = []) {
  const bo = nhomCot.map((c) => new Set(c.map(([m]) => m)));
  const out = nhomCot.map(() => []); const khac = [];
  for (const d of dong) { const i = coStt(d) ? bo.findIndex((s) => s.has(d.ma_loi)) : -1; (i >= 0 ? out[i] : khac).push(d); }
  return { nhom: out, khac };
}
/** (giữ tương thích) chỉ tách bảng học tập. */
export const tachDong = (dong = []) => { const r = chiaDong(dong, [COT_TICH]); return { tich: r.nhom[0], khac: r.khac }; };

/**
 * el: nơi vẽ · cot: [[mã, nhãn, 'tru'|'cong']] (mặc định cột học tập) · hs: [{ ma, ho_ten }] · loi: danh mục (lọc cột đang dùng, lấy định mức)
 * dong: dòng đã có của các cột này · khoa: chỉ xem. Trả về { doc(): dong[] }.
 */
export function bangTich(el, { tuan, hs = [], loi = [], dong = [], khoa = false, cot: cotVao = COT_TICH, rong = 'Tuần này chưa nhập ô nào.', trung = new Map() }) {
  // trung: Map `${ngay}|${ma_loi}|${stt}` → số lượt ĐÃ CÓ trong số liệu chính thức (BCH / lớp trực đã ghi) — ô đó tô viền đỏ khi BCH duyệt
  const theoMa = new Map(loi.map((l) => [l.ma, l]));
  const cot = cotVao.filter(([m]) => theoMa.has(m));
  const boCot = new Set(cot.map(([m]) => m));
  const laCuaBang = (d) => boCot.has(d.ma_loi) && coStt(d);
  const ds = hs.map((h) => ({ ...h, stt: sttCuaMa(h.ma) })).filter((h) => h.stt).sort((a, b) => a.stt - b.stt);
  const coTen = ds.some((h) => h.ho_ten);
  const ngays = ngayCuaTuan(tuan, new Set(dong.filter(laCuaBang).map((d) => d.ngay)));
  const homNay = new Date().toISOString().slice(0, 10);
  const st = { ngay: ngays.includes(homNay) ? homNay : ngays[0], tim: '' };
  const so = new Map(); // `${ngay}|${ma_loi}|${stt}` → số lượt
  const k = (ngay, ma, stt) => `${ngay}|${ma}|${stt}`;
  for (const d of dong) if (laCuaBang(d)) for (const n of d.stt) so.set(k(d.ngay, d.ma_loi, n), (so.get(k(d.ngay, d.ma_loi, n)) || 0) + (Number(d.so_lan) || 1));
  const demNgay = (ngay) => { let n = 0; for (const [kk, v] of so) if (kk.startsWith(ngay + '|')) n += v; return n; };
  const tongHs = (stt, ma) => ngays.reduce((t, ng) => t + (so.get(k(ng, ma, stt)) || 0), 0);
  const demTrung = (ng) => { let n = 0; for (const [kk] of so) if (kk.startsWith(ng + '|') && trung.get(kk)) n++; return n; };
  const nhanTab = (ng) => { const n = demNgay(ng); const t = demTrung(ng); return `${tenThu(ng)} ${ngayVN(ng).slice(0, 5)}${n ? ` <span class="pill warn">${n}</span>` : ''}${t ? ` <span class="pill bad" title="Ô trùng với số liệu đã có">trùng ${t}</span>` : ''}`; };
  const dinhMuc = (m) => { const l = theoMa.get(m); if (!l || l.kieu === 'bac') return ''; const d = Number(l.diem) || 0; return d ? `<div class="dm">${l.nhom.endsWith('_cong') ? '+' : '−'}${String(d).replace('.', ',')}đ</div>` : ''; };

  /** Bảng tóm tắt dưới bảng tích (1.39.0): ai đã được tích trong ngày, tích gì, mấy lượt — cập nhật ngay khi gõ. */
  const veTomTat = (ng) => {
    const dong_ = ds.map((h) => ({ h, mucs: cot.map(([m, t, loai]) => ({ t, loai, v: so.get(k(ng, m, h.stt)) || 0 })).filter((x) => x.v) })).filter((x) => x.mucs.length);
    const chip = (x) => `<span class="pill ${x.loai === 'cong' ? 'ok' : 'warn'}" style="margin:1px 3px 1px 0;white-space:normal">${x.loai === 'cong' ? '＋' : '−'} ${esc(x.t)}${x.v > 1 ? ` ×${x.v}` : ''}</span>`;
    return `<h4 style="margin:14px 0 6px">📋 Tổng hợp ${tenThu(ng)}, ${ngayVN(ng)} — <span class="pill warn">${dong_.length}</span> học sinh vừa nhập</h4>
      ${dong_.length ? `<div class="tw" style="overflow:auto"><table class="btich"><thead><tr><th>STT</th><th>${coTen ? 'Họ tên' : 'Mã HS'}</th><th style="max-width:none;text-align:left">Nội dung đã tích</th></tr></thead><tbody>
      ${dong_.map(({ h, mucs }) => `<tr><td>${h.stt}</td><td class="l">${esc(coTen ? (h.ho_ten || h.ma) : h.ma)}</td><td class="l" style="white-space:normal;text-align:left">${mucs.map(chip).join('')}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted small">Ngày này chưa tích ô nào.</p>'}`;
  };

  function ve() {
    const tab = st.ngay;
    el.innerHTML = `<div class="tabs" role="tablist" style="flex-wrap:wrap">${ngays.map((ng) => `<button type="button" class="tab ${ng === tab ? 'on' : ''}" data-ng="${ng}">${nhanTab(ng)}</button>`).join('')}
        <button type="button" class="tab ${tab === 'tong' ? 'on' : ''}" data-ng="tong"><b>Tổng cả tuần</b></button></div>
      ${tab === 'tong' ? veTong() : veNgay(tab)}`;
    el.querySelectorAll('[data-ng]').forEach((b) => b.addEventListener('click', () => { st.ngay = b.dataset.ng; ve(); }));
    const timEl = el.querySelector('[data-tim]');
    const loc = () => {
      let n = 0; const theoStt = new Map(ds.map((h) => [String(h.stt), h]));
      el.querySelectorAll('tr[data-hs]').forEach((tr) => { const ok = khopTim(theoStt.get(tr.dataset.hs) || {}, st.tim); tr.hidden = !ok; if (ok) n++; });
      const kq = el.querySelector('[data-timkq]'); if (kq) kq.innerHTML = st.tim ? (n ? `Thấy <b>${n}</b> bạn — Enter để nhập cho bạn đầu tiên` : '<span style="color:var(--bad)">Không thấy bạn nào</span>') : '';
      const xoa = el.querySelector('[data-xoatim]'); if (xoa) xoa.hidden = !st.tim;
    };
    if (timEl) {
      // Tìm bằng giọng nói (1.38.0): module độc lập, nạp riêng; lỗi/không hỗ trợ thì ô tìm vẫn gõ tay bình thường
      import('./tim-giong-noi.js').then((m) => m.ganGiongNoi(timEl)).catch(() => {});
      timEl.addEventListener('input', () => { st.tim = timEl.value; loc(); });
      timEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { st.tim = ''; timEl.value = ''; loc(); }
        if (e.key === 'Enter') { e.preventDefault(); const o = [...el.querySelectorAll('tr[data-hs]')].find((tr) => !tr.hidden)?.querySelector('input[data-o]'); if (o) o.focus(); }
      });
      el.querySelector('[data-xoatim]').addEventListener('click', () => { st.tim = ''; timEl.value = ''; loc(); timEl.focus(); });
      loc();
    }
    if (tab !== 'tong' && !khoa) el.querySelectorAll('input[data-o]').forEach((o) => {
      o.addEventListener('input', () => {
        const [ma, stt] = o.dataset.o.split('|'); const kk = k(tab, ma, stt);
        let v = Math.round(Number(o.value) || 0); if (v < 0) v = 0; if (v > MAX_LUOT) { v = MAX_LUOT; o.value = v; }
        v ? so.set(kk, v) : so.delete(kk);
        o.parentElement.classList.toggle('co', !!v);
        el.querySelector(`[data-ng="${tab}"]`).innerHTML = nhanTab(tab);
        const tt = el.querySelector('[data-tomtat]'); if (tt) tt.innerHTML = veTomTat(tab);
      });
      o.addEventListener('focus', () => o.select());
      // Enter / mũi tên lên xuống: sang ô cùng cột ở dòng dưới / trên (nhập nhanh theo cột)
      o.addEventListener('keydown', (e) => {
        const buoc = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        if (!buoc) return;
        e.preventDefault();
        const cot_ = [...el.querySelectorAll(`input[data-o^="${o.dataset.o.split('|')[0]}|"]`)].filter((x) => !x.closest('tr').hidden);
        const i = cot_.indexOf(o) + buoc; if (cot_[i]) cot_[i].focus();
      });
    });
  }
  const CSS = `<style>.btich{border-collapse:separate;border-spacing:0;font-size:13px}.btich th,.btich td{border-right:1px solid var(--line,#ccd);border-bottom:1px solid var(--line,#ccd);padding:3px 5px;text-align:center;background:#fff}
    .btich tr>*:first-child{border-left:1px solid var(--line,#ccd)}.btich thead th{border-top:1px solid var(--line,#ccd)}
    .btich th{background:#eef3fb!important;color:#1b2a44!important;font-weight:600;vertical-align:bottom;min-width:58px;max-width:90px;line-height:1.2;white-space:normal!important;font-size:12px}
    .btich th.cong{background:#e4f5e6!important}.btich th .dm{font-weight:normal;color:#b3261e;font-size:11px;margin-top:2px}.btich th.cong .dm{color:#1b7f3b}
    .btich td.o{min-width:48px;height:30px;padding:1px}.btich td.o input{width:44px;height:26px;text-align:center;font-weight:bold;border:1px solid transparent;background:transparent;padding:0;font-size:14px;-moz-appearance:textfield}
    .btich td.o input:focus{border-color:#2a6fdb;background:#fff;outline:none}.btich td.o input::-webkit-inner-spin-button{opacity:.4}
    .btich td.co{background:#ffe08a!important}.btich td.cong.co{background:#bfe8c4!important}.btich td.l{text-align:left;white-space:nowrap}
    .btich td.trung{outline:2px solid #d93025;outline-offset:-2px;position:relative}.btich td.trung .tg{position:absolute;top:0;right:1px;font-size:9px;color:#d93025;font-weight:bold;line-height:1}
    .btich tr:nth-child(even) td:not(.co){background:#fafbfd}.btich tfoot td{font-weight:bold;background:#f2f4f8!important}</style>`;
  const dau = () => `<tr><th>STT</th><th>Mã HS</th>${coTen ? '<th>Họ tên</th>' : ''}${cot.map(([m, t, loai]) => `<th class="${loai === 'cong' ? 'cong' : ''}">${esc(t)}${dinhMuc(m)}</th>`).join('')}</tr>`;
  // Ô tìm tên (1.30.0): lọc hàng theo tên / số thứ tự, giữ khi đổi tab ngày; Enter nhảy vào ô đầu của bạn tìm được
  const oTim = () => `<div class="row" style="gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0"><input type="search" data-tim value="${esc(st.tim)}" placeholder="🔍 Tìm tên học sinh (VD: hanh, hong hanh, 12)" style="max-width:320px;flex:1;min-width:200px" aria-label="Tìm tên học sinh">
    <button type="button" class="btn ghost sm" data-xoatim ${st.tim ? '' : 'hidden'}>✕ Hiện cả lớp</button><span data-timkq class="small muted"></span></div>`;
  const dauDong = (h) => `<td>${h.stt}</td><td class="l code">${esc(h.ma)}</td>${coTen ? `<td class="l">${esc(h.ho_ten || '')}</td>` : ''}`;
  let anhNgay = null; // (ng) → HTML ảnh cắt sổ đầu bài của ngày đó (1.29.0)
  function veNgay(ng) {
    return `${CSS}${anhNgay ? anhNgay(ng) : ''}<div class="hint" style="margin:6px 0">${khoa ? 'Chỉ xem.' : `<b>${tenThu(ng)}, ${ngayVN(ng)}</b>: gõ <b>số lượt</b> vào ô của học sinh (xoá số hoặc gõ 0 là bỏ). Nhấn <b>Enter</b> để xuống bạn tiếp theo cùng cột. Ô có số tô vàng (điểm trừ) hoặc xanh (điểm cộng).`}</div>
      ${oTim()}<div class="tw" style="max-height:70vh;overflow:auto"><table class="btich"><thead>${dau()}</thead><tbody>
      ${ds.map((h) => `<tr data-hs="${h.stt}">${dauDong(h)}${cot.map(([m, , loai]) => { const v = so.get(k(ng, m, h.stt)) || 0; const tg = v && trung.get(k(ng, m, h.stt)); return `<td class="o ${loai === 'cong' ? 'cong' : ''} ${v ? 'co' : ''} ${tg ? 'trung' : ''}" ${tg ? `title="Đã có ${tg} lượt trong số liệu chính thức (BCH / lớp trực ghi)"` : ''}>${tg ? `<span class="tg">đã có ${tg}</span>` : ''}${khoa ? (v || '') : `<input type="number" inputmode="numeric" min="0" max="${MAX_LUOT}" step="1" data-o="${m}|${h.stt}" value="${v || ''}" aria-label="${esc(h.ma)}">`}</td>`; }).join('')}</tr>`).join('')}
      </tbody></table></div>${ds.length ? '' : '<div class="note warn small">Lớp chưa có danh sách học sinh. GVCN nhập danh sách (mã HS) ở mục Học sinh trước.</div>'}<div data-tomtat>${veTomTat(ng)}</div>`;
  }
  function veTong() {
    const coLuot = ds.filter((h) => cot.some(([m]) => tongHs(h.stt, m)));
    const tongCot = (m) => coLuot.reduce((t, h) => t + tongHs(h.stt, m), 0);
    return `${CSS}<div class="hint" style="margin:6px 0">Tổng số lượt của từng học sinh trong cả tuần (chỉ hiện học sinh có lượt).</div>
      ${oTim()}<div class="tw" style="overflow:auto"><table class="btich"><thead>${dau()}</thead><tbody>
      ${coLuot.map((h) => `<tr data-hs="${h.stt}">${dauDong(h)}${cot.map(([m]) => `<td>${tongHs(h.stt, m) || ''}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cot.length + (coTen ? 3 : 2)}" class="muted">${esc(rong)}</td></tr>`}
      </tbody><tfoot><tr><td colspan="${coTen ? 3 : 2}">Tổng số lượt</td>${cot.map(([m]) => `<td>${tongCot(m) || ''}</td>`).join('')}</tr></tfoot></table></div>`;
  }
  if (!cot.length) { el.innerHTML = '<p class="muted small">Danh mục chưa có nội dung nào cho bảng này.</p>'; return { doc: () => [] }; }
  ve();
  return {
    /** Đổi ô thành dòng: mỗi (ngày, nội dung, số lượt k) là một dòng liệt kê các STT có đúng k lượt.
     *  boTrung = true: trừ đi số lượt đã có trong số liệu chính thức (không ghi lại phần trùng). */
    doc(boTrung = false) {
      const out = [];
      for (const ng of ngays) for (const [m] of cot) {
        const theoSo = new Map();
        for (const h of ds) { let v = so.get(k(ng, m, h.stt)) || 0; if (boTrung) v = Math.max(0, v - (trung.get(k(ng, m, h.stt)) || 0)); if (v) (theoSo.get(v) || theoSo.set(v, []).get(v)).push(h.stt); }
        for (const [v, stt] of [...theoSo].sort((a, b) => a[0] - b[0])) out.push({ ngay: ng, ma_loi: m, stt, so_lan: v, so_luong: 1, ghi_chu: '' });
      }
      return out;
    },
    /** Số ô đang trùng với số liệu chính thức. */
    soTrung() { let n = 0; for (const [kk] of so) if (trung.get(kk)) n++; return n; },
    /** Cộng (delta > 0) hoặc bớt (delta < 0) số lượt một ô — dùng khi máy đọc ảnh sổ đầu bài tự tích. Trả về false nếu ngày/cột/HS không có trong bảng. */
    them(ngay, ma, stt, delta = 1) {
      if (khoa || !ngays.includes(ngay) || !boCot.has(ma) || !ds.some((h) => h.stt === stt)) return false;
      const kk = k(ngay, ma, stt); const v = Math.max(0, Math.min(MAX_LUOT, (so.get(kk) || 0) + delta));
      if (v) so.set(kk, v); else so.delete(kk);
      return true;
    },
    /** Gắn hàm cho ảnh cắt sổ đầu bài hiện phía trên bảng của ngày đang xem (null = bỏ). */
    ganAnhNgay(fn) { anhNgay = fn; if (st.ngay !== 'tong') ve(); },
    /** Vẽ lại (sau khi them), mở tab ngày ng nếu có. */
    veLai(ng) { if (ng && ngays.includes(ng)) st.ngay = ng; ve(); },
    ngays: () => ngays.slice(),
    hocSinh: () => ds.map((h) => ({ stt: h.stt, ma: h.ma, ho_ten: h.ho_ten || '' })),
    coCot: (ma) => boCot.has(ma),
  };
}
