// ĐỌC ẢNH TRANG SỔ ĐẦU BÀI → TỰ TÍCH BẢNG "HỌC TẬP — TÍCH THEO TỪNG NGÀY" (sếp yêu cầu 07/11/2026).
// 1.28.0: kết quả hiện theo TỪNG DÒNG SỔ (ảnh cắt + bạn + điểm máy đã điền, tô vàng chỗ chưa chắc); sửa bạn / điểm / thêm bạn ngay cạnh ảnh, bảng tích tự đổi.
// - Máy chủ đọc ảnh: MIỄN PHÍ ngay trên máy trường (VietOCR, server/ocr/doc_sdb.py — sếp chọn 07/11/2026); nếu có khoá API thì dùng dịch vụ đọc ảnh,
//   nhận về từng ngày: tên HS nghỉ (có/không phép), tên + điểm kiểm tra, phê bình…
// - Trình duyệt ghép TÊN GỌI với danh sách lớp (có họ tên): đúng một bạn → tích; nhiều bạn cùng tên → KHÔNG tích, hiện lời nhắc
//   "tên trùng, kiểm tra lại" kèm nút tích nhanh cho từng bạn; không thấy tên → nhắc.
// - Quy đổi cột: điểm 10 → Đạt điểm 10; 8 đến dưới 10 → Đạt điểm 8–9; dưới 5 → Điểm kém; 5–7 không tích.
//   Bỏ giờ, phê bình (ghi tên PB), điện thoại, thiếu sách vở, thái độ sai trong KT → cột cùng tên.
//   Vắng có phép / không phép: KHÔNG tích (nghỉ học do lớp trực tuần ghi ở nề nếp), chỉ liệt kê để đối chiếu.
import { esc } from './ui.js';

const boDau = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
const nfc = (s) => String(s || '').normalize('NFC').toLowerCase().trim();
const THU = { 2: 'Thứ Hai', 3: 'Thứ Ba', 4: 'Thứ Tư', 5: 'Thứ Năm', 6: 'Thứ Sáu', 7: 'Thứ Bảy' };
const COT_LOAI = { bo_gio: 'BO_GIO', phe_binh: 'PHE_BINH_SDB', dien_thoai: 'DIEN_THOAI', thieu_sach: 'THIEU_SACH', thai_do_kt: 'THAI_DO_KT' };
const TEN_COT = { BO_GIO: 'Bỏ giờ', PHE_BINH_SDB: 'Ghi tên PB', DIEN_THOAI: 'ĐTDĐ', THIEU_SACH: 'Thiếu sách vở', THAI_DO_KT: 'Thái độ KT', DIEM_KEM: 'Điểm kém', DIEM_10: 'Điểm 10', DIEM_8_9: 'Điểm 8–9' };

/** Cột bảng tích cho một mục đọc được (null = không tích). */
export function cotChoMuc(m) {
  if (m.loai === 'diem') { const d = Number(m.diem); if (d >= 10) return 'DIEM_10'; if (d >= 8) return 'DIEM_8_9'; if (d < 5) return 'DIEM_KEM'; return null; }
  return COT_LOAI[m.loai] || null;
}

/**
 * Ghép tên đọc được với danh sách lớp. hs: [{stt, ma, ho_ten}].
 * → { kieu: 'dung'|'gan_dung'|'trung'|'khong_thay', hs: bạn khớp (nếu một), ung: [các bạn cùng tên] }
 */
