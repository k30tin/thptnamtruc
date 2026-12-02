// ĐỌC CHỮ TRÊN ẢNH CHỤP BẢNG (chữ in/đánh máy) bằng Tesseract.js chạy ngay trên trình duyệt: miễn phí, không cần Internet.
// Thư viện nằm ở public/vendor/tesseract (tải sẵn một lần, v5.1.1). Dùng cho bảng "Lớp – Xếp thứ" của hội thi.
const GOC = '/vendor/tesseract';
let dangNap = null;
let congNhan = null;
const congNhanNn = new Map(); // bộ đọc theo ngôn ngữ khác (vd 'vie' cho họ tên có dấu)

function napThuVien() {
  if (window.Tesseract) return Promise.resolve();
  return (dangNap ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = `${GOC}/tesseract.min.js`;
    s.onload = ok; s.onerror = () => { dangNap = null; no(new Error('Không tải được bộ đọc chữ (thư mục vendor/tesseract bị thiếu?)')); };
    document.head.appendChild(s);
  }));
}

async function layCongNhan(baoTienDo, ngonNgu = 'eng') {
  await napThuVien();
  if (ngonNgu !== 'eng') {
    if (!congNhanNn.has(ngonNgu)) {
      congNhanNn.set(ngonNgu, window.Tesseract.createWorker(ngonNgu, 1, {
        workerPath: `${GOC}/worker.min.js`, corePath: GOC, langPath: GOC, gzip: true, cacheMethod: 'none',
        logger: (m) => { if (m.status === 'recognizing text' && baoTienDo) baoTienDo(Math.round(m.progress * 100)); },
      }).then(async (w) => { await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }); return w; })
        .catch((e) => { congNhanNn.delete(ngonNgu); throw e; }));
    }
    return congNhanNn.get(ngonNgu);
  }
  if (!congNhan) {
    congNhan = window.Tesseract.createWorker('eng', 1, {
      workerPath: `${GOC}/worker.min.js`, corePath: GOC, langPath: GOC, gzip: true, cacheMethod: 'none',
      logger: (m) => { if (m.status === 'recognizing text' && baoTienDo) baoTienDo(Math.round(m.progress * 100)); },
    }).then(async (w) => { await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }); return w; })
      .catch((e) => { congNhan = null; throw e; });
  }
  return congNhan;
}

/** Phóng/thu ảnh về cỡ chữ dễ đọc (chiều rộng khoảng 2000px), chuyển xám, tăng tương phản nhẹ. */
async function chuanBiAnh(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.max(0.3, Math.min(4, 2000 / bmp.width)); // ảnh nhỏ phóng lên, ảnh quá lớn thu về ~2000px
  const w = Math.round(bmp.width * k); const h = Math.round(bmp.height * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h); const p = d.data;
  // độ sáng + kéo giãn tương phản theo phân vị 2% – 98%
  const hist = new Uint32Array(256); const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) { g[i] = (p[j] * 77 + p[j + 1] * 150 + p[j + 2] * 29) >> 8; hist[g[i]]++; }
  let lo = 0; let hi = 255; let s = 0;
  while (lo < 255 && (s += hist[lo]) < g.length * 0.02) lo++; s = 0; while (hi > 0 && (s += hist[hi]) < g.length * 0.02) hi--;
  const he = Math.max(40, hi - lo);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) { const v = Math.max(0, Math.min(255, ((g[i] - lo) * 255) / he)); p[j] = p[j + 1] = p[j + 2] = v; p[j + 3] = 255; }
  x.putImageData(d, 0, 0);
  return c;
}

// ---------------------------------------------------------------- Đọc BẢNG KẺ Ô: tìm khung, cắt từng ô cột Lớp và Xếp thứ
const REGEX_LOP = /^(10|11|12)A\d{1,2}$/;

