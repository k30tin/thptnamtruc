// LẤY SỐ GIỜ HỌC (MỤC 3) TỪ ẢNH SỔ ĐẦU BÀI — trang có ô "Tổng hợp chung" (ảnh thứ 3, tên kiểu "tuần 1.3", "5.3").
// Máy TỰ ĐIỀN ngay trên trình duyệt, không cần Internet (sếp yêu cầu 07/11/2026):
//   1) Tesseract đọc chữ IN để tìm các dòng "Số tiết dạy: Tuần …/…", "Số tiết xếp loại Tốt/Khá/Đạt/CĐ: …".
//   2) Trên mỗi dòng, tách các nét VIẾT TAY (cao hơn chữ in, bỏ dấu chấm, bỏ đường kẻ khung) bên phải dấu hai chấm.
//   3) Nhận dạng từng chữ số bằng bộ mẫu chữ số viết tay (chu-so-viet-tay.js); dấu "/" ở dòng Tuần nhận theo dáng nét.
//   4) Kiểm tra hợp lý: tổng số tiết không được nhỏ hơn Tốt + Khá + Đạt + CĐ, không lệch quá 10 — sai thì lấy tổng 4 loại và đánh dấu.
// Ô máy chưa chắc được tô vàng để người nhập xem lại. Nếu đã bật "đọc ảnh tự động" (khoá API) thì ưu tiên kết quả đó.
import { esc } from './ui.js';
import { chuanBiAnh, layCongNhan } from './ocr-bang.js';
import { taiMau, nhanDang } from './chu-so-viet-tay.js';

const boDau = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
const KHOA = ['tong_gio', 'gio_tot', 'gio_kha', 'gio_tb', 'gio_yeu'];
const TEN = { tong_gio: 'Tổng', gio_tot: 'Tốt', gio_kha: 'Khá', gio_tb: 'Đạt', gio_yeu: 'CĐ' };

/** Gán nhãn từng dòng in: tuan, tot, kha, dat, cd, vang, thay (dòng đọc sai chữ thì suy theo thứ tự). */
function ganNhan(dong) {
  const ds = dong.slice().sort((a, b) => a.bbox.y0 - b.bbox.y0).map((l) => {
    const t = boDau(l.text);
    const nhan = /thay/.test(t) ? 'thay' : /hoc sinh|vang/.test(t) ? 'vang' : /tot/.test(t) ? 'tot' : /kha/.test(t) ? 'kha' : /dat\b|dat:/.test(t) ? 'dat'
      : /loai c|c[dđ]\s*:/.test(t) ? 'cd' : /tuan|tiet day/.test(t) ? 'tuan' : null;
    return { l, nhan };
  });
  const SAU = { tuan: 'tot', tot: 'kha', kha: 'dat', dat: 'cd', cd: 'vang', vang: 'thay' };
  for (let i = 1; i < ds.length; i++) if (!ds[i].nhan && ds[i - 1].nhan && SAU[ds[i - 1].nhan]) ds[i].nhan = SAU[ds[i - 1].nhan];
  for (let i = ds.length - 2; i >= 0; i--) if (!ds[i].nhan && ds[i + 1].nhan) { const truoc = Object.keys(SAU).find((k) => SAU[k] === ds[i + 1].nhan); if (truoc) ds[i].nhan = truoc; }
  return ds;
}

/** Tách các thành phần liên thông (nét) trong vùng [x0,x1)×[y0,y1) của ảnh xám đã chuẩn bị. */
function tachNet(g, W0, x0, y0, x1, y1) {
  const W = x1 - x0; const H = y1 - y0; const d = g.getContext('2d', { willReadFrequently: true }).getImageData(x0, y0, W, H).data;
  // ngưỡng Otsu trong vùng (giấy sáng / mực tối)
  const hist = new Uint32Array(256); for (let i = 0; i < W * H; i++) hist[d[i * 4]]++;
  let tong = 0; for (let i = 0; i < 256; i++) tong += i * hist[i];
  let wB = 0; let sB = 0; let max = 0; let nguong = 120;
  for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = W * H - wB; if (!wF) break; sB += i * hist[i]; const m = sB / wB - (tong - sB) / wF; const v = wB * wF * m * m; if (v > max) { max = v; nguong = i; } }
  nguong = Math.min(nguong, 150);
  const bin = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) bin[i] = d[i * 4] < nguong ? 1 : 0;
  const nhan = new Int32Array(W * H); const net = [];
  for (let i = 0; i < W * H; i++) {
    if (!bin[i] || nhan[i]) continue;
    const id = net.length + 1; const st = [i]; nhan[i] = id; let mx = 1e9; let my = 1e9; let Mx = -1; let My = -1; let n = 0;
    while (st.length) {
      const p = st.pop(); n++; const x = p % W; const y = (p / W) | 0;
      if (x < mx) mx = x; if (x > Mx) Mx = x; if (y < my) my = y; if (y > My) My = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx; const Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = Y * W + X; if (bin[q] && !nhan[q]) { nhan[q] = id; st.push(q); } }
    }
    net.push({ id, x: mx + x0, y: my + y0, w: Mx - mx + 1, h: My - my + 1, n });
  }
  return { net, nhan, x0, y0, W };
}

