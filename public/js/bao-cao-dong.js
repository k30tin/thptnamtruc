// Bảng nhập các dòng lỗi / việc tốt của LỚP TỰ BÁO CÁO: dùng chung cho trang cán sự (học sinh nhập) và trang BCH duyệt (sửa trước khi duyệt).
import { esc, ngayVN } from './ui.js';

const NHOM = [['nenep_tru', 'Nề nếp — điểm trừ'], ['nenep_cong', 'Nề nếp — điểm cộng'], ['hoctap_tru', 'Học tập — điểm trừ'], ['hoctap_cong', 'Học tập — điểm cộng']];
const maHs = (lop, n) => `${lop}-${String(n).padStart(2, '0')}`;
export const phanTichStt = (txt) => String(txt || '').split(/[\s,;.]+/).filter(Boolean).map(Number);
const ngan = (t) => (t.length > 60 ? t.slice(0, 58) + '…' : t);

function oNoiDung(loi, chon) {
  return `<option value="">— Chọn nội dung —</option>${NHOM.filter(([n]) => loi.some((l) => l.nhom === n)).map(([n, t]) => `<optgroup label="${t}">${loi.filter((l) => l.nhom === n).map((l) => `<option value="${l.ma}" ${l.ma === chon ? 'selected' : ''}>${esc(ngan(l.ten))}</option>`).join('')}</optgroup>`).join('')}`;
}

/** Chỉ đọc: một dòng thành chữ để xem lại. */
export function moTaDong(d, loi, lopId) {
  const l = loi.find((x) => x.ma === d.ma_loi);
  const ai = d.stt && d.stt.length ? d.stt.map((n) => maHs(lopId, n)).join(', ') + (d.so_lan > 1 ? ` (mỗi em ${d.so_lan} lượt)` : '') : `${d.so_luong} ${l && l.don_vi === 'hs' ? 'HS' : 'lần'}`;
  return `${ngayVN(d.ngay)} · <b>${esc(l ? l.ten : d.ma_loi)}</b> · ${esc(ai)}${d.ghi_chu ? ` <span class="muted small">(${esc(d.ghi_chu)})</span>` : ''}`;
}

/**
 * Vẽ bảng sửa được. opts: { loi, tuan, lopId, dong, coTick } — coTick: thêm ô tick "Ghi" (BCH bỏ tick dòng trùng / sai).
 * Trả về { doc(): dong[] } để lấy dữ liệu khi lưu.
 */
