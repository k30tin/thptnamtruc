// ĐỌC ẢNH CHỤP BẢNG "TỔNG HỢP HỌC SINH VI PHẠM NỀ NẾP" (mỗi tờ một khối, 11 lớp; cột: Lớp | Đi muộn | Trang phục | Vệ sinh | Nghỉ học | Mũ BH | Khác).
// Chữ viết tay (tên học sinh) không đọc chính xác được nên máy làm việc chắc chắn hơn: tìm khung bảng, biết dòng nào là lớp nào,
// rồi đo xem từng ô CÓ CHỮ VIẾT hay để trống. Ô có chữ được cắt thành hình nhỏ để người duyệt đếm số học sinh và gõ số.
// Chạy ngay trên trình duyệt, không cần Internet, không cần AI, không gửi ảnh đi đâu.
import { chuanBiAnh, xamTuCanvas, lamMo3, lamNet, nhiPhanCucBo, uocLuongGoc, xoayCanvas, catO, layCongNhan, gomVach } from './ocr-bang.js';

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
/** Gom các vị trí gần nhau (≤ tol) thành cụm. */
function gomCum(ds, tol) {
  const s = [...ds].sort((a, b) => a.v - b.v); const cum = [];
  for (const d of s) { const c = cum.at(-1); if (c && d.v - c.at(-1).v <= tol) c.push(d); else cum.push([d]); }
  return cum;
}
const trungVi = (a) => { const s = [...a].sort((p, q) => p - q); return s.length ? s[Math.floor(s.length / 2)] : 0; };

export const COT_NEN_NEP = [
  { cot: 'di_muon', ma: 'MUON_KP', ten: 'Đi muộn' },
  { cot: 'trang_phuc', ma: 'TRANG_PHUC', ten: 'Trang phục' },
  { cot: 've_sinh', ma: 'TRUC_NHAT', ten: 'Vệ sinh' },
  { cot: 'nghi_hoc', ma: 'NGHI_KP', ten: 'Nghỉ học' },
  { cot: 'mu_bh', ma: 'MU_BH', ten: 'Mũ BH' },
];
const SO_DONG = 11;

/**
 * Trả về { ok, loi, khoi (10|11|12|null), dong:[{idx, cot, ma, coGhi, nghiNgo, anhO}], khac:[{idx, anhO}], canhBao }.
 * idx = 1..11 là số thứ tự lớp trong khối (lớp = khối + "A" + idx). baoTienDo(0–100).
 */