export function ghepTen(m, hs) {
  const tu = String(m.ten || '').trim().split(/\s+/); const ten = tu[tu.length - 1];
  const vietTat = boDau((m.viet_tat || tu.slice(0, -1).join('')).replace(/[.\s]/g, ''));
  const tenHs = (h) => String(h.ho_ten || '').trim().split(/\s+/);
  let ung = hs.filter((h) => h.ho_ten && nfc(tenHs(h).at(-1)) === nfc(ten)); let gan = false;
  if (!ung.length) { ung = hs.filter((h) => h.ho_ten && boDau(tenHs(h).at(-1)) === boDau(ten)); gan = ung.length > 0; }
  if (!ung.length) return { kieu: 'khong_thay', ung: [] };
  if (ung.length > 1 && vietTat) {
    const loc = ung.filter((h) => { const dau = tenHs(h).slice(0, -1).map((x) => boDau(x)[0] || '').join(''); return dau.endsWith(vietTat) || dau.startsWith(vietTat) || (vietTat.length === 1 && dau.includes(vietTat)); });
    if (loc.length === 1) return { kieu: gan ? 'gan_dung' : 'dung', hs: loc[0], ung };
    if (loc.length > 1) ung = loc;
  }
  if (ung.length > 1) return { kieu: 'trung', ung };
  return { kieu: gan ? 'gan_dung' : 'dung', hs: ung[0], ung };
}

/** Ngày (yyyy-mm-dd) của "thứ" trong danh sách ngày của bảng. */
const ngayCuaThu = (ngays, thu) => ngays.find((ng) => new Date(ng + 'T00:00:00').getDay() === thu - 1) || null;


const tenGoi = (h) => String(h.ho_ten || '').trim().split(/\s+/).at(-1) || '';

/**
 * Đổi kết quả đọc (nhiều ảnh) thành các DÒNG SOÁT (1.28.0): mỗi dòng sổ có ảnh cắt + các mục (bạn, điểm/cột) máy đã điền sẵn.
 * Mục được tích tự động khi: ghép được đúng một bạn, ngày có trong bảng, và không phải điểm kém do máy trường đọc.
 * → { dong: [{khoa, thu, ngay, anh, chu, muc: [...]}], vang: [...], khac: [...] }
 */
export function apDung(ketQua, bang) {
  const ngays = bang.ngays(); const hs = bang.hocSinh();
  const dong = []; const vang = []; const khac = [];
  const layDong = (kqi, kq, n, m) => {
    const di = Number.isInteger(m?.dong_i) ? m.dong_i : null;
    const khoa = di != null ? `${kqi}-${di}` : `${kqi}-t${n.thu}`;
    let d = dong.find((x) => x.khoa === khoa);
    if (!d) {
      const goc = di != null ? (kq.dong || [])[di] : null;
      d = { khoa, thu: n.thu, ngay: ngayCuaThu(ngays, n.thu), anh: goc?.anh || '', chu: goc?.chu || '', muc: [] };
      dong.push(d);
    }
    return d;
  };
  ketQua.forEach((kq, kqi) => {
    for (const n of kq.ngay || []) for (const m of n.muc) {
      if (m.loai === 'vang_co_phep' || m.loai === 'vang_khong_phep') { vang.push({ thu: n.thu, chu: m.ten, phep: m.loai === 'vang_co_phep' }); continue; }
      const moTa = `${m.viet_tat && !m.ten.includes(' ') ? m.viet_tat + '. ' : ''}${m.ten}${m.loai === 'diem' ? ' ' + String(m.diem).replace('.', ',') : ''}`;
      if (m.loai !== 'diem' && !COT_LOAI[m.loai]) { khac.push({ thu: n.thu, chu: `${moTa}${m.ghi_chu ? ' (' + m.ghi_chu + ')' : ''}` }); continue; }
      const g = ghepTen(m, hs);
      const goiY = [];
      for (const t of [m.ten.split(/\s+/).at(-1), ...(m.ung_vien || [])]) for (const h of hs) if (h.ho_ten && boDau(tenGoi(h)) === boDau(t) && !goiY.includes(h)) goiY.push(h);
      const ma = m.loai === 'diem' ? cotChoMuc(m) : COT_LOAI[m.loai];
      const stt = g.hs ? g.hs.stt : null;
      const kem = kq.nguon === 'may' && ma === 'DIEM_KEM';
      const d = layDong(kqi, kq, n, m);
      d.muc.push({ loai: m.loai, diem: m.loai === 'diem' ? Number(m.diem) : null, maCo: m.loai === 'diem' ? null : ma, stt, goiY,
        chu: moTa, chac: g.kieu === 'dung' && m.chac_chan !== false, trung: g.kieu === 'trung', khongThay: g.kieu === 'khong_thay', kem,
        bat: !!(stt && ma && d.ngay && bang.coCot(ma) && !kem), daTich: null });
    }
    // dòng có chữ số mà máy chưa tách được bạn nào: vẫn hiện ảnh để người nhập thêm tay
    (kq.dong || []).forEach((x, di) => {
      if (!x.anh || dong.some((d) => d.khoa === `${kqi}-${di}`)) return;
      dong.push({ khoa: `${kqi}-${di}`, thu: x.thu, ngay: ngayCuaThu(ngays, x.thu), anh: x.anh, chu: x.chu || '', muc: [] });
    });
  });
  dong.sort((a, b) => a.thu - b.thu);
  return { dong, vang, khac };
}

