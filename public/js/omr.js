// ĐỌC Ô ĐÃ TÔ TRÊN ẢNH CHỤP PHIẾU (không cần AI, không cần Internet, chạy ngay trên trình duyệt).
// Các bước: tìm 4 ô vuông đen ở góc → nắn phẳng ảnh (phép biến đổi phối cảnh) → đo mức tô của từng ô tròn.
// Hàm thuần trên mảng ảnh xám, nên kiểm thử được bằng Node.

/** Thu nhỏ ảnh xám bằng trung bình vùng (area average). */
export function thuNho(gray, w, h, k) {
  if (k >= 1) return { g: gray, w, h, k: 1 };
  const nw = Math.max(1, Math.round(w * k)); const nh = Math.max(1, Math.round(h * k));
  const out = new Uint8Array(nw * nh);
  for (let y = 0; y < nh; y++) {
    const y0 = Math.floor(y / k); const y1 = Math.min(h, Math.max(y0 + 1, Math.floor((y + 1) / k)));
    for (let x = 0; x < nw; x++) {
      const x0 = Math.floor(x / k); const x1 = Math.min(w, Math.max(x0 + 1, Math.floor((x + 1) / k)));
      let s = 0; let n = 0;
      for (let yy = y0; yy < y1; yy++) { const r = yy * w; for (let xx = x0; xx < x1; xx++) { s += gray[r + xx]; n++; } }
      out[y * nw + x] = s / n;
    }
  }
  return { g: out, w: nw, h: nh, k: nw / w };
}

function tichPhan(g, w, h) {
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
  return I;
}
function trungBinhVung(I, w, h, x, y, r) {
  const x0 = Math.max(0, x - r); const y0 = Math.max(0, y - r); const x1 = Math.min(w, x + r + 1); const y1 = Math.min(h, y + r + 1);
  const W = w + 1;
  return (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
}

/** Ảnh nhị phân "tối" theo ngưỡng cục bộ (chịu được bóng đổ, ánh sáng không đều). */
function nhiPhan(g, w, h, cuaSo, tyLe = 0.78) {
  const I = tichPhan(g, w, h); const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = g[y * w + x] < tyLe * trungBinhVung(I, w, h, x, y, cuaSo) ? 1 : 0;
  return m;
}

function thanhPhanLienThong(m, w, h) {
  const nhan = new Int32Array(w * h); const ds = []; const st = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!m[i] || nhan[i]) continue;
    const id = ds.length + 1; let sp = 0; st[sp++] = i; nhan[i] = id;
    let dt = 0; let x0 = w; let y0 = h; let x1 = 0; let y1 = 0; let sx = 0; let sy = 0;
    while (sp) {
      const p = st[--sp]; const x = p % w; const y = (p / w) | 0;
      dt++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && m[p - 1] && !nhan[p - 1]) { nhan[p - 1] = id; st[sp++] = p - 1; }
      if (x < w - 1 && m[p + 1] && !nhan[p + 1]) { nhan[p + 1] = id; st[sp++] = p + 1; }
      if (y > 0 && m[p - w] && !nhan[p - w]) { nhan[p - w] = id; st[sp++] = p - w; }
      if (y < h - 1 && m[p + w] && !nhan[p + w]) { nhan[p + w] = id; st[sp++] = p + w; }
    }
    ds.push({ dt, x0, y0, x1, y1, bw: x1 - x0 + 1, bh: y1 - y0 + 1, cx: sx / dt, cy: sy / dt });
  }
  return ds;
}

/** Ứng viên ô vuông đen định vị: đặc, gần vuông, không dính mép ảnh, kích thước hợp lý. */
function timODinhVi(anh) {
  const { g, w, h } = anh;
  const m = nhiPhan(g, w, h, Math.round(Math.max(w, h) * 0.04));
  const dtAnh = w * h;
  return thanhPhanLienThong(m, w, h).filter((c) => c.dt > dtAnh * 0.0004 && c.dt < dtAnh * 0.03
    && c.x0 > 1 && c.y0 > 1 && c.x1 < w - 2 && c.y1 < h - 2
    && c.bw / c.bh > 0.55 && c.bw / c.bh < 1.8 && Math.min(c.bw, c.bh) >= 6 && c.dt / (c.bw * c.bh) > 0.5);
}