export async function docBangNenNep(file, baoTienDo = () => {}) {
  let c = await chuanBiAnh(file);
  let g = lamMo3(xamTuCanvas(c), c.width, c.height); let bin = nhiPhanCucBo(g, c.width, c.height);
  const goc = uocLuongGoc(bin, c.width, c.height);
  if (Math.abs(goc) >= 0.2) { c = xoayCanvas(c, goc); g = lamMo3(xamTuCanvas(c), c.width, c.height); bin = nhiPhanCucBo(g, c.width, c.height); }
  const w = c.width; const h = c.height; const canhBao = [];
  baoTienDo(10);

  // 1) Đường kẻ dọc: đo ở nhiều dải ngang, gom cụm, khớp đường thẳng x = a + b·y (chịu được ảnh chụp chéo)
  const daiCao = Math.round(h * 0.03); const mau = [];
  for (const t of [0.25, 0.34, 0.43, 0.52, 0.61, 0.7, 0.79]) { const y0 = Math.round(h * t); for (const x of vachDoc(bin, w, y0, Math.min(h, y0 + daiCao))) mau.push({ v: x, y: y0 + daiCao / 2 }); }
  const cumDoc = gomCum(mau, Math.round(w * 0.02)).filter((cm) => cm.length >= 3);
  const duongDoc = cumDoc.map((cm) => {
    const n = cm.length; const my = cm.reduce((s, d) => s + d.y, 0) / n; const mx = cm.reduce((s, d) => s + d.v, 0) / n;
    const b = cm.reduce((s, d) => s + (d.y - my) * (d.v - mx), 0) / Math.max(1e-6, cm.reduce((s, d) => s + (d.y - my) ** 2, 0));
    return { a: mx - b * my, b, xGiua: mx };
  }).sort((p, q) => p.xGiua - q.xGiua);
  const loiKhung = (m) => ({ ok: false, loi: m, canhBao, dong: [], khac: [], khoi: null });
  if (duongDoc.length < 6) return loiKhung('Không thấy khung bảng (các đường kẻ dọc). Hãy chụp thẳng, đủ sáng, thấy trọn bảng.');
  const xAt = (d, y) => d.a + d.b * y;
  // cột rộng nhất = "Đi muộn"; bên trái nó là cột "Lớp"
  let k = 0; let rong = 0;
  for (let i = 0; i + 1 < duongDoc.length; i++) { const r = duongDoc[i + 1].xGiua - duongDoc[i].xGiua; if (r > rong) { rong = r; k = i; } }
  if (k < 1) return loiKhung('Không nhận ra cột "Lớp" bên trái cột "Đi muộn". Hãy chụp đủ cả lề trái của bảng.');
  if (duongDoc.length < k + 6) return loiKhung('Chỉ thấy một phần các cột (cần đủ từ Lớp đến Mũ BH). Hãy chụp trọn bảng, không cắt mất lề phải.');
  const D = (j) => duongDoc[k + j]; // D(-1)=trái cột Lớp, D(0)=Lớp|Đi muộn, …, D(5)=Mũ BH|Khác, D(6)=lề phải (có thể thiếu)
  const L0 = D(-1); const L1 = D(0);

  // 2) Đường kẻ ngang: đo trong cột Lớp (trái) và cột Mũ BH (phải), ghép cặp theo thứ tự
  const yMid = h / 2;
  const dai = (d0, d1) => { const x0 = xAt(d0, yMid); const x1 = xAt(d1, yMid); const m = (x1 - x0) * 0.2; return [Math.round(x0 + m), Math.round(x1 - m)]; };
  const [lx0, lx1] = dai(L0, L1); const [rx0, rx1] = dai(D(4), D(5));
  const yTrai = vachNgang(bin, w, h, lx0, lx1); const yPhai = vachNgang(bin, w, h, rx0, rx1);
  const xTrai = (lx0 + lx1) / 2; const xPhai = (rx0 + rx1) / 2;
  const caoHang = trungVi(yTrai.slice(1).map((y, i) => y - yTrai[i]).filter((d) => d > 8));
  let cap = [];
  for (const yl of yTrai) {
    let tot = null; for (const yr of yPhai) if (Math.abs(yr - yl) < caoHang * 0.6 && (!tot || Math.abs(yr - yl) < Math.abs(tot - yl))) tot = yr;
    cap.push({ yl, yr: tot ?? yl, coDoi: tot != null });
  }
  // đường kẻ thật chạy suốt chiều ngang nên có "bạn" ở cột Mũ BH; vệt chữ in trong cột Lớp thì không → loại (nếu còn đủ dòng)
  const thatSu = cap.filter((x) => x.coDoi); if (thatSu.length >= SO_DONG + 1) cap = thatSu;
  const hang = [];
  for (let i = 0; i + 1 < cap.length; i++) { const d = cap[i + 1].yl - cap[i].yl; if (d > caoHang * 0.6 && d < caoHang * 1.6) hang.push([cap[i], cap[i + 1]]); }
  if (hang.length < SO_DONG) return loiKhung(`Chỉ thấy ${hang.length} dòng kẻ của bảng (cần ${SO_DONG} lớp). Hãy chụp trọn và rõ cả bảng.`);
  const hang11 = hang.slice(-SO_DONG); // bỏ dòng tiêu đề (nếu bị tính là một dòng)
  if (hang.length > SO_DONG + 1) canhBao.push(`Máy thấy ${hang.length} dòng kẻ (mẫu có ${SO_DONG} lớp + tiêu đề). Hãy kiểm tra lớp ở từng dòng.`);
  baoTienDo(25);

  // 3) Khối nào: đọc chữ in ở cột Lớp (10A…, 11A…, 12A…) rồi bỏ phiếu
  const gNet = lamNet(g, w, h); const worker = await layCongNhan(null);
  await worker.setParameters({ tessedit_char_whitelist: 'A0123456789IlOSBZ|', tessedit_pageseg_mode: '7' });
  const NHAM = { I: '1', l: '1', '|': '1', O: '0', S: '5', B: '8', Z: '2' };
  const phieu = { 10: 0, 11: 0, 12: 0 };
  for (let i = 0; i < hang11.length; i++) {
    const [t, b] = hang11[i]; const yg = (t.yl + b.yl) / 2;
    const o = catO(gNet, w, xAt(L0, yg) + 4, t.yl + 4, xAt(L1, yg) - 4, b.yl - 4);
    const { data } = await worker.recognize(o);
    const s = [...(data.text || '').replace(/\s+/g, '')].map((ch) => NHAM[ch] ?? ch).join('');
    const m = s.match(/^(10|11|12)A/); if (m) phieu[m[1]]++;
    baoTienDo(25 + Math.round((i / hang11.length) * 35));
  }
  const khoiTot = Object.entries(phieu).sort((p, q) => q[1] - p[1])[0];
  const khoi = khoiTot[1] >= 3 ? Number(khoiTot[0]) : null;
  if (!khoi) canhBao.push('Máy không đọc được khối (10/11/12) in trên bảng, sếp chọn khối ở nút bên dưới.');

  // 4) Mặt nạ đường kẻ ngang (đoạn tối nằm ngang rất dài là đường kẻ, không phải chữ viết)
  const dKe = Math.round(w * 0.07); const ke = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { const o = y * w; let a = -1; for (let x = 0; x <= w; x++) { const d = x < w && bin[o + x]; if (d && a < 0) a = x; else if (!d && a >= 0) { if (x - a >= dKe) ke.fill(1, o + a, o + x); a = -1; } } }
  const ke2 = Uint8Array.from(ke); for (let y = 2; y < h - 2; y++) for (let x = 0; x < w; x++) if (ke[(y - 2) * w + x] || ke[(y - 1) * w + x] || ke[(y + 1) * w + x] || ke[(y + 2) * w + x]) ke2[y * w + x] = 1;
  // Đo "lượng chữ" trong ô: chỉ cộng các nét liền khối có chiều cao giống chữ viết (≥ 28% chiều cao dòng) → vết bẩn, nhiễu không bị tính.
  const doMuc = (t, b, dTrai, dPhai, le) => {
    const yG = (t.yl + b.yl) / 2; const xa = Math.round(xAt(dTrai, yG) + le); const xb = Math.round(xAt(dPhai, yG) - le);
    const yTop = Math.round(Math.min(t.yl, t.yr)); const yBot = Math.round(Math.max(b.yl, b.yr));
    const cw = xb - xa; const ch = yBot - yTop; if (cw < 10 || ch < 6) return 0;
    const m = new Uint8Array(cw * ch);
    for (let x = 0; x < cw; x++) {
      const f = (xa + x - xTrai) / Math.max(1, xPhai - xTrai);
      const yt = t.yl + (t.yr - t.yl) * f; const yb = b.yl + (b.yr - b.yl) * f; const le2 = (yb - yt) * 0.15;
      for (let y = 0; y < ch; y++) { const Y = yTop + y; if (Y < yt + le2 || Y > yb - le2) continue; const q = Y * w + xa + x; if (bin[q] && !ke2[q]) m[y * cw + x] = 1; }
    }
    const nhan = new Int32Array(cw * ch); const st = []; let chu = 0; let id = 0;
    for (let i = 0; i < m.length; i++) {
      if (!m[i] || nhan[i]) continue; id++; st.push(i); nhan[i] = id; let n = 0; let y0 = ch; let y1 = 0; let x0 = cw; let x1 = 0;
      while (st.length) {
        const p = st.pop(); const x = p % cw; const y = (p / cw) | 0; n++; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; const yy = y + dy; if (xx < 0 || yy < 0 || xx >= cw || yy >= ch) continue; const q = yy * cw + xx; if (m[q] && !nhan[q]) { nhan[q] = id; st.push(q); } }
      }
      if (y1 - y0 + 1 >= caoHang * 0.28 && x1 - x0 + 1 < cw * 0.9) chu += n;
    }
    return chu;
  };
  const cat = (t, b, dTrai, dPhai) => { // hình ô để người duyệt đếm số học sinh
    const yt = Math.min(t.yl, t.yr); const yb = Math.max(b.yl, b.yr); const cao = yb - yt; const ym = (yt + yb) / 2;
    const xa = Math.max(0, xAt(dTrai, ym)); const xb = Math.min(w, xAt(dPhai, ym));
    const o = document.createElement('canvas'); o.width = Math.round(Math.min(560, xb - xa)); o.height = Math.round(o.width * ((cao * 1.5) / (xb - xa)));
    o.getContext('2d').drawImage(c, xa, yt - cao * 0.25, xb - xa, cao * 1.5, 0, 0, o.width, o.height);
    return o.toDataURL('image/jpeg', 0.8);
  };
  const motChu = caoHang * caoHang * 0.06; // diện tích mực của khoảng 1–2 chữ cái viết tay
  const dong = []; const khac = []; const muc = [];
  for (let i = 0; i < hang11.length; i++) {
    const [t, b] = hang11[i]; muc.push([Math.round(t.yl), Math.round(b.yl)]);
    COT_NEN_NEP.forEach((ct, j) => {
      const chu = doMuc(t, b, D(j), D(j + 1), 8); muc[i].push(chu);
      const coGhi = chu >= motChu; const nghiNgo = !coGhi && chu >= motChu * 0.4;
      if (coGhi || nghiNgo) dong.push({ idx: i + 1, cot: ct.cot, ma: ct.ma, ten: ct.ten, coGhi, nghiNgo, anhO: cat(t, b, D(j), D(j + 1)) });
    });
    if (duongDoc.length >= k + 7 || xAt(D(5), (t.yl + b.yl) / 2) < w * 0.93) { // cột "Khác" (không tính điểm tự động, chỉ báo để nhập tay)
      const xr = duongDoc.length >= k + 7 ? D(6) : { a: w - 4, b: 0 };
      if (doMuc(t, b, D(5), xr, 8) >= motChu) khac.push({ idx: i + 1, anhO: cat(t, b, D(5), xr) });
    }
    baoTienDo(60 + Math.round((i / hang11.length) * 38));
  }
  if (dong.some((x) => x.nghiNgo)) canhBao.push('Có ô máy chưa chắc là có chữ (đánh dấu ⚠), hãy nhìn hình ô để quyết định.');
  baoTienDo(100);
  return { ok: true, khoi, dong, khac, canhBao, gocNghieng: goc, soHang: hang.length, muc, motChu: Math.round(motChu), caoHang, soDuongDoc: duongDoc.length };
}