function otsu(g) {
  const h = new Uint32Array(256); for (let i = 0; i < g.length; i++) h[g[i]]++;
  let tong = 0; for (let i = 0; i < 256; i++) tong += i * h[i];
  let wB = 0; let sB = 0; let max = 0; let t = 128;
  for (let i = 0; i < 256; i++) { wB += h[i]; if (!wB) continue; const wF = g.length - wB; if (!wF) break; sB += i * h[i]; const d = (sB / wB - (tong - sB) / wF); const v = wB * wF * d * d; if (v > max) { max = v; t = i; } }
  return t;
}
/** Nhị phân theo ngưỡng cục bộ (so với trung bình vùng lân cận): chịu được nền xám, bóng đổ, sáng lệch. */
function nhiPhanCucBo(g, w, h) {
  const r = Math.max(10, Math.round(w * 0.012)); const W = w + 1; const I = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + row; } }
  const bin = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r); const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r); const x1 = Math.min(w, x + r + 1);
      const m = (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
      bin[y * w + x] = g[y * w + x] < 0.78 * m ? 1 : 0;
    }
  }
  return bin;
}
/** Làm mờ nhẹ 3×3 để khử nhiễu hạt của ảnh chụp thiếu sáng trước khi dò đường kẻ. */
function lamMo3(g, w, h) {
  const t = new Uint8Array(g.length); const o = new Uint8Array(g.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; t[i] = (g[i - (x > 0 ? 1 : 0)] + g[i] + g[i + (x < w - 1 ? 1 : 0)]) / 3; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; o[i] = (t[i - (y > 0 ? w : 0)] + t[i] + t[i + (y < h - 1 ? w : 0)]) / 3; }
  return o;
}
/** Làm nét (unsharp mask): g + 1,2 × (g − g đã làm mờ). */
function lamNet(g, w, h) {
  const m = lamMo3(lamMo3(g, w, h), w, h); const o = new Uint8Array(g.length);
  for (let i = 0; i < g.length; i++) { const v = g[i] + 1.2 * (g[i] - m[i]); o[i] = v < 0 ? 0 : v > 255 ? 255 : v; }
  return o;
}
function xamTuCanvas(c) {
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data; const g = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = d[j]; return g;
}
/** Ước lượng độ nghiêng (độ) của ảnh bảng: góc làm các đường kẻ ngang thẳng nhất. */
function uocLuongGoc(bin, w, h) {
  // chỉ lấy tâm các đoạn tối nằm ngang đủ dài (đường kẻ, chữ) – bỏ nhiễu hạt rời rạc ngoài trang giấy
  const diem = [];
  for (let y = 0; y < h; y += 2) { let a = -1; for (let x = 0; x <= w; x++) { const d = x < w && bin[y * w + x]; if (d && a < 0) a = x; else if (!d && a >= 0) { if (x - a >= 14) diem.push((a + x) / 2, y); a = -1; } } }
  let tot = 0; let diemTot = -1;
  for (let a = -6; a <= 6.01; a += 0.25) {
    const r = (a * Math.PI) / 180; const s = Math.sin(r); const c = Math.cos(r); const bins = new Float64Array(h * 2 + 10);
    for (let i = 0; i < diem.length; i += 2) bins[Math.round(diem[i + 1] * c - diem[i] * s + h * 0.5 + 5)]++;
    let m = 0; for (const v of bins) m += v; m /= bins.length; let vr = 0; for (const v of bins) vr += (v - m) * (v - m);
    if (vr > diemTot) { diemTot = vr; tot = a; }
  }
  return tot;
}
function xoayCanvas(c, gocDo) {
  if (Math.abs(gocDo) < 0.2) return c;
  const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const x = o.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.translate(o.width / 2, o.height / 2); x.rotate((-gocDo * Math.PI) / 180); x.drawImage(c, -c.width / 2, -c.height / 2); return o;
}
function gomVach(chiSo, nguong) { // gom các chỉ số liên tiếp vượt ngưỡng thành tâm đường kẻ
  const kq = []; let a = -1;
  for (let i = 0; i <= chiSo.length; i++) {
    const co = i < chiSo.length && chiSo[i] > nguong;
    if (co && a < 0) a = i; else if (!co && a >= 0) { kq.push((a + i - 1) / 2); a = -1; }
  }
  return kq;
}
function catO(g, w, x0, y0, x1, y1, lap = false) { // cắt ô, làm sạch viền, nhị phân, thêm lề trắng, phóng cho cao ~70px
  const cw = Math.max(1, Math.round(x1 - x0)); const ch = Math.max(1, Math.round(y1 - y0));
  const sub = new Uint8Array(cw * ch); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) sub[y * cw + x] = g[(Math.round(y0) + y) * w + Math.round(x0) + x];
  const t = otsu(sub); const k = 70 / ch; const pad = 24;
  // xoá mọi nét tối dính vào mép ô (tàn dư đường kẻ), chữ nằm giữa ô nên được giữ lại
  const toi = new Uint8Array(sub.length); for (let i = 0; i < sub.length; i++) toi[i] = sub[i] < t ? 1 : 0;
  const ngan = []; const xoa = (i) => { if (toi[i] === 1) { toi[i] = 2; ngan.push(i); } };
  for (let x = 0; x < cw; x++) { xoa(x); xoa((ch - 1) * cw + x); } for (let y = 0; y < ch; y++) { xoa(y * cw); xoa(y * cw + cw - 1); }
  while (ngan.length) { const i = ngan.pop(); const x = i % cw; const y = (i / cw) | 0; if (x > 0) xoa(i - 1); if (x < cw - 1) xoa(i + 1); if (y > 0) xoa(i - cw); if (y < ch - 1) xoa(i + cw); }
  for (let i = 0; i < sub.length; i++) sub[i] = toi[i] === 1 ? 0 : 255;
  const o = document.createElement('canvas'); o.width = Math.round(cw * k) + pad * 2; o.height = 70 + pad * 2;
  const cx = o.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, o.width, o.height);
  if (lap) { // ô chỉ có 1–2 chữ số: cắt sát chữ rồi lặp 3 lần để Tesseract có ngữ cảnh (đọc chữ số đứng một mình rất kém)
    let a = cw; let b = -1; let c0 = ch; let d = -1;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (sub[y * cw + x] === 0) { if (x < a) a = x; if (x > b) b = x; if (y < c0) c0 = y; if (y > d) d = y; }
    if (b < 0 || d - c0 < 4) return null;
    const gw = b - a + 1; const gh = d - c0 + 1; const kk = 60 / gh; const gap = Math.round(45); const sw = Math.round(gw * kk);
    const lo = document.createElement('canvas'); lo.width = pad * 2 + 3 * sw + 2 * gap; lo.height = 60 + pad * 2;
    const lx = lo.getContext('2d'); lx.fillStyle = '#fff'; lx.fillRect(0, 0, lo.width, lo.height);
    const gc = document.createElement('canvas'); gc.width = gw; gc.height = gh; const gx = gc.getContext('2d'); const gi = gx.createImageData(gw, gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const v = sub[(c0 + y) * cw + a + x] < 128 ? 0 : 255; const q = (y * gw + x) * 4; gi.data[q] = gi.data[q + 1] = gi.data[q + 2] = v; gi.data[q + 3] = 255; }
    gx.putImageData(gi, 0, 0); lx.imageSmoothingQuality = 'high';
    for (let i = 0; i < 3; i++) lx.drawImage(gc, pad + i * (sw + gap), pad, sw, 60);
    lo._nChu = gw / gh > 0.95 ? 2 : 1; // ước lượng số chữ số theo tỉ lệ khung chữ
    return lo;
  }
  const tmp = document.createElement('canvas'); tmp.width = cw; tmp.height = ch; const tc = tmp.getContext('2d'); const im = tc.createImageData(cw, ch);
  for (let i = 0; i < sub.length; i++) { const v = sub[i] < 128 ? 0 : 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  tc.putImageData(im, 0, 0); cx.imageSmoothingQuality = 'high'; cx.drawImage(tmp, pad, pad, Math.round(cw * k), 70);
  return o;
}