function dienTichTuGiac(p) { let s = 0; for (let i = 0; i < 4; i++) { const a = p[i]; const b = p[(i + 1) % 4]; s += a.cx * b.cy - b.cx * a.cy; } return Math.abs(s) / 2; }
function sapXepTheoGoc(p) {
  const cx = p.reduce((s, q) => s + q.cx, 0) / 4; const cy = p.reduce((s, q) => s + q.cy, 0) / 4;
  return [...p].sort((a, b) => Math.atan2(a.cy - cy, a.cx - cx) - Math.atan2(b.cy - cy, b.cx - cx));
}
function tuGiacLoi(p) { // p đã sắp theo góc: kiểm tra lồi
  let dau = 0;
  for (let i = 0; i < 4; i++) {
    const a = p[i]; const b = p[(i + 1) % 4]; const c = p[(i + 2) % 4];
    const z = (b.cx - a.cx) * (c.cy - b.cy) - (b.cy - a.cy) * (c.cx - b.cx);
    if (!z) return false; if (!dau) dau = Math.sign(z); else if (Math.sign(z) !== dau) return false;
  }
  return true;
}

/** Chọn 4 ứng viên tạo thành tứ giác lồi lớn nhất, kích thước đồng đều, tỉ lệ gần tỉ lệ phiếu. */
function chonBonGoc(cands, tiLeMau) {
  let tot = null; let diemTot = 0;
  const n = cands.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) {
    const q = sapXepTheoGoc([cands[a], cands[b], cands[c], cands[d]]);
    if (!tuGiacLoi(q)) continue;
    const dts = q.map((x) => x.dt); if (Math.min(...dts) / Math.max(...dts) < 0.45) continue;
    const c1 = Math.hypot(q[0].cx - q[1].cx, q[0].cy - q[1].cy); const c2 = Math.hypot(q[1].cx - q[2].cx, q[1].cy - q[2].cy);
    const t = Math.min(c1, c2) / Math.max(c1, c2);
    if (Math.abs(t - tiLeMau) > 0.2) continue;
    const dien = dienTichTuGiac(q);
    if (dien > diemTot) { diemTot = dien; tot = q; }
  }
  return tot;
}

/** Ma trận biến đổi phối cảnh từ 4 điểm (mm trên phiếu) sang 4 điểm (pixel ảnh). */
export function tinhHomography(src, dst) {
  const A = []; const b = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i]; const { x: u, y: v } = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const n = 8;
  for (let i = 0; i < n; i++) {
    let mx = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[mx][i])) mx = r;
    [A[i], A[mx]] = [A[mx], A[i]]; [b[i], b[mx]] = [b[mx], b[i]];
    if (Math.abs(A[i][i]) < 1e-12) return null;
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
  }
  const hh = new Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * hh[c]; hh[i] = s / A[i][i]; }
  return [...hh, 1];
}
const chieu = (H, x, y) => { const d = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d]; };

/** Đo: tỉ lệ điểm "tối" bên trong ô (mức tô) và độ đậm của viền ô (để nhận đúng hướng phiếu). */
function datDoDo(anh, H, mau, pxMm) {
  const { g, w, h } = anh;
  const I = tichPhan(g, w, h); const cuaSo = Math.max(8, Math.round(pxMm * 10));
  const toi = (u, v) => {
    const x = Math.round(u); const y = Math.round(v);
    if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) return null;
    return g[y * w + x] < 0.78 * trungBinhVung(I, w, h, x, y, cuaSo) ? 1 : 0;
  };
  const buoc = 0.22; const rt = mau.rTrong;
  const res = [];
  for (const o of mau.o) {
    let n = 0; let d = 0;
    for (let dy = -rt; dy <= rt; dy += buoc) for (let dx = -rt; dx <= rt; dx += buoc) {
      if (dx * dx + dy * dy > rt * rt) continue;
      const [u, v] = chieu(H, o.x + dx, o.y + dy); const t = toi(u, v); if (t === null) continue; n++; d += t;
    }
    let nv = 0; let dv = 0;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2; const [u, v] = chieu(H, o.x + Math.cos(a) * mau.r, o.y + Math.sin(a) * mau.r);
      const t = toi(u, v); if (t === null) continue; nv++; dv += t;
    }
    res.push({ tiLe: n ? d / n : 0, vien: nv ? dv / nv : 0, hop: n > 0 && nv > 0 });
  }
  return res;
}