/** Cột của một mục soát (điểm → cột theo mức). */
const cotCuaMuc = (m) => (m.loai === 'diem' ? (Number.isFinite(m.diem) ? cotChoMuc({ loai: 'diem', diem: m.diem }) : null) : m.maCo);

/** Áp lại một mục vào bảng: gỡ ô đã tích trước đó, tích ô mới nếu đang bật. Trả về ngày cần vẽ lại. */
function apMuc(bang, d, m) {
  if (m.daTich) { bang.them(m.daTich.ngay, m.daTich.ma, m.daTich.stt, -1); m.daTich = null; }
  const ma = cotCuaMuc(m);
  if (m.bat && m.stt && ma && d.ngay && bang.coCot(ma) && bang.them(d.ngay, ma, m.stt, 1)) m.daTich = { ngay: d.ngay, ma, stt: m.stt };
  return d.ngay;
}

/**
 * Gắn khung "Đọc ảnh sổ đầu bài → tích theo ngày" vào el (đặt trên bảng tích).
 * ch: { dsAnh: () => [{id, ten}], anhTongHop: () => id|null, goiDoc: (id) => Promise, bang: () => bảng tích, sauKhiTich?: () => void, tenMuc?: '2' }
 */
export function ganDocSdb(el, ch) {
  el.innerHTML = `<div class="row" style="align-items:center;gap:8px;flex-wrap:wrap"><button type="button" class="btn sec sm" data-doc>📷 Đọc ảnh sổ đầu bài → tự tích theo ngày</button>
    <span data-chon class="small"></span></div><div data-kq style="margin-top:8px"></div>`;
  const kqEl = el.querySelector('[data-kq]'); const nut = el.querySelector('[data-doc]'); const chonEl = el.querySelector('[data-chon]');
  let dsDong = []; // các dòng soát của lần đọc gần nhất (đọc lại thì gỡ các ô đã tích trước, khỏi cộng hai lần)
  const veChon = () => {
    const ds = ch.dsAnh(); const th = ch.anhTongHop();
    chonEl.innerHTML = ds.length ? 'Đọc ảnh: ' + ds.map((a, i) => `<label class="chk" style="display:inline-flex;margin-right:8px"><input type="checkbox" value="${a.id}" ${a.id === th && ds.length > 1 ? '' : 'checked'}> Ảnh ${i + 1}${a.ten ? ' · ' + esc(a.ten) : ''}${a.id === th ? ' (tổng hợp)' : ''}</label>`).join('') : '<span class="muted">Tải ảnh sổ đầu bài ở mục 1 trước.</span>';
    nut.disabled = !ds.length;
  };
  const chay = async ({ tuDong = false } = {}) => {
    const bang = ch.bang(); if (!bang?.them) return;
    const ids = [...chonEl.querySelectorAll('input:checked')].map((i) => Number(i.value)); if (!ids.length) return;
    nut.disabled = true; kqEl.innerHTML = `<div class="muted small">Máy đang đọc ${ids.length} ảnh sổ đầu bài (mỗi ảnh khoảng 30–90 giây; lần đầu máy nạp bộ đọc thêm khoảng 20 giây)…</div>`;
    const ketQua = []; const loi = [];
    for (const id of ids) {
      try { const r = await ch.goiDoc(id); if (!r.bat) { kqEl.innerHTML = tuDong ? '' : '<div class="note warn small">Máy chủ chưa có bộ đọc chữ viết tay (bộ đọc miễn phí VietOCR chưa cài, cũng chưa bật đọc ảnh tự động). Em nhìn ảnh và tích tay vào bảng; quản trị viên xem hướng dẫn cài trong README.</div>'; nut.disabled = false; return; } ketQua.push(r); }
      catch (e) { loi.push(`Ảnh #${id}: ${e.message}`); }
    }
    for (const d of dsDong) for (const m of d.muc) if (m.daTich) { bang.them(m.daTich.ngay, m.daTich.ma, m.daTich.stt, -1); m.daTich = null; }
    const { dong, vang, khac } = apDung(ketQua, bang); dsDong = dong;
    for (const d of dong) for (const m of d.muc) apMuc(bang, d, m);
    const dauTien = dong.flatMap((d) => d.muc).find((m) => m.daTich);
    bang.veLai(dauTien?.daTich.ngay); ch.sauKhiTich?.();
    const hs = bang.hocSinh();
    const may = ketQua.some((r) => r.nguon === 'may');
    const soTich = () => dong.reduce((t, d) => t + d.muc.filter((m) => m.daTich).length, 0);
    const canXem = (d, m) => !m.chac || (!m.daTich && !!d.ngay && !!cotCuaMuc(m));
    const soXem = () => dong.reduce((t, d) => t + d.muc.filter((m) => canXem(d, m)).length, 0);
    const chonHs = (m) => {
      const goi = m.goiY.length ? `<optgroup label="Máy gợi ý">${m.goiY.map((h) => `<option value="${h.stt}" ${h.stt === m.stt ? 'selected' : ''}>${h.stt} · ${esc(h.ho_ten)}</option>`).join('')}</optgroup>` : '';
      return `<select data-hs style="max-width:220px"><option value="">— chọn bạn —</option>${goi}<optgroup label="Cả lớp">${hs.map((h) => `<option value="${h.stt}" ${h.stt === m.stt && !m.goiY.includes(h) ? 'selected' : ''}>${h.stt}${h.ho_ten ? ' · ' + esc(h.ho_ten) : ''}</option>`).join('')}</optgroup></select>`;
    };
    const nhan = (d, m) => {
      const ma = cotCuaMuc(m);
      if (!d.ngay) return '<span class="small" style="color:var(--bad)">ngày này không có trong bảng</span>';
      if (m.daTich) return `<span class="small">→ ${TEN_COT[ma] || ma}${m.chac ? ' ✓' : ' <b style="color:var(--warn)">— máy chưa chắc, so với ảnh</b>'}</span>`;
      if (m.trung && !m.stt) return '<span class="small" style="color:var(--warn)"><b>tên trùng</b> — chọn đúng bạn rồi tick</span>';
      if (m.khongThay && !m.stt) return '<span class="small" style="color:var(--warn)">không thấy tên trong lớp — chọn bạn</span>';
      if (m.kem && !m.bat) return '<span class="small" style="color:var(--warn)"><b>điểm kém</b>: chữ số dễ nhầm nên chưa tích — đúng thì tick</span>';
      if (m.loai === 'diem' && !ma) return '<span class="small muted">điểm 5–7: không tích</span>';
      return '<span class="small muted">chưa tích</span>';
    };
    const veMuc = (d, m, j) => `<div class="row" data-muc="${j}" style="gap:6px;align-items:center;flex-wrap:wrap;margin:3px 0;padding:3px 6px;border-radius:6px;${canXem(d, m) ? 'background:var(--warn-soft)' : ''}">
        <input type="checkbox" data-bat ${m.bat ? 'checked' : ''} title="Tích vào bảng" style="width:18px;height:18px">
        ${chonHs(m)}
        ${m.loai === 'diem' ? `<label class="small">điểm <input type="number" data-diem min="0" max="10" step="0.5" value="${Number.isFinite(m.diem) ? m.diem : ''}" style="width:64px"></label>` : `<span class="small">${TEN_COT[m.maCo] || ''}</span>`}
        <span data-nhan>${nhan(d, m)}</span>
        <button type="button" class="btn ghost sm" data-xoa title="Bỏ mục này">✕</button></div>`;
    const veDong = (d, i) => `<div data-dong="${i}" style="border-top:1px solid var(--line, #ddd);padding:6px 0">
        <div class="small"><b>${THU[d.thu] || 'Thứ ' + d.thu}</b>${d.chu ? ` · <span class="muted">máy đọc: “${esc(d.chu)}”</span>` : ''}</div>
        ${d.anh ? `<img src="${d.anh}" alt="Dòng sổ đầu bài ${THU[d.thu] || ''}" style="display:block;max-width:100%;margin:4px 0;border:1px solid #ccc;border-radius:4px;background:#fff">` : ''}
        <div data-ds>${d.muc.map((m, j) => veMuc(d, m, j)).join('')}</div>
        <button type="button" class="btn ghost sm" data-them>+ Thêm bạn (máy bỏ sót)</button></div>`;
    const veTong = () => { const t = kqEl.querySelector('[data-tong]'); if (t) t.innerHTML = `✓ Máy đã tích <b>${soTich()}</b> ô từ ${ketQua.length} ảnh · <b>${soXem()}</b> mục tô vàng cần xem lại.`; };
    const vangTxt = vang.length ? `<div class="small muted" style="margin-top:6px">Học sinh vắng đọc được (không tích vào bảng học tập — nghỉ học do lớp trực tuần ghi ở nề nếp): ${Object.entries(vang.reduce((o, v) => { (o[v.thu] ||= []).push(`${esc(v.chu)}${v.phep ? ' (P)' : ' (KP)'}`); return o; }, {})).map(([t, ds]) => `${THU[t]}: ${ds.join(', ')}`).join(' · ')}</div>` : '';
    const khacTxt = khac.length ? `<div class="small" style="margin-top:6px">ℹ Không thuộc cột nào của bảng (em xem có cần ghi không): ${khac.map((x) => `${THU[x.thu]}: “${esc(x.chu)}”`).join(' · ')}</div>` : '';
    kqEl.innerHTML = `<div class="note ${soXem() || loi.length ? 'warn' : 'ok'} small"><div data-tong></div>
      <div style="margin-top:4px">Mỗi dòng dưới đây là <b>ảnh cắt từ sổ</b> kèm phần máy đã điền. Em so từng dòng: sai tên thì chọn lại bạn, sai điểm thì gõ lại điểm, thiếu bạn thì bấm <b>+ Thêm bạn</b> — bảng tích tự đổi theo. Xong bấm <b>💾 Lưu mục ${esc(ch.tenMuc || '2')}</b>.</div>
      ${may ? '<div style="margin-top:4px">📌 Đọc bằng <b>máy của trường</b> (miễn phí, ảnh không gửi ra ngoài): chữ viết tay, nhất là <b>chữ số</b>, máy còn hay nhầm — dòng tô vàng là chỗ máy chưa chắc.</div>' : ''}
      ${loi.map((x) => `<div>⚠ ${esc(x)}</div>`).join('')}
      <div data-dsdong style="margin-top:6px">${dong.length ? dong.map(veDong).join('') : '<div class="muted">Máy không thấy dòng điểm / nhận xét nào trong ảnh đã chọn.</div>'}</div>
      ${khacTxt}${vangTxt}</div>`;
    veTong();
    const capNhat = (i, j) => {
      const d = dong[i]; const m = d.muc[j]; const ng = apMuc(bang, d, m);
      bang.veLai(ng); ch.sauKhiTich?.();
      const o = kqEl.querySelector(`[data-dong="${i}"] [data-muc="${j}"]`);
      if (o) { o.querySelector('[data-nhan]').innerHTML = nhan(d, m); o.style.background = canXem(d, m) ? 'var(--warn-soft)' : ''; o.querySelector('[data-bat]').checked = m.bat; }
      veTong();
    };
    const ganDong = (i) => {
      const box = kqEl.querySelector(`[data-dong="${i}"]`); const d = dong[i];
      box.querySelectorAll('[data-muc]').forEach((o) => {
        const j = Number(o.dataset.muc); const m = d.muc[j];
        o.querySelector('[data-bat]').addEventListener('change', (e) => { m.bat = e.target.checked; m.chac = true; capNhat(i, j); });
        o.querySelector('[data-hs]').addEventListener('change', (e) => { m.stt = e.target.value ? Number(e.target.value) : null; m.bat = !!m.stt; m.chac = true; capNhat(i, j); });
        o.querySelector('[data-diem]')?.addEventListener('change', (e) => { const v = e.target.value === '' ? NaN : Number(e.target.value); m.diem = Number.isFinite(v) ? Math.min(10, Math.max(0, v)) : NaN; m.chac = true; if (m.stt) m.bat = true; capNhat(i, j); });
        o.querySelector('[data-xoa]').addEventListener('click', () => { m.bat = false; apMuc(bang, d, m); d.muc.splice(j, 1); bang.veLai(d.ngay); ch.sauKhiTich?.(); veLaiDong(i); });
      });
      box.querySelector('[data-them]').addEventListener('click', () => {
        d.muc.push({ loai: 'diem', diem: NaN, maCo: null, stt: null, goiY: [], chu: '', chac: true, trung: false, khongThay: false, kem: false, bat: false, daTich: null });
        veLaiDong(i);
      });
    };
    const veLaiDong = (i) => { const box = kqEl.querySelector(`[data-dong="${i}"]`); box.outerHTML = veDong(dong[i], i); ganDong(i); veTong(); };
    dong.forEach((_, i) => ganDong(i));
    nut.disabled = false;
  };
  nut.addEventListener('click', () => chay());
  veChon();
  return { chay, lamMoi: veChon };
}