export function bangDong(el, { loi, tuan, lopId, dong = [], coTick = false }) {
  const ngayMd = (() => { const h = new Date(); const s = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`; return s >= tuan.tu_ngay && s <= tuan.den_ngay ? s : tuan.tu_ngay; })();
  el.innerHTML = `<div class="tw"><table class="table-in"><thead><tr>${coTick ? '<th>Ghi</th>' : ''}<th>Ngày</th><th>Nội dung</th><th>STT học sinh / số lượng</th><th>Ghi chú</th><th></th></tr></thead><tbody></tbody></table></div>
    <div class="row" style="margin-top:8px"><button type="button" class="btn sec sm" data-them>+ Thêm dòng</button><span class="hint">Lỗi của từng bạn: gõ <b>số thứ tự</b> trong danh sách lớp, cách nhau dấu phẩy (VD: 5, 12 → ${esc(maHs(lopId, 5))}, ${esc(maHs(lopId, 12))}). Lỗi tính cho cả lớp: gõ số lần.</span></div>`;
  const tb = el.querySelector('tbody');
  const capNhat = (tr) => {
    const l = loi.find((x) => x.ma === tr.querySelector('.nd').value);
    const theoHs = !l || l.don_vi === 'hs';
    tr.querySelector('.stt').style.display = theoHs ? '' : 'none';
    tr.querySelector('.sl').style.display = theoHs ? 'none' : '';
    tr.querySelector('.ma').textContent = theoHs ? phanTichStt(tr.querySelector('.stt').value).filter((n) => Number.isInteger(n) && n >= 1 && n <= 99).map((n) => maHs(lopId, n)).join(', ') : (l ? 'tính cho cả lớp' : '');
  };
  const them = (d = {}) => {
    tb.insertAdjacentHTML('beforeend', `<tr>${coTick ? '<td><input type="checkbox" class="giu" checked aria-label="Ghi dòng này"></td>' : ''}
      <td><input type="date" class="ng" min="${tuan.tu_ngay}" max="${tuan.den_ngay}" value="${esc(d.ngay || ngayMd)}" style="width:150px"></td>
      <td><select class="nd" style="min-width:220px;max-width:340px">${oNoiDung(loi, d.ma_loi)}</select></td>
      <td><input class="stt" placeholder="VD: 5, 12" value="${esc((d.stt || []).join(', '))}" style="width:130px" autocomplete="off"><input class="sl" type="number" min="1" max="100" value="${esc(d.so_luong || 1)}" style="width:80px"><div class="hint ma"></div></td>
      <td><input class="gc" maxlength="200" value="${esc(d.ghi_chu || '')}" style="min-width:140px"></td>
      <td><button type="button" class="btn sm ghost" data-bo title="Bỏ dòng này">✕</button></td></tr>`);
    const tr = tb.lastElementChild;
    tr.querySelector('.nd').addEventListener('change', () => capNhat(tr));
    tr.querySelector('.stt').addEventListener('input', () => capNhat(tr));
    tr.querySelector('[data-bo]').addEventListener('click', () => tr.remove());
    capNhat(tr);
  };
  dong.forEach(them);
  el.querySelector('[data-them]').addEventListener('click', () => them());
  return {
    /** caDong = true: lấy cả dòng đang bỏ tick (BCH bấm "Lưu" giữa chừng — chưa duyệt thì không bỏ dòng nào). */
    doc(caDong = false) {
      return [...tb.querySelectorAll('tr')].filter((tr) => caDong || !coTick || tr.querySelector('.giu').checked).map((tr) => {
        const l = loi.find((x) => x.ma === tr.querySelector('.nd').value);
        const theoHs = !l || l.don_vi === 'hs';
        return { ngay: tr.querySelector('.ng').value, ma_loi: tr.querySelector('.nd').value, stt: theoHs ? phanTichStt(tr.querySelector('.stt').value) : [], so_luong: theoHs ? 1 : Number(tr.querySelector('.sl').value || 1), ghi_chu: tr.querySelector('.gc').value };
      }).filter((d) => d.ma_loi || d.stt.length);
    },
  };
}

/** Ô nhập bảng giờ học (sổ đầu bài). */
export function oGio(el, g = {}, { khoa = false } = {}) {
  const o = (k, t) => `<div><label>${t}</label><input type="number" min="0" max="80" step="0.5" data-g="${k}" value="${g && g[k] != null ? esc(g[k]) : ''}" ${khoa ? 'disabled' : ''}></div>`;
  el.innerHTML = `<div class="fgrid">${o('tong_gio', 'Tổng số giờ thực học')}${o('gio_tot', 'Giờ Tốt (T)')}${o('gio_kha', 'Giờ Khá (K)')}${o('gio_tb', 'Giờ Đạt (Đ)')}${o('gio_yeu', 'Giờ Chưa đạt (CĐ)')}</div>`;
  return {
    doc: () => { const v = Object.fromEntries([...el.querySelectorAll('[data-g]')].map((i) => [i.dataset.g, i.value === '' ? '' : Number(i.value)])); return v.tong_gio === '' ? null : v; },
    /** Điền số (VD máy đọc từ ảnh sổ đầu bài); giá trị null giữ nguyên ô. nghi[k] = true → tô vàng ô máy chưa chắc (sửa ô là hết vàng). */
    dat: (v, nghi = {}) => {
      for (const i of el.querySelectorAll('[data-g]')) {
        if (i.disabled || !v) continue;
        if (v[i.dataset.g] != null) { i.value = v[i.dataset.g]; i.dispatchEvent(new Event('input', { bubbles: true })); }
        i.style.background = nghi[i.dataset.g] ? '#fff3c4' : ''; i.title = nghi[i.dataset.g] ? 'Máy chưa chắc — em xem lại ảnh' : '';
        i.addEventListener('input', () => { i.style.background = ''; i.title = ''; }, { once: true });
      }
    },
    trong: () => [...el.querySelectorAll('[data-g]')].every((i) => i.value === ''),
  };
}
