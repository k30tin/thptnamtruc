// Bộ công cụ giao diện dùng chung cho mọi module.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Định dạng số kiểu Việt Nam (dấu phẩy thập phân). */
export const so = (n, d = 2) => (n == null || Number.isNaN(Number(n)) ? '—' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: d }));

export const VAI_TRO = { admin: 'Quản trị viên', bgh: 'Ban giám hiệu', bch: 'BCH Đoàn trường', gvcn: 'Giáo viên chủ nhiệm' };

export function toast(msg, loai = '') {
  const root = document.getElementById('toasts');
  const t = document.createElement('div');
  t.className = 'toast ' + loai; t.textContent = msg; root.appendChild(t);
  setTimeout(() => t.remove(), loai === 'bad' ? 7000 : 3800);
}

/** Bọc thao tác bất đồng bộ: báo lỗi thân thiện, khoá nút khi đang chạy để khỏi bấm đúp. */
export async function lam(btn, fn, thanhCong) {
  if (btn) btn.disabled = true;
  try { const r = await fn(); if (thanhCong) toast(thanhCong, 'ok'); return r; }
  catch (e) { toast(e.message, 'bad'); return undefined; }
  finally { if (btn) btn.disabled = false; }
}

export function hopThoai(html, { rong = false, onMo } = {}) {
  const root = document.getElementById('modalRoot');
  return new Promise((resolve) => {
    root.innerHTML = `<div class="modal-bg"><div class="modal ${rong ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
    const bg = root.firstElementChild;
    const dong = (v) => { root.innerHTML = ''; document.removeEventListener('keydown', esc_); resolve(v); };
    const esc_ = (e) => { if (e.key === 'Escape') dong(null); };
    document.addEventListener('keydown', esc_);
    bg.addEventListener('click', (e) => { if (e.target === bg) dong(null); });
    bg.querySelectorAll('[data-dong]').forEach((b) => b.addEventListener('click', () => dong(b.dataset.dong === 'ok' ? true : null)));
    if (onMo) onMo(bg.firstElementChild, dong);
  });
}
/** Xem ảnh to: bấm ảnh nhỏ → hiện khung phóng to (bấm ảnh để thu/phóng, Esc hoặc bấm nền để đóng). Không dùng chung #modalRoot nên không đè hộp xác nhận. */
export function xemAnhTo(url, tieuDe = 'Ảnh') {
  document.getElementById('xemAnhTo')?.remove();
  const bg = document.createElement('div'); bg.id = 'xemAnhTo';
  bg.style.cssText = 'position:fixed;inset:0;background:rgba(10,20,40,.88);z-index:200;display:flex;flex-direction:column;align-items:center;padding:12px;overflow:auto';
  bg.innerHTML = `<div style="display:flex;gap:10px;align-items:center;color:#fff;margin-bottom:8px;position:sticky;top:0"><b>${esc(tieuDe)}</b><span style="opacity:.8;font-size:.85rem">(bấm vào ảnh để phóng to / thu nhỏ)</span><button type="button" class="btn" data-dong-anh>✕ Đóng</button></div><img src="${esc(url)}" alt="${esc(tieuDe)}" style="max-width:100%;max-height:calc(100vh - 70px);object-fit:contain;cursor:zoom-in;background:#fff;border-radius:6px">`;
  const dong = () => { bg.remove(); document.removeEventListener('keydown', phim); };
  const phim = (e) => { if (e.key === 'Escape') dong(); };
  document.addEventListener('keydown', phim);
  const im = bg.querySelector('img'); let to = false;
  im.addEventListener('click', (e) => { e.stopPropagation(); to = !to; im.style.maxWidth = to ? 'none' : '100%'; im.style.maxHeight = to ? 'none' : 'calc(100vh - 70px)'; im.style.cursor = to ? 'zoom-out' : 'zoom-in'; });
  im.addEventListener('error', () => { im.replaceWith(Object.assign(document.createElement('div'), { textContent: 'Không mở được ảnh này. Thử chọn lại tệp.', style: 'color:#fff;padding:20px' })); });
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-dong-anh]')) dong(); });
  document.body.appendChild(bg);
}
export const xacNhan = (cauHoi, nhanOk = 'Đồng ý') => hopThoai(
  `<h3 style="margin-top:0">${esc(cauHoi)}</h3><div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-dong="no">Huỷ</button><button class="btn bad" data-dong="ok">${esc(nhanOk)}</button></div>`);

export function hienKetQuaBiMat(tieuDe, noiDung, csvText, tenFile, luu) {
  return hopThoai(`<h3 style="margin-top:0">${esc(tieuDe)}</h3>${noiDung}
    <div class="note warn small">Thông tin này chỉ hiện <b>một lần</b>. Hãy tải về hoặc in ngay rồi phát cho đúng người.</div>
    <div class="row" style="justify-content:flex-end;margin-top:12px">${csvText ? '<button class="btn" id="mkTai">Tải file Excel (CSV)</button>' : ''}<button class="btn ghost" data-dong="no">Đóng</button></div>`,
  { rong: true, onMo: (m) => { m.querySelector('#mkTai')?.addEventListener('click', () => luu(csvText, tenFile)); } });
}

/** Dựng bảng HTML. cot: [{t: tiêu đề, k: khoá | (r)=>html, num, cls}] */
export function bang(cot, dong, { rong = true, trCls, trong = 'Chưa có dữ liệu.' } = {}) {
  if (!dong.length) return `<p class="muted">${esc(trong)}</p>`;
  const th = cot.map((c) => `<th class="${c.num ? 'num' : ''}">${c.t}</th>`).join('');
  const tr = dong.map((r) => `<tr class="${trCls ? trCls(r) : ''}">${cot.map((c) => {
    const v = typeof c.k === 'function' ? c.k(r) : esc(r[c.k]);
    return `<td class="${c.num ? 'num' : ''} ${c.cls || ''}">${v}</td>`;
  }).join('')}</tr>`).join('');
  return `<div class="tw"><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`;
}

export const hangHtml = (h) => (h == null ? '<span class="muted">—</span>' : `<span class="rank ${h <= 3 ? 'r' + h : ''}">${h}</span>`);
export const pill = (t, loai = '') => `<span class="pill ${loai}">${esc(t)}</span>`;
export const dau = (n) => (n > 0 ? `<span class="pos">+${so(n)}</span>` : n < 0 ? `<span class="neg">${so(n)}</span>` : '0');

export const ngayVN = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
export const homNay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function optionsLop(lops, chon = '', { tatCa = false, theoKhoi = true } = {}) {
  let h = tatCa ? '<option value="">— Chọn lớp —</option>' : '<option value="">— Chọn lớp —</option>';
  if (!theoKhoi) return h + lops.map((l) => `<option value="${l.id}" ${l.id === chon ? 'selected' : ''}>${l.ten}</option>`).join('');
  for (const k of [10, 11, 12]) {
    h += `<optgroup label="Khối ${k}">${lops.filter((l) => l.khoi === k).map((l) => `<option value="${l.id}" ${l.id === chon ? 'selected' : ''}>${l.ten}</option>`).join('')}</optgroup>`;
  }
  return h;
}
export const optionsTuan = (tuans, chon, nhan = (t) => `Tuần ${t.so_tuan} (${ngayVN(t.tu_ngay)} – ${ngayVN(t.den_ngay)})`) =>
  tuans.map((t) => `<option value="${t.id}" ${String(t.id) === String(chon) ? 'selected' : ''}>${nhan(t)}</option>`).join('');

export const tabs = (ds, hienTai) => `<div class="tabs" role="tablist">${ds.map(([k, t]) => `<button class="tab ${k === hienTai ? 'on' : ''}" data-tab="${k}" role="tab" aria-selected="${k === hienTai}">${t}</button>`).join('')}</div>`;

/** Lấy giá trị các ô trong một khung (form). */
export function giaTri(root) {
  const o = {};
  root.querySelectorAll('[name]').forEach((e) => {
    if (e.type === 'checkbox') o[e.name] = e.checked;
    else if (e.type === 'radio') { if (e.checked) o[e.name] = e.value; }
    else o[e.name] = e.value;
  });
  return o;
}

export const ghimLop = {
  lay() { try { return localStorage.getItem('lopCuaEm') || ''; } catch { return ''; } },
  dat(v) { try { v ? localStorage.setItem('lopCuaEm', v) : localStorage.removeItem('lopCuaEm'); } catch { /* bỏ qua */ } },
};