/**
 * Đọc bảng kẻ ô "Stt | Lớp | Xếp thứ | …" từ ảnh chụp. Trả về { text, dong:[{lop, xep}], canhBao, kieu:'luoi'|'chu' }.
 * Không thấy khung bảng thì đọc chữ toàn trang (kieu 'chu').
 */
export async function docBangLopXepThu(file, baoTienDo) {
  let c = await chuanBiAnh(file);
  const w0 = c.width; const h0 = c.height;
  let g = lamMo3(xamTuCanvas(c), w0, h0); let bin = nhiPhanCucBo(g, w0, h0);
  const goc = uocLuongGoc(bin, w0, h0);
  if (Math.abs(goc) >= 0.2) { c = xoayCanvas(c, goc); g = lamMo3(xamTuCanvas(c), c.width, c.height); bin = nhiPhanCucBo(g, c.width, c.height); }
  const w = c.width; const h = c.height;
  const gNet = lamNet(g, w, h); // bản làm nét để đọc chữ trong ô (ảnh hơi mờ)
  // đường kẻ = dải điểm tối LIÊN TỤC dài (cho phép đứt quãng ngắn), khác với chữ xếp thẳng hàng
  const GAP = Math.max(3, Math.round(w * 0.004)); // cho phép đứt quãng ngắn trên đường kẻ (ảnh mờ, nhiễu)
  const rowD = new Uint32Array(h); const colD = new Uint32Array(w);
  for (let y = 0; y < h; y++) { let best = 0; let cur = 0; let gap = 0; const o = y * w; for (let x = 0; x < w; x++) { if (bin[o + x]) { cur += 1 + gap; gap = 0; } else if (cur && ++gap > GAP) { if (cur > best) best = cur; cur = 0; gap = 0; } } rowD[y] = Math.max(best, cur); }
  for (let x = 0; x < w; x++) { let best = 0; let cur = 0; let gap = 0; for (let y = 0; y < h; y++) { if (bin[y * w + x]) { cur += 1 + gap; gap = 0; } else if (cur && ++gap > GAP) { if (cur > best) best = cur; cur = 0; gap = 0; } } colD[x] = Math.max(best, cur); }
  const hl = gomVach(rowD, 0.4 * w); const vl = gomVach(colD, 0.4 * h);
  const canhBao = [];
  const hRong = hl.length > 3 ? Math.max(...hl) - Math.min(...hl) : 0;
  const hang = []; for (let i = 0; i + 1 < hl.length; i++) hang.push([hl[i], hl[i + 1]]);
  const cao = hang.map((r) => r[1] - r[0]).sort((a, b) => a - b); const cm = cao[Math.floor(cao.length / 2)] || 0;
  const dongHop = hang.filter((r) => r[1] - r[0] > cm * 0.6 && r[1] - r[0] < cm * 1.6);
  if (vl.length < 3 || dongHop.length < 3 || !hRong) {
    const text = await docChuTuAnh(file, baoTienDo);
    return { text, dong: [], canhBao: ['Không thấy khung kẻ ô của bảng, máy đọc chữ toàn trang (kém chính xác hơn). Nếu thiếu lớp, hãy chụp thẳng hơn hoặc dán bảng chữ.'], kieu: 'chu' };
  }
  const cot = []; for (let i = 0; i + 1 < vl.length; i++) if (vl[i + 1] - vl[i] > 12) cot.push([vl[i], vl[i + 1]]);
  const worker = await layCongNhan(null);
  // đọc một ô: thử lần lượt vài chế độ phân tích của Tesseract, lấy kết quả đầu tiên đúng dạng (tên lớp / số)
  const NHAM = { I: '1', l: '1', '|': '1', O: '0', S: '5', B: '8', Z: '2', T: '7', G: '6', g: '9', q: '9' };
  const sua = (v, loai) => [...v].map((ch) => (loai !== 'lop' && ch === 'A' ? '4' : (NHAM[ch] ?? ch))).join(''); // chữ hay bị nhầm với chữ số
  const hopLe = (v, loai) => (loai === 'lop' ? REGEX_LOP.test(v) : /^\d{1,2}$/.test(v));
  const doc = async (cotIdx, r, loai) => {
    const [x0, x1] = cot[cotIdx]; const le = 5; let tho = '';
    const o = catO(gNet, w, x0 + le, r[0] + le, x1 - le, r[1] - le, loai !== 'lop');
    if (!o) return { v: '', tin: 0 }; // ô trống
    if (loai !== 'lop') {
      const mode = (arr) => { const m = new Map(); for (const ch of arr) m.set(ch, (m.get(ch) || 0) + 1); return [...m.entries()].sort((p, q) => q[1] - p[1] || (p[0] === '1') - (q[0] === '1'))[0]; }; // hoà thì ưu tiên chữ số khác 1 (1 hay là nhiễu thừa)
      const phieu = new Map(); // gom phiếu bầu của mọi lần đọc
      for (const psm of ['7', '8', '6', '13']) { // thử nhiều chế độ vì có chế độ trả về rỗng với một số chữ số
        await worker.setParameters({ tessedit_char_whitelist: '0123456789AIlOSBZTGgq|', tessedit_pageseg_mode: psm });
        const { data } = await worker.recognize(o);
        const cd = sua((data.text || '').replace(/\s+/g, ''), loai).replace(/[^0-9]/g, '');
        if (!cd) continue;
        const v = o._nChu === 2 ? (mode([...cd].filter((_, i) => i % 2 === 0))?.[0] || '') + (mode([...cd].filter((_, i) => i % 2 === 1))?.[0] || '') : mode([...cd])?.[0];
        if (/^\d{1,2}$/.test(v || '')) phieu.set(v, (phieu.get(v) || 0) + (psm === '7' ? 1.5 : 1));
        if (phieu.size && [...phieu.values()].some((x) => x >= 2.5)) break; // đủ đồng thuận thì dừng sớm cho nhanh
      }
      if (!phieu.size) { // cách cuối: đọc ô đơn không lặp
        const don = catO(gNet, w, x0 + le, r[0] + le, x1 - le, r[1] - le, false);
        for (const psm of ['10', '7']) {
          await worker.setParameters({ tessedit_char_whitelist: '0123456789AIlOSBZTGgq|', tessedit_pageseg_mode: psm });
          const { data } = await worker.recognize(don);
          const v = sua((data.text || '').replace(/\s+/g, ''), loai);
          if (/^\d{1,2}$/.test(v)) { phieu.set(v, 1); break; }
        }
      }
      if (!phieu.size) return { v: '', tin: 0 };
      const tong = [...phieu.values()].reduce((p, q) => p + q, 0); const [v, n] = [...phieu.entries()].sort((p, q) => q[1] - p[1])[0];
      return { v, tin: n / tong };
    }
    for (const psm of loai === 'lop' ? ['7', '8', '13'] : ['10', '8', '7', '13']) {
      await worker.setParameters({ tessedit_char_whitelist: loai === 'lop' ? 'A0123456789IlOSBZ|' : '0123456789AIlOSBZTGgq|', tessedit_pageseg_mode: psm });
      const { data } = await worker.recognize(o);
      const v = sua((data.text || '').replace(/\s+/g, '').trim(), loai);
      if (hopLe(v, loai)) return { v, tin: 1 };
      if (v.length > tho.length) tho = v;
    }
    return { v: tho, tin: 0 };
  };
  // xác định cột "Lớp": cột có nhiều ô đọc ra tên lớp nhất (thử 5 dòng đầu mỗi cột)
  let cotLop = -1; let tot = 0;
  for (let ci = 0; ci < Math.min(cot.length - 1, 5); ci++) {
    let n = 0;
    for (const r of dongHop.slice(1, 7)) if (REGEX_LOP.test((await doc(ci, r, 'lop')).v)) n++;
    if (n > tot) { tot = n; cotLop = ci; }
  }
  if (cotLop < 0 || tot < 2) { const text = await docChuTuAnh(file, baoTienDo); return { text, dong: [], canhBao: ['Không nhận ra cột "Lớp" trong bảng, máy đọc chữ toàn trang (kém chính xác hơn).'], kieu: 'chu' }; }
  const dong = []; let i = 0;
  for (const r of dongHop) {
    i++; if (baoTienDo) baoTienDo(Math.round((i / dongHop.length) * 100));
    const lop = await doc(cotLop, r, 'lop');
    if (!REGEX_LOP.test(lop.v)) { if (lop.v.length >= 2) canhBao.push(`Dòng ${i}: không đọc được tên lớp (đọc ra "${lop.v}")`); continue; }
    const xep = await doc(cotLop + 1, r, 'so');
    dong.push({ lop: lop.v, xep: xep.v ? Number(xep.v) : null, nghiNgo: !xep.v || xep.tin < 0.7 });
    if (!xep.v) canhBao.push(`Lớp ${lop.v}: không đọc được số xếp thứ`);
  }
  // Kiểm tra chéo: trong mỗi khối, thứ hạng ghi trong bảng tăng dần từ trên xuống; ô nào phá thứ tự thì nghi đọc sai
  const theoKhoi = new Map(); for (const d of dong) { const k = d.lop.slice(0, 2); (theoKhoi.get(k) || theoKhoi.set(k, []).get(k)).push(d); }
  for (const ds of theoKhoi.values()) {
    ds.forEach((d, idx) => {
      if (d.xep == null) return;
      const truoc = Math.max(0, ...ds.slice(0, idx).map((x) => x.xep ?? 0)); const sau = Math.min(99, ...ds.slice(idx + 1).map((x) => x.xep ?? 99));
      if (d.xep < truoc || d.xep > sau) { d.nghiNgo = true; canhBao.push(`Lớp ${d.lop}: xếp thứ ${d.xep} không khớp thứ tự các lớp liền kề, hãy đối chiếu ảnh`); }
    });
  }
  const nghi = dong.filter((d) => d.nghiNgo).length;
  if (nghi) canhBao.unshift(`Có ${nghi} dòng máy chưa chắc chắn (đánh dấu ⚠), hãy đối chiếu với ảnh trước khi lưu.`);
  return { text: dong.map((d) => `${d.lop}\t${d.xep ?? ''}${d.nghiNgo ? '\t?' : ''}`).join('\n'), dong, canhBao, kieu: 'luoi', gocNghieng: goc };
}