/** Vẽ các nét (theo id) trong khung [x0,x1)×[y0,y1) ra canvas nền trắng. */
function veNet(T, ids, x0, y0, x1, y1) {
  const cw = x1 - x0 + 8; const ch = y1 - y0 + 8; const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const cx = c.getContext('2d', { willReadFrequently: true }); const im = cx.createImageData(cw, ch); im.data.fill(255);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (ids.has(T.nhan[(y - T.y0) * T.W + (x - T.x0)])) { const j = ((y - y0 + 4) * cw + (x - x0 + 4)) * 4; im.data[j] = im.data[j + 1] = im.data[j + 2] = 0; }
  cx.putImageData(im, 0, 0); return c;
}

/** Nét là dấu "/": mảnh và nghiêng (phần trên lệch phải so với phần dưới). */
function laGachCheo(T, c, ids) {
  if (c.w / c.h > 0.6) return false;
  let tx = 0; let tn = 0; let bx = 0; let bn = 0; const ba = c.h / 3;
  for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x; x < c.x + c.w; x++) if (ids.has(T.nhan[(y - T.y0) * T.W + (x - T.x0)])) { if (y < c.y + ba) { tx += x; tn++; } else if (y >= c.y + c.h - ba) { bx += x; bn++; } }
  return tn && bn && tx / tn - bx / bn > c.h * 0.22;
}

/** Đọc số viết tay trên một dòng → { so: số|null, tin: 0–1 }. */
function docDong(T, l, LH, PH, mau, phaiTach, boTuan) {
  const xBat = l.bbox.x0 + 0.45 * (T.x0 + T.W - l.bbox.x0);
  const y0 = l.bbox.y0 - 0.3 * LH; const y1 = l.bbox.y1 + 0.05 * LH;
  const cao = T.net.filter((c) => {
    const cy = c.y + c.h / 2;
    return c.x >= xBat && cy >= y0 && cy <= y1 && c.h >= PH * 1.25 && c.h <= LH * 1.6 && c.w <= c.h * 2.2 && !(c.w / c.h < 0.12 && c.h > LH * 1.2);
  }).sort((a, b) => a.x - b.x);
  if (!cao.length) return { so: null, tin: 0 };
  const chu = []; // [{so, tin} | '/']
  for (const c of cao) {
    const manh = T.net.filter((d) => d.x >= c.x - 2 && d.x + d.w <= c.x + c.w + 2 && d.y >= c.y - 4 && d.y + d.h <= c.y + c.h + 4 && d.n > 8);
    const ids = new Set(manh.map((m) => m.id));
    if (phaiTach && laGachCheo(T, c, ids)) { chu.push('/'); continue; }
    const mot = nhanDang(veNet(T, ids, c.x, c.y, c.x + c.w, c.y + c.h), mau);
    if (c.w / c.h > 0.85) { // có thể hai chữ số viết dính: thử mọi chỗ cắt, lấy chỗ hai nửa giống mẫu nhất
      let tot = null;
      for (let i = Math.round(c.w * 0.25); i <= Math.round(c.w * 0.75); i++) {
        const a = nhanDang(veNet(T, ids, c.x, c.y, c.x + i, c.y + c.h), mau); const b = nhanDang(veNet(T, ids, c.x + i, c.y, c.x + c.w, c.y + c.h), mau);
        const tb = (a.tin + b.tin) / 2; if (!tot || tb > tot.tb) tot = { tb, a, b };
      }
      if (tot && (c.w / c.h > 1.05 || tot.tb > mot.tin + 0.03)) { chu.push(tot.a, tot.b); continue; }
    }
    chu.push(mot);
  }
  let so = chu;
  if (phaiTach) {
    const g = chu.lastIndexOf('/');
    if (g >= 0) so = chu.slice(g + 1);
    else if (boTuan && chu.length > String(boTuan).length && chu.slice(0, String(boTuan).length).map((x) => x.so).join('') === String(boTuan)) so = chu.slice(String(boTuan).length);
  }
  so = so.filter((x) => x !== '/' && x.so != null);
  if (!so.length || so.length > 2) return { so: null, tin: 0 };
  return { so: Number(so.map((x) => x.so).join('')), tin: Math.min(...so.map((x) => (x.dong_y >= 0.6 ? x.tin : x.tin * 0.8))) };
}