/**
 * ẢNH THEO NGÀY cho bảng tích mục 2 (sếp yêu cầu 07/11/2026, bản 1.29.0): giống mục 3 cắt ô Tổng hợp,
 * máy cắt phần cột "Tên học sinh nghỉ" + "Kiểm tra, đánh giá" của TỪNG NGÀY trong ảnh sổ đầu bài;
 * bấm tab Thứ Hai thì thấy ảnh Thứ Hai ngay trên bảng, Thứ Ba thấy Thứ Ba… — khỏi kéo thanh trượt xem ảnh lớn.
 * ch: { dsAnh: () => [{id, ten}], anhTongHop: () => id|null, goiCat: (id) => Promise<{bat, ngay:[{thu, anh}]}>, bang: () => bảng tích }
 */
/** Phóng to ảnh cắt ra cả màn hình (bấm ảnh hoặc Esc để đóng) — 1.30.2. */
function phongTo(src, tieuDe) {
  const o = document.createElement('div');
  o.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(10,15,25,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:10px;cursor:zoom-out';
  o.innerHTML = `<div style="color:#fff;font-size:15px;margin-bottom:8px">${esc(tieuDe)} — bấm vào ảnh hoặc nhấn Esc để đóng</div><img src="${src}" alt="${esc(tieuDe)}" style="max-width:100%;max-height:calc(100vh - 60px);width:auto;height:auto;background:#fff;border-radius:6px;box-shadow:0 4px 30px #000">`;
  const dong = () => { o.remove(); document.removeEventListener('keydown', phim); };
  const phim = (e) => { if (e.key === 'Escape') dong(); };
  o.addEventListener('click', dong); document.addEventListener('keydown', phim);
  const img = o.querySelector('img'); img.addEventListener('load', () => { const tl = Math.min((innerWidth - 20) / img.naturalWidth, (innerHeight - 60) / img.naturalHeight); img.style.width = Math.round(img.naturalWidth * tl) + 'px'; });
  document.body.appendChild(o);
}
if (typeof document !== 'undefined') document.addEventListener('click', (e) => { const im = e.target.closest?.('img[data-phongto]'); if (im) phongTo(im.src, im.alt); });

export function ganAnhTheoNgay(ch) {
  let luot = 0;
  const thuCua = (ng) => new Date(ng + 'T00:00:00').getDay() + 1;
  const khung = (noiDung) => `<div class="anh-ngay" style="margin:6px 0 4px;padding:6px;border:1px solid #c9d3e3;border-radius:8px;background:#fff">${noiDung}</div>`;
  const lamMoi = async () => {
    const bang = ch.bang(); if (!bang?.ganAnhNgay) return;
    const ds = ch.dsAnh();
    const ids = ds.filter((a) => a.loai !== 'tong_hop').map((a) => a.id); // 1.33.0: bỏ ảnh máy đã nhận là trang Tổng hợp (theo nội dung); ảnh chưa nhận ra thì cứ cắt, máy chủ sẽ báo loai
    const toi = ++luot;
    if (!ids.length) { bang.ganAnhNgay(null); return; }
    bang.ganAnhNgay(() => khung('<div class="small muted">📷 Máy đang cắt ảnh sổ đầu bài theo từng ngày… (lần đầu khoảng 20–30 giây)</div>'));
    const trang = []; let theoThu = new Map(); let chuaBat = false; const loi = [];
    // 1.32.0: ảnh chụp lẹm mất cột Thứ thì máy không đọc được chữ "Thứ …" (chac = false, chỉ đoán theo thứ tự) → suy theo trang còn lại của tuần:
    // trang kia có Thứ Hai–Tư thì trang này là Thứ Năm–Bảy, và ngược lại. Chưa có trang nào đọc chắc thì giữ như máy đoán.
    const dungThu = () => {
      const biet = trang.filter((t) => t.ngay.length && t.ngay.every((n) => n.chac !== false)).flatMap((t) => t.ngay.map((n) => n.thu));
      theoThu = new Map();
      for (const t of trang) {
        let thus = t.ngay.map((n) => n.thu);
        if (t.ngay.length && t.ngay.every((n) => n.chac === false) && biet.length) { const dau = Math.min(...biet) <= 4 ? 5 : 2; thus = t.ngay.map((_, i) => dau + i); }
        t.ngay.forEach((n, i) => { if (thus[i] >= 2 && thus[i] <= 7) (theoThu.get(thus[i]) || theoThu.set(thus[i], []).get(thus[i])).push({ anh: n.anh, so: t.so }); });
      }
    };
    for (const [i, id] of ids.entries()) {
      try {
        const r = await ch.goiCat(id); if (toi !== luot) return;
        if (!r.bat) { chuaBat = true; break; }
        if (r.loai) ch.baoLoai?.(id, r.loai);
        trang.push({ so: ds.findIndex((a) => a.id === id) + 1, ngay: r.ngay || [] });
        dungThu();
      } catch (e) { loi.push(`Ảnh ${ds.findIndex((a) => a.id === id) + 1}: ${e.message}`); }
      if (i === 0 && toi === luot) bang.ganAnhNgay(veTheo); // có ảnh đầu là hiện luôn
    }
    if (toi !== luot) return;
    if (chuaBat) { bang.ganAnhNgay(null); return; }
    bang.ganAnhNgay(veTheo);
    function veTheo(ng) {
      const thu = thuCua(ng); const cac = theoThu.get(thu) || [];
      if (!cac.length) return khung(`<div class="small muted">📷 Không thấy phần ${THU[thu] || 'ngày này'} trong các ảnh sổ đầu bài đã tải${loi.length ? ' (' + esc(loi.join(' · ')) + ')' : ''} — em xem ảnh ở mục 1.</div>`);
      return khung(cac.map((c) => `<div class="small" style="margin-bottom:3px"><b>📷 ${THU[thu]}</b> — ảnh ${c.so}, cột <i>Tên học sinh nghỉ</i> · <i>Kiểm tra, đánh giá</i> (bấm vào ảnh để phóng to cả màn hình)</div>
        <img src="${c.anh}" alt="Sổ đầu bài ${THU[thu]}" data-phongto style="display:block;width:100%;cursor:zoom-in;border-radius:4px;image-rendering:auto">`).join('<hr style="margin:6px 0">'));
    }
  };
  lamMoi();
  return { lamMoi };
}