/**
 * Đọc BẢNG KẺ Ô danh sách GVCN (Họ tên · Môn · Lớp…) từ ảnh chụp/ảnh cắt màn hình: tìm đường kẻ, cắt TỪNG Ô rồi đọc riêng từng ô bằng bộ tiếng Việt.
 * Không cần biết thứ tự cột: máy đọc thử vài dòng đầu để nhận cột Lớp (mã 10A1…), cột Môn (tên môn) và cột Họ tên, rồi chỉ đọc 3 cột đó cho cả bảng.
 * Trả về { dong:[{lop, ten, mon}] } (lớp không đọc chắc được thì lop = '') hoặc null nếu không thấy khung bảng.
 */
export async function docBangGvcn(file, baoTienDo, khopTenMon) {
  let c = await chuanBiAnh(file);
  let g = lamMo3(xamTuCanvas(c), c.width, c.height); let bin = nhiPhanCucBo(g, c.width, c.height);
  const goc = uocLuongGoc(bin, c.width, c.height);
  if (Math.abs(goc) >= 0.2) { c = xoayCanvas(c, goc); g = lamMo3(xamTuCanvas(c), c.width, c.height); bin = nhiPhanCucBo(g, c.width, c.height); }
  const w = c.width; const h = c.height;
  const gNet = lamNet(g, w, h);
  const GAP = Math.max(3, Math.round(w * 0.004));
  const rowD = new Uint32Array(h); const colD = new Uint32Array(w);
  for (let y = 0; y < h; y++) { let best = 0; let cur = 0; let gap = 0; const o = y * w; for (let x = 0; x < w; x++) { if (bin[o + x]) { cur += 1 + gap; gap = 0; } else if (cur && ++gap > GAP) { if (cur > best) best = cur; cur = 0; gap = 0; } } rowD[y] = Math.max(best, cur); }
  for (let x = 0; x < w; x++) { let best = 0; let cur = 0; let gap = 0; for (let y = 0; y < h; y++) { if (bin[y * w + x]) { cur += 1 + gap; gap = 0; } else if (cur && ++gap > GAP) { if (cur > best) best = cur; cur = 0; gap = 0; } } colD[x] = Math.max(best, cur); }
  const hl = gomVach(rowD, 0.4 * w); const vl = gomVach(colD, 0.3 * h);
  const hang = []; for (let i = 0; i + 1 < hl.length; i++) if (hl[i + 1] - hl[i] > 10) hang.push([hl[i], hl[i + 1]]);
  const cot = []; for (let i = 0; i + 1 < vl.length; i++) if (vl[i + 1] - vl[i] > 12) cot.push([vl[i], vl[i + 1]]);
  if (hang.length < 3 || cot.length < 2) return null;
  { // dòng cuối bị cắt dở (ảnh chụp thiếu đường kẻ đáy): thêm một dòng ảo nếu còn đủ chỗ
    const cm = [...hang.map((r) => r[1] - r[0])].sort((p, q) => p - q)[Math.floor(hang.length / 2)]; const cuoi = hang[hang.length - 1][1];
    if (h - cuoi > cm * 0.5) hang.push([cuoi, Math.min(h - 1, cuoi + cm)]);
  }
  const worker = await layCongNhan(null, 'vie');
  const sauLop = (v) => v.replace(/\s+/g, '').replace(/[lI|i]/g, '1').replace(/[Oo]/g, '0').replace(/S/g, '5').replace(/a/g, 'A');
  const laLop = (v) => /^(10|11|12)A\d{1,2}$/.test(sauLop(v));
  // cắt ô: chỉ bỏ dải sát đường kẻ (không xoá nét chữ chạm mép như catO, vì chữ trong bảng này nằm sát đường kẻ: dấu và chân chữ g, y dễ bị cắt mất)
  const cat = (x0, y0, x1, y1) => {
    const cw = Math.round(x1 - x0); const ch = Math.round(y1 - y0); if (cw < 8 || ch < 8) return null;
    const k = 64 / ch; const pad = 20; const o = document.createElement('canvas'); o.width = Math.round(cw * k) + pad * 2; o.height = 64 + pad * 2;
    const cx = o.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, o.width, o.height);
    const t = document.createElement('canvas'); t.width = cw; t.height = ch; const tc = t.getContext('2d'); const im = tc.createImageData(cw, ch);
    let toi = 0;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const v = gNet[(Math.round(y0) + y) * w + Math.round(x0) + x]; const q = (y * cw + x) * 4; im.data[q] = im.data[q + 1] = im.data[q + 2] = v; im.data[q + 3] = 255; if (v < 110) toi++; }
    if (toi < cw * ch * 0.004) return null; // ô trống
    tc.putImageData(im, 0, 0); cx.imageSmoothingQuality = 'high'; cx.drawImage(t, pad, pad, Math.round(cw * k), 64);
    return o;
  };
  const docO = async (r, k, loai) => {
    const le = 3; const [x0, x1] = cot[k]; const [y0, y1] = hang[r];
    const cv = cat(x0 + le, y0 + le, x1 - le, y1 - le); if (!cv) return '';
    await worker.setParameters({ tessedit_char_whitelist: loai === 'lop' ? '0123456789ABCDabcdlIiOo|' : '', tessedit_pageseg_mode: '7', preserve_interword_spaces: '1' });
    return ((await worker.recognize(cv)).data.text || '').replace(/\s+/g, ' ').trim();
  };
  // bước 1: đọc thử vài dòng đầu ở mọi cột để biết cột nào là Lớp, Môn, Họ tên
  const MAU = Math.min(hang.length, 7); const thu = [];
  for (let r = 1; r < MAU; r++) { thu.push([]); for (let k = 0; k < cot.length; k++) thu[r - 1].push(await docO(r, k, 'khac')); if (baoTienDo) baoTienDo(Math.round((r / hang.length) * 40)); }
  const diem = (k, f) => thu.filter((d) => f(d[k] || '')).length;
  const dLop = cot.map((_, k) => diem(k, laLop)); const kLop = dLop.indexOf(Math.max(...dLop)); if (!dLop[kLop]) return null;
  const dMon = cot.map((_, k) => (k === kLop ? -1 : diem(k, (v) => khopTenMon(v)))); const kMon = dMon.indexOf(Math.max(...dMon));
  const dTen = cot.map((_, k) => (k === kLop || k === kMon ? -1 : thu.reduce((a, d) => a + ((d[k] || '').match(/\p{L}/gu) || []).length, 0))); const kTen = dTen.indexOf(Math.max(...dTen));
  // bước 2: đọc đủ 3 cột cho mọi dòng (lớp đọc lại bằng bảng chữ hẹp để ít nhầm)
  const dong = []; const thay = new Set();
  for (let r = 1; r < hang.length; r++) {
    const ten = r < MAU ? thu[r - 1][kTen] : await docO(r, kTen, 'khac');
    const mon = kMon >= 0 && dMon[kMon] > 0 ? (r < MAU ? thu[r - 1][kMon] : await docO(r, kMon, 'khac')) : '';
    let lop = sauLop(await docO(r, kLop, 'lop')); if (!/^(10|11|12)A\d{1,2}$/.test(lop) || thay.has(lop)) lop = r < MAU && laLop(thu[r - 1][kLop]) && !thay.has(sauLop(thu[r - 1][kLop])) ? sauLop(thu[r - 1][kLop]) : '';
    if (lop) thay.add(lop);
    if (!/\p{L}{2}/u.test(ten || '') || /họ.*tên|gvcn/i.test(ten)) continue; // dòng không có họ tên (hàng tiêu đề, hàng trống)
    dong.push({ lop, ten, mon });
    if (baoTienDo) baoTienDo(40 + Math.round((r / hang.length) * 60));
  }
  await worker.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '', preserve_interword_spaces: '1' });
  return { dong };
}