const trungVi = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const CHI_SO = { tuan: 0, tot: 1, kha: 2, dat: 3, cd: 4, vang: 5, thay: 6 };

/**
 * Khung cả ô "Tổng hợp chung" (7 dòng: Số tiết dạy … Số tiết dạy thay) trong ảnh g — 1.32.0.
 * Trước đây khung chỉ ôm các dòng máy nhận được nên ảnh hay bị cụt (chỉ thấy 2–3 dòng đầu). Nay từ các dòng đã nhận ra
 * (mỗi dòng biết là dòng thứ mấy trong 7 dòng) suy ra bước dòng rồi mở khung đủ cả 7 dòng; không nhận được dòng nào thì lấy góc phải phía trên trang.
 */
export function khungTongHop(dong, W, H) {
  const mac = { x0: Math.round(W * 0.55), y0: 0, x1: W, y1: Math.round(H * 0.62), chac: false };
  if (dong.length < 2) return mac;
  const cao = trungVi(dong.map((l) => l.bbox.y1 - l.bbox.y0));
  const diem = ganNhan(dong).filter((n) => n.nhan in CHI_SO).map((n) => ({ i: CHI_SO[n.nhan], y: (n.l.bbox.y0 + n.l.bbox.y1) / 2 }));
  const doc = [];
  for (let p = 0; p < diem.length; p++) for (let q = p + 1; q < diem.length; q++) if (diem[q].i !== diem[p].i) doc.push((diem[q].y - diem[p].y) / (diem[q].i - diem[p].i));
  let b = doc.length ? trungVi(doc) : 0;
  if (!(b >= cao * 1.2 && b <= cao * 3.2)) b = cao * 1.9; // bước dòng không hợp lý (đọc nhầm nhãn) → ước theo chiều cao chữ
  const a = trungVi(diem.map((d) => d.y - b * d.i));
  const x0 = Math.max(0, Math.min(...dong.map((l) => l.bbox.x0)) - 0.5 * b);
  const x1 = Math.min(W, Math.max(Math.max(...dong.map((l) => l.bbox.x1)) + 1.0 * b, x0 + 9.8 * b)); // số viết tay nằm cuối dòng chấm, hay ngoài khung chữ in máy nhận
  const y0 = Math.max(0, a - 0.9 * b); const y1 = Math.min(H, a + 7.2 * b);
  if (!(x1 - x0 > 4 * b && y1 - y0 > 4 * b) || x0 < W * 0.3) return mac;
  return { x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1), chac: true };
}

/**
 * Cắt khung kh (toạ độ ảnh g) từ ẢNH MÀU GỐC, trải đều bóng đổ và làm đậm nét mực để chữ viết tay rõ — 1.32.0.
 * (Trước đây lấy từ ảnh xám đã kéo tương phản nên xám xịt, chỗ bóng tay bóng máy ảnh tối đen.)
 */