export const NGUONG = { tô: 0.5, nghiNgo: 0.22 };

/**
 * Đọc phiếu. Trả về { ok, loi, canh_bao, hang: [{id, chon:[cotId], khongChac, tiLe:{cotId: số}}] }.
 * gray: Uint8Array độ sáng (0–255), kích thước w × h; mau: kết quả taoMau().
 */
export function docPhieu(gray, w, h, mau) {
  const canhBao = [];
  const kd = Math.min(1, 1000 / Math.max(w, h));
  const nho = thuNho(gray, w, h, kd);
  const cands = timODinhVi(nho);
  if (cands.length < 4) return { ok: false, loi: `Chỉ thấy ${cands.length}/4 ô vuông đen ở các góc phiếu. Hãy chụp lại: thấy rõ cả 4 góc, không bị che, đủ sáng.`, canh_bao: canhBao, hang: [] };
  const dX = mau.fid[1].x - mau.fid[0].x; const dY = mau.fid[3].y - mau.fid[0].y;
  const q = chonBonGoc(cands, Math.min(dX, dY) / Math.max(dX, dY));
  if (!q) return { ok: false, loi: 'Không nhận ra khung 4 góc của phiếu. Hãy chụp thẳng góc, để phiếu nằm trọn trong ảnh trên nền tối hoặc nền phẳng.', canh_bao: canhBao, hang: [] };

  const kb = Math.min(1, 2400 / Math.max(w, h));
  const lon = thuNho(gray, w, h, kb);
  const goc = q.map((p) => ({ x: p.cx / nho.k * lon.k, y: p.cy / nho.k * lon.k }));
  // thử 4 cách gán góc trên-trái, chọn cách khớp viền ô tròn nhất (tự nhận phiếu bị xoay 90°/180°)
  let tot = null;
  for (let k = 0; k < 4; k++) {
    const dst = [0, 1, 2, 3].map((i) => goc[(i + k) % 4]);
    const H = tinhHomography(mau.fid.map((f) => ({ x: f.x, y: f.y })), dst);
    if (!H) continue;
    const px = Math.hypot(dst[1].x - dst[0].x, dst[1].y - dst[0].y) / dX;
    const dd = datDoDo(lon, H, mau, px);
    const diem = dd.reduce((s, x) => s + (x.vien - x.tiLe), 0) / dd.length;
    if (!tot || diem > tot.diem) tot = { diem, H, dd };
  }
  if (!tot || tot.diem < 0.35) return { ok: false, loi: 'Ảnh không khớp mẫu phiếu của hệ thống (hoặc bị mờ quá). Hãy in đúng phiếu từ trang "Biểu mẫu in" và chụp rõ hơn.', canh_bao: canhBao, hang: [] };

  const hang = mau.hang.map((h_) => ({ id: h_.id, chon: [], khongChac: false, tiLe: {} }));
  tot.dd.forEach((d, i) => {
    const o = mau.o[i]; const r = hang[o.hang]; r.tiLe[o.cotId] = Math.round(d.tiLe * 100) / 100;
    if (d.tiLe >= NGUONG.tô) r.chon.push(o.cotId); else if (d.tiLe >= NGUONG.nghiNgo) r.khongChac = true;
  });
  for (const r of hang) {
    if (!mau.nhieuLuaChon && r.chon.length > 1) {
      r.khongChac = true;
      const t = r.chon.sort((a, b) => r.tiLe[b] - r.tiLe[a]); r.chon = [t[0]];
      canhBao.push(`Lớp ${r.id}: tô nhiều hơn một ô, máy lấy ô đậm nhất, hãy kiểm tra`);
    } else if (r.khongChac && !r.chon.length) canhBao.push(`Lớp ${r.id}: có ô tô mờ, máy chưa chắc, hãy kiểm tra`);
  }
  return { ok: true, canh_bao: canhBao, hang, do_khop: Math.round(tot.diem * 100) / 100 };
}

/** Chuyển ảnh RGBA (canvas) sang độ sáng 0–255. */
export function rgbaSangXam(rgba, w, h) {
  const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return g;
}