/**
 * Đọc BẢNG KẺ Ô bất kỳ (danh sách BCH, BGH…) từ ảnh: tìm đường kẻ, đọc TỪNG Ô bằng bộ tiếng Việt.
 * Trả về mảng dòng (mỗi dòng là mảng ô, chuỗi) hoặc null nếu không thấy khung bảng.
 */
export async function docBangO(file, baoTienDo) {
  let c = await chuanBiAnh(file);
  let g = lamMo3(xamTuCanvas(c), c.width, c.height); let bin = nhiPhanCucBo(g, c.width, c.height);
  const goc = uocLuongGoc(bin, c.width, c.height);
  if (Math.abs(goc) >= 0.2) { c = xoayCanvas(c, goc); g = lamMo3(xamTuCanvas(c), c.width, c.height); bin = nhiPhanCucBo(g, c.width, c.height); }
  const w = c.width; const h = c.height;
  const gNet = lamNet(g, w, h);
  const GAP = Math.max(3, Math.round(w * 0.004));
  const rowD = new Uint32Array(h); const colD = new Uint32Array(w);
  for (let y = 0; y < h; y++) { let best = 0; let cur = 0; let gap = 0; const o = y * w; for (let x = 0; x < w; x++) { if (bin[o + x]) { cur += 1 + gap; gap = 0; } else if (cur && ++gap > GAP) { if (cur > best) best = cur; cur = 0; gap = 0; } } rowD[y] = Math.max(best, cur); }
  for (let x = 0; x < w; x++) { let best = 0; let cur = 0; let gap = 0; for (let y = 0; y < h; y++) { if (bin[y * w + x]) { cur += 1 + gap; gap = 0; } else if (cur && ++gap > GAP) { if (cur > best) best = cur; cur = 0; gap = 0; } } colD[x] = Math.max(best, cur); }
  const hl = gomVach(rowD, 0.4 * w); const vl = gomVach(colD, 0.3 * h);
  const hang = []; for (let i = 0; i + 1 < hl.length; i++) if (hl[i + 1] - hl[i] > 10) hang.push([hl[i], hl[i + 1]]);
  const cot = []; for (let i = 0; i + 1 < vl.length; i++) if (vl[i + 1] - vl[i] > 12) cot.push([vl[i], vl[i + 1]]);
  if (hang.length < 3 || cot.length < 2) return null;
  { // dòng cuối bị cắt dở (ảnh chụp thiếu đường kẻ đáy): thêm một dòng ảo nếu còn đủ chỗ
    const cm = [...hang.map((r) => r[1] - r[0])].sort((p, q) => p - q)[Math.floor(hang.length / 2)]; const cuoi = hang[hang.length - 1][1];
    if (h - cuoi > cm * 0.5) hang.push([cuoi, Math.min(h - 1, cuoi + cm)]);
  }
  const worker = await layCongNhan(null, 'vie');
  // cắt ô: chỉ bỏ dải sát đường kẻ (không xoá nét chữ chạm mép như catO, vì chữ trong bảng này nằm sát đường kẻ: dấu và chân chữ g, y dễ bị cắt mất)
  const cat = (x0, y0, x1, y1) => {
    const cw = Math.round(x1 - x0); const ch = Math.round(y1 - y0); if (cw < 8 || ch < 8) return null;
    const k = 64 / ch; const pad = 20; const o = document.createElement('canvas'); o.width = Math.round(cw * k) + pad * 2; o.height = 64 + pad * 2;
    const cx = o.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, o.width, o.height);
    const t = document.createElement('canvas'); t.width = cw; t.height = ch; const tc = t.getContext('2d'); const im = tc.createImageData(cw, ch);
    let toi = 0;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const v = gNet[(Math.round(y0) + y) * w + Math.round(x0) + x]; const q = (y * cw + x) * 4; im.data[q] = im.data[q + 1] = im.data[q + 2] = v; im.data[q + 3] = 255; if (v < 110) toi++; }
    if (toi < cw * ch * 0.004) return null; // ô trống
    tc.putImageData(im, 0, 0); cx.imageSmoothingQuality = 'high'; cx.drawImage(t, pad, pad, Math.round(cw * k), 64);
    return o;
  };
  const dong = [];
  for (let r = 0; r < hang.length; r++) {
    const o = [];
    for (let kk = 0; kk < cot.length; kk++) {
      const le = 3; const [x0, x1] = cot[kk]; const [y0, y1] = hang[r];
      const cv = cat(x0 + le, y0 + le, x1 - le, y1 - le);
      if (!cv) { o.push(''); continue; }
      await worker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '7', preserve_interword_spaces: '1' });
      o.push(((await worker.recognize(cv)).data.text || '').replace(/\s+/g, ' ').trim());
    }
    dong.push(o);
    if (baoTienDo) baoTienDo(Math.round(((r + 1) / hang.length) * 100));
  }
  await worker.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '', preserve_interword_spaces: '1' });
  return dong;
}