export function catRoNet(bmp, gW, kh) {
  const k = bmp.width / gW;
  const sx = kh.x0 * k; const sy = kh.y0 * k; const sw = Math.max(8, (kh.x1 - kh.x0) * k); const sh = Math.max(8, (kh.y1 - kh.y0) * k);
  const tl = Math.min(2.2, Math.max(1, 1100 / sw)); // ô nhỏ thì phóng lên cho dễ nhìn
  const w = Math.max(40, Math.round(sw * tl)); const h = Math.max(20, Math.round(sh * tl));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const cx = c.getContext('2d', { willReadFrequently: true }); cx.imageSmoothingQuality = 'high'; cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h);
  cx.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
  const d = cx.getImageData(0, 0, w, h); const p = d.data;
  // độ sáng nền giấy: lấy giá trị sáng nhất trong từng ô 12×12 (nét mực mảnh không làm tối nền), làm mịn rồi nội suy lại
  const B = 12; const bw = Math.ceil(w / B); const bh = Math.ceil(h / B); let nen = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let m = 0;
    for (let y = by * B; y < Math.min(h, by * B + B); y++) for (let x = bx * B; x < Math.min(w, bx * B + B); x++) { const j = (y * w + x) * 4; const gr = (p[j] * 77 + p[j + 1] * 150 + p[j + 2] * 29) >> 8; if (gr > m) m = gr; }
    nen[by * bw + bx] = m;
  }
  for (let lan = 0; lan < 2; lan++) {
    const moi = new Float32Array(nen.length);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      let t = 0; let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = by + dy; const xx = bx + dx; if (yy >= 0 && yy < bh && xx >= 0 && xx < bw) { t += nen[yy * bw + xx]; n++; } }
      moi[by * bw + bx] = t / n;
    }
    nen = moi;
  }
  const lut = new Uint8Array(256); for (let r = 0; r < 256; r++) lut[r] = Math.round(255 * Math.pow(r / 255, 1.6));
  for (let y = 0; y < h; y++) {
    const fy = Math.min(bh - 1, Math.max(0, y / B - 0.5)); const y0 = Math.floor(fy); const y1 = Math.min(bh - 1, y0 + 1); const ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(bw - 1, Math.max(0, x / B - 0.5)); const x0 = Math.floor(fx); const x1 = Math.min(bw - 1, x0 + 1); const tx = fx - x0;
      const bg = Math.max(70, (nen[y0 * bw + x0] * (1 - tx) + nen[y0 * bw + x1] * tx) * (1 - ty) + (nen[y1 * bw + x0] * (1 - tx) + nen[y1 * bw + x1] * tx) * ty);
      const j = (y * w + x) * 4;
      for (let q = 0; q < 3; q++) p[j + q] = lut[Math.min(255, Math.round((p[j + q] * 255) / bg))];
    }
  }
  cx.putImageData(d, 0, 0);
  return c.toDataURL('image/jpeg', 0.9);
}

/**
 * Đọc ảnh trang "Tổng hợp chung": trả về { cat: dataURL ô phóng to, gio: {tong_gio,…} | null, nghi: {khoá: true}, ghi_chu: [] }.
 * soTuan: số tuần đang nhập (để bỏ số tuần ở dòng "Tuần 1/29" khi không thấy dấu "/").
 */
export async function docTongHop(blob, soTuan) {
  const g = await chuanBiAnh(blob);
  const kq = { cat: '', gio: null, nghi: {}, ghi_chu: [] };
  let dong = [];
  const LOC = /so (tiet|hoc sinh)|^[-–.\s]*(tiet|tet) xep/;
  try {
    const w = await layCongNhan(null, 'vie');
    await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '', preserve_interword_spaces: '1' });
    const hcn = { left: Math.round(g.width * 0.5), top: 0, width: Math.round(g.width * 0.5), height: Math.round(g.height * 0.75) };
    const { data } = await w.recognize(g, { rectangle: hcn });
    dong = (data.lines || []).filter((l) => LOC.test(boDau(l.text)));
    // 1.32.0: chữ nhỏ / ảnh chụp xa → phóng riêng góc phải lên rồi đọc lại (gấp 2, rồi gấp 3,2 riêng cột Tổng hợp), lấy lần nhiều dòng nhất
    for (const [hc, tl] of [[hcn, 2], [{ left: Math.round(g.width * 0.7), top: Math.round(g.height * 0.12), width: Math.round(g.width * 0.3), height: Math.round(g.height * 0.68) }, 3.2]]) {
      if (dong.length >= 5) break;
      const c2 = document.createElement('canvas'); c2.width = Math.round(hc.width * tl); c2.height = Math.round(hc.height * tl);
      const x2 = c2.getContext('2d'); x2.imageSmoothingQuality = 'high'; x2.drawImage(g, hc.left, hc.top, hc.width, hc.height, 0, 0, c2.width, c2.height);
      const r2 = await w.recognize(c2);
      const d2 = (r2.data.lines || []).filter((l) => LOC.test(boDau(l.text))).map((l) => ({ ...l, bbox: { x0: hc.left + l.bbox.x0 / tl, y0: hc.top + l.bbox.y0 / tl, x1: hc.left + l.bbox.x1 / tl, y1: hc.top + l.bbox.y1 / tl } }));
      if (d2.length > dong.length) dong = d2;
    }
    await w.setParameters({ tessedit_pageseg_mode: '6' });
  } catch { /* thiếu bộ đọc chữ: chỉ cắt vùng mặc định */ }
  try { kq.cat = catRoNet(await createImageBitmap(blob), g.width, khungTongHop(dong, g.width, g.height)); }
  catch { /* ảnh lỗi: để trống, ghi chú ở dưới */ }
  // 1.35.0: mục 3 chỉ CẮT ẢNH ô Tổng hợp chung cho người nhập tự gõ số — không đọc chữ số viết tay nữa (đọc chưa chuẩn).
  if (dong.length < 2) kq.ghi_chu.push('Máy chưa tìm thấy rõ các dòng “Số tiết xếp loại…” nên lấy tạm góc phải trang; chụp thẳng và rõ hơn nếu ô hiện chưa đủ.');
  return kq;
}

