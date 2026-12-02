// NHẬN DẠNG CHỮ SỐ VIẾT TAY (0–9) ngay trên trình duyệt, không cần Internet, không cần AI.
// Mỗi chữ số được chuẩn hoá về khung 28×28, làm mảnh nét (Zhang–Suen) rồi tô lại đều nét → so với 400 mẫu
// (tạo một lần từ các phông chữ viết tay của Windows, xoay/nghiêng ngẫu nhiên: tools/tao-mau-chu-so.html → public/js/mau-chu-so.json).
// Đặc trưng = điểm ảnh 14×14 + hướng nét 7×7×4; thêm số "lỗ" (0, 6, 9 có 1 lỗ; 8 có 2 lỗ) để đỡ nhầm.
// Kết quả chỉ là GỢI Ý: người nhập luôn đối chiếu với ảnh.

const N = 28;

/** Chuẩn hoá: cắt sát nét, phóng cạnh dài về 20px, đặt trọng tâm vào giữa khung 28×28. Trả về mảng 0/1. */
function chuanHoa(src) {
  const w = src.width; const h = src.height;
  const d = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let x0 = w; let y0 = h; let x1 = -1; let y1 = -1; let sx = 0; let sy = 0; let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4] < 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; sx += x; sy += y; n++; }
  if (!n) return null;
  const bw = x1 - x0 + 1; const bh = y1 - y0 + 1; const s = 20 / Math.max(bw, bh);
  const c = document.createElement('canvas'); c.width = c.height = N;
  const cx = c.getContext('2d', { willReadFrequently: true }); cx.fillStyle = '#fff'; cx.fillRect(0, 0, N, N);
  const mx = (sx / n - x0 + 0.5) * s; const my = (sy / n - y0 + 0.5) * s;
  cx.drawImage(src, x0, y0, bw, bh, 14 - mx, 14 - my, bw * s, bh * s);
  const p = cx.getImageData(0, 0, N, N).data; const b = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) b[i] = p[i * 4] < 140 ? 1 : 0;
  return b;
}

/** Làm mảnh nét Zhang–Suen (nét dày, mỏng như nhau). */
function lamManh(b) {
  const g = Uint8Array.from(b); const P = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : g[y * N + x]);
  let doi = true;
  while (doi) {
    doi = false;
    for (const buoc of [0, 1]) {
      const xoa = [];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        if (!g[y * N + x]) continue;
        const p2 = P(x, y - 1); const p3 = P(x + 1, y - 1); const p4 = P(x + 1, y); const p5 = P(x + 1, y + 1); const p6 = P(x, y + 1); const p7 = P(x - 1, y + 1); const p8 = P(x - 1, y); const p9 = P(x - 1, y - 1);
        const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
        const s = [p2, p3, p4, p5, p6, p7, p8, p9, p2]; let A = 0; for (let i = 0; i < 8; i++) if (!s[i] && s[i + 1]) A++;
        if (A !== 1) continue;
        if (buoc === 0 ? (p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0) : (p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0)) xoa.push(y * N + x);
      }
      for (const i of xoa) g[i] = 0; if (xoa.length) doi = true;
    }
  }
  return g;
}

function toDeu(g) {
  const o = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (g[y * N + x]) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx; const Y = y + dy; if (X >= 0 && Y >= 0 && X < N && Y < N) o[Y * N + X] = Math.max(o[Y * N + X], dx && dy ? 0.6 : 1); }
  }
  return o;
}

/** Đếm số vùng trắng kín bên trong nét (lỗ). */
function soLo(b) {
  const v = new Uint8Array(N * N); const lan = (bd) => { let n = 0; const st = [bd]; while (st.length) { const p = st.pop(); if (v[p] || b[p]) continue; v[p] = 1; n++; const x = p % N; const y = (p / N) | 0; if (x > 0) st.push(p - 1); if (x < N - 1) st.push(p + 1); if (y > 0) st.push(p - N); if (y < N - 1) st.push(p + N); } return n; };
  for (let i = 0; i < N; i++) { lan(i); lan(N * N - 1 - i); lan(i * N); lan(i * N + N - 1); }
  let k = 0; for (let i = 0; i < N * N; i++) if (!v[i] && !b[i] && lan(i) >= 4) k++;
  return k;
}

/** Đặc trưng của một chữ số (canvas nền trắng, nét đen). */
export function dacTrung(src) {
  const b = chuanHoa(src); if (!b) return null;
  const t = toDeu(lamManh(b));
  const px = new Float32Array(196); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) px[(y >> 1) * 14 + (x >> 1)] += t[y * N + x];
  const huong = new Float32Array(196);
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const gx = t[y * N + x + 1] - t[y * N + x - 1]; const gy = t[(y + 1) * N + x] - t[(y - 1) * N + x]; const m = Math.hypot(gx, gy); if (!m) continue;
    let a = Math.atan2(gy, gx); if (a < 0) a += Math.PI;
    huong[((y >> 2) * 7 + (x >> 2)) * 4 + Math.min(3, Math.floor(a / (Math.PI / 4)))] += m;
  }
  const chuan = (v) => { let s = 0; for (const q of v) s += q * q; s = Math.sqrt(s) || 1; for (let i = 0; i < v.length; i++) v[i] /= s; };
  chuan(px); chuan(huong);
  const f = new Float32Array(392); f.set(px, 0); f.set(huong, 196); for (let i = 0; i < 392; i++) f[i] *= Math.SQRT1_2;
  return { f, lo: soLo(b) };
}

// ---------------------------------------------------------------- Bộ mẫu
let napMau = null;
/** Tải bộ mẫu (JSON: {mau: [[chữ số, số lỗ, "base64 392 byte"], ...]}). */
export function taiMau(url = '/js/mau-chu-so.json') {
  return (napMau ||= fetch(url).then((r) => { if (!r.ok) throw new Error('Thiếu bộ mẫu chữ số'); return r.json(); }).then((j) => j.mau.map(([d, lo, b64]) => {
    const s = atob(b64); const v = new Float32Array(s.length); let n = 0;
    for (let i = 0; i < s.length; i++) { v[i] = s.charCodeAt(i) / 255; n += v[i] * v[i]; }
    n = Math.sqrt(n) || 1; for (let i = 0; i < v.length; i++) v[i] /= n;
    return [d, v, lo];
  })).catch((e) => { napMau = null; throw e; }));
}

/** Nhận dạng một chữ số: { so, tin } (tin = độ giống trung bình của k mẫu gần nhất, 0–1). */
export function nhanDang(src, mau, k = 5) {
  const q = dacTrung(src); if (!q) return { so: null, tin: 0 };
  const gan = mau.map(([d, v, lo]) => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * q.f[i]; if (lo !== q.lo) s -= 0.08; return [d, s]; })
    .sort((a, b) => b[1] - a[1]).slice(0, k);
  const phieu = new Array(10).fill(0); for (const [d, s] of gan) phieu[d] += s;
  const so = phieu.indexOf(Math.max(...phieu));
  return { so, tin: phieu[so] / k, dong_y: gan.filter((x) => x[0] === so).length / k };
}