/** Xoá đường kẻ bảng (dải tối dài quá nửa chiều ngang/dọc) để đọc chữ theo dòng không bị vướng khung. */
export function xoaDuongKe(c) {
  const w = c.width; const h = c.height; const x = c.getContext('2d', { willReadFrequently: true });
  const d = x.getImageData(0, 0, w, h); const p = d.data; const toi = (i) => p[i * 4] < 128;
  const xoaHang = []; const xoaCot = [];
  for (let y = 0; y < h; y++) { let n = 0; for (let k = 0; k < w; k++) if (toi(y * w + k)) n++; if (n > w * 0.5) xoaHang.push(y); }
  for (let k = 0; k < w; k++) { let n = 0; for (let y = 0; y < h; y++) if (toi(y * w + k)) n++; if (n > h * 0.5) xoaCot.push(k); }
  const trang = (i) => { p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = 255; };
  for (const y of xoaHang) for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy >= 0 && yy < h) for (let k = 0; k < w; k++) trang(yy * w + k); }
  for (const k of xoaCot) for (let dx = -1; dx <= 1; dx++) { const kk = k + dx; if (kk >= 0 && kk < w) for (let y = 0; y < h; y++) trang(y * w + kk); }
  x.putImageData(d, 0, 0);
  return c;
}