/**
 * Gắn khung "Lấy số từ ảnh sổ" vào el (đặt ngay trên các ô giờ học).
 * ch: { dsAnh: () => [{id, ten}], anhMacDinh: () => id|null, urlAnh: (id) => string, goiDoc: (id) => Promise<kết quả máy chủ>, dat: (gio, nghi) => void, soTuan: () => số }
 * Trả về { chay(id), lamMoi() }.
 */
export function ganDocGio(el, ch) {
  el.innerHTML = `<div class="row" style="align-items:center;gap:8px;flex-wrap:wrap"><button type="button" class="btn sec sm" data-docgio>📷 Xem ô Tổng hợp chung</button>
    <select data-chonanh class="sm" style="max-width:220px" aria-label="Chọn ảnh có ô Tổng hợp chung"></select>
    <span class="muted small">Máy chỉ <b>cắt và phóng to</b> ô <b>Tổng hợp chung</b> (ảnh có số tiết Tốt, Khá, Đạt, CĐ) để em nhìn và <b>tự gõ số</b> vào các ô bên dưới.</span></div><div data-kq style="margin-top:8px"></div>`;
  const sel = el.querySelector('[data-chonanh]'); const kq = el.querySelector('[data-kq]'); const nut = el.querySelector('[data-docgio]');
  const veChon = () => {
    const ds = ch.dsAnh(); const md = ch.anhMacDinh();
    sel.innerHTML = ds.map((a, i) => `<option value="${a.id}" ${a.id === md ? 'selected' : ''}>Ảnh ${i + 1}${a.ten ? ' · ' + esc(a.ten) : ''}${a.id === md ? ' (tổng hợp)' : ''}</option>`).join('');
    nut.disabled = !ds.length; sel.disabled = !ds.length;
    if (!ds.length) kq.innerHTML = '<div class="muted small">Tải ảnh sổ đầu bài ở mục 1 trước.</div>';
  };
  const chay = async (id) => {
    id = Number(id || sel.value); if (!id) return;
    nut.disabled = true; kq.innerHTML = '<div class="muted small">Máy đang cắt ô “Tổng hợp chung” trong ảnh (khoảng 5–15 giây)…</div>';
    try {
      const blob = await fetch(ch.urlAnh(id)).then((r) => { if (!r.ok) throw new Error('Không mở được ảnh'); return r.blob(); });
      const may = await docTongHop(blob, ch.soTuan?.());
      const hinh = `<div style="overflow:auto;max-height:70vh;border:1px solid var(--line);border-radius:10px;background:#fff"><img src="${may.cat}" alt="Ô Tổng hợp chung trong sổ đầu bài" data-phongto style="width:100%;min-width:320px;max-width:620px;display:block;cursor:zoom-in"></div>`;
      kq.innerHTML = `<div class="note ${may.ghi_chu.length ? 'warn' : 'ok'} small">Em nhìn ô phóng to dưới đây (bấm vào ảnh để xem cả màn hình), <b>gõ số</b> vào các ô giờ học rồi bấm <b>💾 Lưu mục 3</b>.${may.ghi_chu.map((x) => `<div>⚠ ${esc(x)}</div>`).join('')}</div>` + hinh;
    } catch (e) { kq.innerHTML = `<div class="note bad small">${esc(e.message)}</div>`; }
    nut.disabled = false;
  };
  nut.addEventListener('click', () => chay());
  veChon();
  return { chay: (id) => { veChon(); if (id) sel.value = String(id); return chay(id); }, lamMoi: veChon };
}
