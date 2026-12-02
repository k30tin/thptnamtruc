// ĐỌC ẢNH CHỤP "BIÊN BẢN KIỂM TRA VỆ SINH, BẢO VỆ CSVC" (mẫu in sẵn 33 lớp, người kiểm tra ghi tay vào lớp vi phạm).
// Chữ viết tay không đọc chính xác được, nên máy làm việc chắc chắn hơn: tìm khung bảng, xác định từng dòng là lớp nào,
// rồi đo xem ô "Nội dung vi phạm" của dòng đó CÓ CHỮ VIẾT hay để trống. Dòng có chữ = lớp vi phạm.
// Mỗi dòng có chữ được cắt kèm hình nhỏ của ô để người duyệt liếc qua. Chạy trên trình duyệt, không cần Internet.
import { chuanBiAnh, xamTuCanvas, lamMo3, lamNet, nhiPhanCucBo, uocLuongGoc, xoayCanvas, catO, layCongNhan, gomVach, REGEX_LOP } from './ocr-bang.js';

const DS_LOP = [];
for (const k of [10, 11, 12]) for (let i = 1; i <= 11; i++) DS_LOP.push(`${k}A${i}`);

/** Vị trí các đường kẻ dọc trong một dải ngang [y0, y1). */
function vachDoc(bin, w, y0, y1) {
  const p = new Float32Array(w); const H = y1 - y0;
  for (let y = y0; y < y1; y++) { const o = y * w; for (let x = 0; x < w; x++) p[x] += bin[o + x]; }
  return gomVach(p, 0.6 * H);
}
/** Vị trí các đường kẻ ngang trong một dải dọc [x0, x1). */
function vachNgang(bin, w, h, x0, x1) {
  const p = new Float32Array(h); const W = x1 - x0;
  for (let y = 0; y < h; y++) { const o = y * w; let s = 0; for (let x = x0; x < x1; x++) s += bin[o + x]; p[y] = s; }
  return gomVach(p, 0.6 * W);
}
/** Đường kẻ ngang trong dải giữa hai đường kẻ dọc d0, d1 (dải bám theo độ nghiêng của đường kẻ dọc, chỉ lấy phần giữa cột). */
function vachNgangBam(bin, w, h, xAt, d0, d1) {
  const p = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    const a = xAt(d0, y); const b = xAt(d1, y); const m = (b - a) * 0.2;
    const x0 = Math.max(0, Math.round(a + m)); const x1 = Math.min(w, Math.round(b - m)); const o = y * w; let t = 0;
    if (x1 - x0 < 25) continue; // phần cột bị cắt khỏi ảnh (chụp lệch) thì không đo
    for (let x = x0; x < x1; x++) t += bin[o + x];
    p[y] = t / (x1 - x0);
  }
  return gomVach(p, 0.6);
}
/** Gom các vị trí gần nhau (≤ tol) thành cụm. */
function gomCum(ds, tol) {
  const s = [...ds].sort((a, b) => a.v - b.v); const cum = [];
  for (const d of s) { const c = cum.at(-1); if (c && d.v - c.at(-1).v <= tol) c.push(d); else cum.push([d]); }
  return cum;
}
const trungVi = (a) => { const s = [...a].sort((p, q) => p - q); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/**
 * Trả về { ok, loi, dong:[{lop, coGhi, tiLe, anhO, nghiNgo}], canhBao }.
 * baoTienDo(0–100).
 */
export async function docBienBanVeSinh(file, baoTienDo = () => {}) {
  let c = await chuanBiAnh(file);
  let g = lamMo3(xamTuCanvas(c), c.width, c.height); let bin = nhiPhanCucBo(g, c.width, c.height);
  const goc = uocLuongGoc(bin, c.width, c.height);
  if (Math.abs(goc) >= 0.2) { c = xoayCanvas(c, goc); g = lamMo3(xamTuCanvas(c), c.width, c.height); bin = nhiPhanCucBo(g, c.width, c.height); }
  const w = c.width; const h = c.height; const canhBao = [];
  baoTienDo(10);

  // 1) Đường kẻ dọc: đo ở 5 dải ngang, gom cụm, khớp đường thẳng x = a + b·y (chịu được ảnh chụp chéo)
  const daiCao = Math.round(h * 0.03); const mau = []; // dải thấp để đường kẻ hơi nghiêng vẫn gần như thẳng đứng trong dải
  for (const t of [0.25, 0.34, 0.43, 0.52, 0.61, 0.7, 0.79]) { const y0 = Math.round(h * t); for (const x of vachDoc(bin, w, y0, Math.min(h, y0 + daiCao))) mau.push({ v: x, y: y0 + daiCao / 2 }); }
  const cumDoc = gomCum(mau, Math.round(w * 0.02)).filter((cm) => cm.length >= 3);
  const duongDoc = cumDoc.map((cm) => {
    const n = cm.length; const my = cm.reduce((s, d) => s + d.y, 0) / n; const mx = cm.reduce((s, d) => s + d.v, 0) / n;
    const b = cm.reduce((s, d) => s + (d.y - my) * (d.v - mx), 0) / Math.max(1e-6, cm.reduce((s, d) => s + (d.y - my) ** 2, 0));
    return { a: mx - b * my, b, xGiua: mx };
  }).sort((p, q) => p.xGiua - q.xGiua);
  if (duongDoc.length < 4) return { ok: false, loi: 'Không thấy khung bảng của biên bản (các đường kẻ dọc). Hãy chụp thẳng, đủ sáng, thấy trọn bảng.', canhBao, dong: [] };
  const xAt = (d, y) => d.a + d.b * y;
  // cột rộng nhất = "Nội dung vi phạm"; bên trái là cột "Lớp"; bên phải là "Số điểm trừ"
  let k = 0; let rong = 0;
  for (let i = 0; i + 1 < duongDoc.length; i++) { const r = duongDoc[i + 1].xGiua - duongDoc[i].xGiua; if (r > rong) { rong = r; k = i; } }
  if (k < 1) return { ok: false, loi: 'Không nhận ra cột "Lớp" bên trái cột "Nội dung vi phạm". Hãy chụp đủ cả lề trái của bảng.', canhBao, dong: [] };
  const L0 = duongDoc[k - 1]; const L1 = duongDoc[k]; const N1 = duongDoc[k + 1]; const D1 = duongDoc[k + 2] || null;

  // 2) Đường kẻ ngang: giấy kẻ dòng thường bị cong, chụp chéo, cột Lớp có khi bị cắt khỏi ảnh.
  //    Vì vậy đo ở nhiều đoạn ngắn dọc cột "Nội dung vi phạm", rồi nối các đoạn thành từng đường (theo dõi độ cong).
  const yMid = h / 2;
  const KD = 14; const diemDoan = []; // diemDoan[k] = các tâm đường kẻ trong đoạn k
  const xDoan = (k, y) => { const a = xAt(L1, y); const bb = xAt(N1, y); return [a + (bb - a) * (0.03 + 0.07 * k), a + (bb - a) * (0.03 + 0.07 * k + 0.06)]; };
  for (let k = 0; k < KD; k++) {
    const p = new Float32Array(h);
    for (let y = 0; y < h; y++) {
      const [xa, xb] = xDoan(k, y); const x0 = Math.max(0, Math.round(xa)); const x1 = Math.min(w, Math.round(xb)); if (x1 - x0 < 20) continue;
      let t = 0; const o = y * w; for (let x = x0; x < x1; x++) t += bin[o + x]; p[y] = t / (x1 - x0);
    }
    diemDoan.push(gomVach(p, 0.55).map((y) => ({ y, x: (xDoan(k, y)[0] + xDoan(k, y)[1]) / 2 })));
  }
  const dsDuong = []; // mỗi đường: { pts:[{x,y}] }
  for (let k = 0; k < KD; k++) {
    for (const d of diemDoan[k]) {
      let tot = null; let kc = 1e9;
      for (const ln of dsDuong) {
        const cuoi = ln.pts.at(-1); const dx = d.x - cuoi.x; if (dx <= 0) continue;
        const du = cuoi.y + (ln.heSo || 0) * dx; const sai = Math.abs(d.y - du);
        if (sai < kc && sai < 14 + 0.02 * dx) { kc = sai; tot = ln; }
      }
      if (tot) { const cuoi = tot.pts.at(-1); tot.heSo = (d.y - cuoi.y) / (d.x - cuoi.x); tot.pts.push(d); } else dsDuong.push({ pts: [d], heSo: 0 });
    }
  }
  const duong = dsDuong.filter((ln) => ln.pts.length >= 5);
  for (const ln of duong) { const P = ln.pts; ln.doDoc = (P.at(-1).y - P[0].y) / Math.max(1, P.at(-1).x - P[0].x); }
  for (let i = duong.length - 1; i >= 0; i--) if (Math.abs(duong[i].doDoc) > 0.3) duong.splice(i, 1);
  const yAt = (ln, x) => { // nội suy theo các đoạn, ngoài vùng đo thì kéo dài theo độ doDoc chung
    const P = ln.pts; if (x <= P[0].x) return P[0].y + ln.doDoc * (x - P[0].x); if (x >= P.at(-1).x) return P.at(-1).y + ln.doDoc * (x - P.at(-1).x);
    for (let i = 0; i + 1 < P.length; i++) if (x <= P[i + 1].x) return P[i].y + ((P[i + 1].y - P[i].y) * (x - P[i].x)) / (P[i + 1].x - P[i].x);
    return P.at(-1).y;
  };
  for (const ln of duong) { const P = ln.pts; ln.doDoc = (P.at(-1).y - P[0].y) / Math.max(1, P.at(-1).x - P[0].x); }
  const xGiuaND = (xAt(L1, yMid) + xAt(N1, yMid)) / 2;
  duong.sort((p, q) => yAt(p, xGiuaND) - yAt(q, xGiuaND));
  const caoHang = trungVi(duong.slice(1).map((ln, i) => yAt(ln, xGiuaND) - yAt(duong[i], xGiuaND)).filter((d) => d > 8));
  const hang = [];
  for (let i = 0; i + 1 < duong.length; i++) {
    const d = yAt(duong[i + 1], xGiuaND) - yAt(duong[i], xGiuaND);
    if (d > caoHang * 0.6 && d < caoHang * 1.6) hang.push([{ ln: duong[i] }, { ln: duong[i + 1] }]);
  }
  if (hang.length < 12) return { ok: false, loi: `Máy chỉ thấy ${hang.length} dòng kẻ của bảng (cần khoảng 33). Ảnh có thể mờ, nghiêng nhiều hoặc bị cắt mất bảng.`, canhBao, dong: [] };
  baoTienDo(25);

  // 3) Dòng nào là lớp nào: đọc chữ in ở cột Lớp, khớp với thứ tự 10A1 → 12A11 in sẵn trên mẫu
  const gNet = lamNet(g, w, h); const worker = await layCongNhan(null);
  await worker.setParameters({ tessedit_char_whitelist: 'A0123456789IlOSBZ|', tessedit_pageseg_mode: '7' });
  const NHAM = { I: '1', l: '1', '|': '1', O: '0', S: '5', B: '8', Z: '2' };
  const doc = [];
  for (let i = 0; i < hang.length; i++) {
    const [t, b] = hang[i]; let txt = '';
    try {
      const yg = (yAt(t.ln, xGiuaND) + yAt(b.ln, xGiuaND)) / 2;
      const x0 = Math.max(0, Math.round(xAt(L0, yg) + 4)); const x1 = Math.min(w, Math.round(xAt(L1, yg) - 4));
      if (x1 - x0 >= 30) { // cột Lớp còn trong ảnh (chụp lệch thì cột này có thể bị cắt)
        const yt = Math.round(yAt(t.ln, (x0 + x1) / 2) + 4); const yb = Math.round(yAt(b.ln, (x0 + x1) / 2) - 4);
        if (yb - yt >= 12 && yt >= 0 && yb < h) { const { data } = await worker.recognize(catO(gNet, w, x0, yt, x1, yb)); txt = data.text || ''; }
      }
    } catch { txt = ''; }
    doc.push([...txt.replace(/\s+/g, '')].map((ch) => NHAM[ch] ?? ch).join(''));
    baoTienDo(25 + Math.round((i / hang.length) * 55));
  }
  try { window.__bbDebug = { w, h, goc, soHang: hang.length, doc, duongDoc: duongDoc.length, caoHang, soDuong: duong.length }; } catch { /* chỉ để gỡ lỗi */ }
  let lech = 0; let khop = -1;
  for (let o = -10; o <= 10; o++) { let n = 0; for (let i = 0; i < hang.length; i++) if (DS_LOP[i - o] && doc[i] === DS_LOP[i - o]) n++; if (n > khop) { khop = n; lech = o; } }
  if (khop < 3) {
    if (hang.length === 34 || hang.length === 33) { lech = hang.length - 33; canhBao.push('Máy không đọc rõ tên lớp in trên biên bản, đã gán theo thứ tự 10A1 → 12A11 của mẫu. Hãy kiểm tra.'); }
    else return { ok: false, loi: 'Không nhận ra tên các lớp trên biên bản. Hãy chụp gần và rõ hơn.', canhBao, dong: [] };
  }

  // 4a) Mặt nạ đường kẻ ngang: đoạn tối nằm ngang rất dài là đường kẻ (kể cả khi ảnh chụp chéo), không phải chữ viết
  const dKe = Math.round(w * 0.07); const ke = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const o = y * w; let a = -1; for (let x = 0; x <= w; x++) { const d = x < w && bin[o + x]; if (d && a < 0) a = x; else if (!d && a >= 0) { if (x - a >= dKe) ke.fill(1, o + a, o + x); a = -1; } } }
  // nới mặt nạ thêm 2 điểm ảnh trên/dưới để bắt cả viền mờ của đường kẻ
  const ke2 = Uint8Array.from(ke); for (let y = 2; y < h - 2; y++) for (let x = 0; x < w; x++) if (ke[(y - 2) * w + x] || ke[(y - 1) * w + x] || ke[(y + 1) * w + x] || ke[(y + 2) * w + x]) ke2[y * w + x] = 1;
  // 4) Đo mực trong ô "Nội dung vi phạm" của từng lớp (bỏ phần sát đường kẻ để khỏi tính nhầm đường kẻ)
  // Đo "lượng chữ" trong ô: chỉ cộng các nét liền khối có chiều cao giống chữ viết (≥ 28% chiều cao dòng),
  // nên vết bẩn nhỏ, hạt nhiễu, mẩu đường kẻ không bị tính; chữ ngắn như "Bẩn" vẫn đủ.
  const doMuc = (t, b, dTrai, dPhai, le) => {
    const yG = (yAt(t.ln, xGiuaND) + yAt(b.ln, xGiuaND)) / 2; const xa = Math.max(0, Math.round(xAt(dTrai, yG) + le)); const xb = Math.min(w, Math.round(xAt(dPhai, yG) - le));
    const cw = xb - xa; if (cw < 10) return { tiLe: 0, chu: 0 };
    let yTop = h; let yBot = 0;
    for (const x of [xa, xb]) { yTop = Math.min(yTop, yAt(t.ln, x)); yBot = Math.max(yBot, yAt(b.ln, x)); }
    yTop = Math.max(0, Math.round(yTop)); yBot = Math.min(h - 1, Math.round(yBot)); const ch = yBot - yTop; if (ch < 6) return { tiLe: 0, chu: 0 };
    const m = new Uint8Array(cw * ch); let dienTich = 0;
    for (let x = 0; x < cw; x++) {
      const yt = yAt(t.ln, xa + x); const yb = yAt(b.ln, xa + x); const le2 = (yb - yt) * 0.15;
      for (let y = 0; y < ch; y++) { const Y = yTop + y; if (Y < yt + le2 || Y > yb - le2) continue; dienTich++; const q = Y * w + xa + x; if (bin[q] && !ke2[q]) m[y * cw + x] = 1; }
    }
    // thành phần liên thông 8 hướng
    const nhan = new Int32Array(cw * ch); const st = []; let chu = 0; let id = 0;
    for (let i = 0; i < m.length; i++) {
      if (!m[i] || nhan[i]) continue; id++; st.push(i); nhan[i] = id; let n = 0; let y0 = ch; let y1 = 0; let x0 = cw; let x1 = 0;
      while (st.length) {
        const p = st.pop(); const x = p % cw; const y = (p / cw) | 0; n++; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; const yy = y + dy; if (xx < 0 || yy < 0 || xx >= cw || yy >= ch) continue; const q = yy * cw + xx; if (m[q] && !nhan[q]) { nhan[q] = id; st.push(q); } }
      }
      const rongC = x1 - x0 + 1; const caoC = y1 - y0 + 1; // mẩu đường kẻ (dài, mảnh, kể cả đoạn cong) không phải chữ viết
      const lamDuongKe = rongC > cw * 0.9 || (rongC > cw * 0.2 && rongC > caoC * 6);
      if (caoC >= caoHang * 0.28 && !lamDuongKe) chu += n;
    }
    return { tiLe: dienTich ? chu / dienTich : 0, chu };
  };
  const dong = [];
  for (let i = 0; i < hang.length; i++) {
    const lop = DS_LOP[i - lech]; if (!lop) continue;
    const [t, b] = hang[i];
    const mm = doMuc(t, b, L1, N1, 10);
    { const xa_ = xAt(L1, yMid) + 10; const xb_ = xAt(N1, yMid) - 10; t.yl = Math.min(yAt(t.ln, xa_), yAt(t.ln, xGiuaND), yAt(t.ln, xb_)); t.yr = t.yl; b.yl = Math.max(yAt(b.ln, xa_), yAt(b.ln, xGiuaND), yAt(b.ln, xb_)); b.yr = b.yl; }
    dong.push({ lop, tiLe: mm.tiLe, chu: mm.chu, lopDoc: doc[i], t, b });
  }
  const motChu = caoHang * caoHang * 0.06; // diện tích mực của khoảng 1–2 chữ cái viết tay
  try { window.__bbDebug.chu = dong.map((x) => [x.lop, Math.round(x.chu / motChu * 100) / 100]); } catch { /* gỡ lỗi */ }
  for (const x of dong) {
    x.coGhi = x.chu >= motChu;
    x.nghiNgo = !x.coGhi && x.chu >= motChu * 0.4; // nét nhỏ: có thể là dấu, chữ rất ngắn hoặc vết bẩn
    if (x.coGhi && x.lopDoc && REGEX_LOP.test(x.lopDoc) && x.lopDoc !== x.lop) x.nghiNgo = true; // chữ in đọc ra lớp khác: kiểm tra lại lớp
    if (x.coGhi || x.nghiNgo) { // cắt hình ô chữ viết tay để người duyệt xem nhanh
      const yt = Math.min(x.t.yl, x.t.yr); const yb = Math.max(x.b.yl, x.b.yr); const cao = yb - yt;
      const xa = Math.max(0, xAt(L1, (yt + yb) / 2)); const xb = Math.min(w, D1 ? xAt(D1, (yt + yb) / 2) : xAt(N1, (yt + yb) / 2));
      const o = document.createElement('canvas'); o.width = Math.round(Math.min(900, xb - xa)); o.height = Math.round(o.width * ((cao * 1.6) / (xb - xa)));
      o.getContext('2d').drawImage(c, xa, yt - cao * 0.3, xb - xa, cao * 1.6, 0, 0, o.width, o.height);
      x.anhO = o.toDataURL('image/jpeg', 0.8);
    }
    delete x.t; delete x.b; delete x.lopDoc; delete x.chu;
  }
  if (dong.length < 33) { const co_ = new Set(dong.map((x) => x.lop)); const thieu = DS_LOP.filter((l) => !co_.has(l)); canhBao.push(`Ảnh chỉ thấy ${dong.length}/33 lớp (không thấy: ${thieu.join(', ')}). Các lớp này coi như không có ghi; nếu bảng còn dòng chưa chụp thì chụp thêm ảnh phần còn lại rồi tải lên tiếp.`); }
  if (dong.some((x) => x.nghiNgo)) canhBao.push('Có dòng máy chưa chắc (đánh dấu ⚠), hãy xem hình ô bên cạnh.');
  baoTienDo(100);
  return { ok: true, dong, canhBao, gocNghieng: goc };
}