/** Đọc toàn bộ chữ trên ảnh; trả về văn bản nhiều dòng. baoTienDo(0–100) để hiện tiến độ. */
export async function docChuTuAnh(file, baoTienDo, ngonNgu = 'eng') {
  const c = await chuanBiAnh(file);
  const w = await layCongNhan(baoTienDo, ngonNgu);
  await w.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '', preserve_interword_spaces: '1' }); // trả về chế độ đọc cả trang (đọc từng ô trước đó để lại chế độ 1 dòng)
  const { data } = await w.recognize(c);
  return data.text || '';
}

/** Đọc chữ trên ảnh theo từng dòng; mỗi dòng tách thành các ô ở chỗ có khoảng trống rộng (giữa các cột của bảng). */
export async function docDongTuAnh(file, baoTienDo, ngonNgu = 'eng', { xoaKe = false } = {}) {
  let c = await chuanBiAnh(file);
  if (xoaKe) c = xoaDuongKe(c);
  const w = await layCongNhan(baoTienDo, ngonNgu);
  await w.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '', preserve_interword_spaces: '1' }); // trả về chế độ đọc cả trang (đọc từng ô trước đó để lại chế độ 1 dòng)
  const { data } = await w.recognize(c);
  const dong = [];
  for (const l of data.lines || []) {
    const ws = (l.words || []).filter((x) => x.text && x.text.trim()).sort((a, b) => a.bbox.x0 - b.bbox.x0);
    if (!ws.length) continue;
    const cao = [...ws.map((x) => x.bbox.y1 - x.bbox.y0)].sort((a, b) => a - b)[Math.floor(ws.length / 2)] || 20;
    const o = [[ws[0].text]];
    for (let i = 1; i < ws.length; i++) { if (ws[i].bbox.x0 - ws[i - 1].bbox.x1 > cao * 1.0) o.push([ws[i].text]); else o.at(-1).push(ws[i].text); }
    dong.push(o.map((t) => t.join(' ')));
  }
  return dong.length ? dong : String(data.text || '').split(String.fromCharCode(10)).filter((x) => x.trim()).map((x) => [x]);
}

// Dùng lại cho module đọc biên bản vệ sinh (doc-bien-ban.js)
export { chuanBiAnh, xamTuCanvas, lamMo3, lamNet, nhiPhanCucBo, uocLuongGoc, xoayCanvas, catO, layCongNhan, gomVach, REGEX_LOP };
