'use strict';
// Kiểm thử bộ đọc ô tô: lấy phiếu in thật (PDF → ảnh), tô ngẫu nhiên, rồi "chụp" giả lập
// (nghiêng, méo phối cảnh, thiếu sáng không đều, mờ, nhiễu, vết bẩn) và so kết quả đọc với đáp án.
// Cần Python + PyMuPDF để dựng ảnh từ PDF; thiếu thì bỏ qua. Chạy: node --test tests/omr.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const goc = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'td-omr-'));

function dungPgm(pdf, ra) {
  const code = `import fitz,sys\nd=fitz.open(sys.argv[1]);p=d[0].get_pixmap(dpi=200,colorspace=fitz.csGRAY)\nopen(sys.argv[2],'wb').write(b'P5 %d %d 255\\n'%(p.width,p.height)+p.samples)`;
  const r = spawnSync('python', ['-c', code, pdf, ra], { encoding: 'utf8' });
  return r.status === 0;
}
function docPgm(file) {
  const b = fs.readFileSync(file); let i = 0; const tok = [];
  while (tok.length < 4) { let s = ''; while (b[i] > 32) s += String.fromCharCode(b[i++]); i++; tok.push(s); }
  return { w: Number(tok[1]), h: Number(tok[2]), g: new Uint8Array(b.subarray(i)) };
}
let seed = 1; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const ngau = (a, b) => a + (b - a) * rnd();
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());

/** Tô các ô lên ảnh phiếu sạch (đơn vị 200 dpi: 1 mm = 7,874 px). */
function toO(nen, mau, chon, kieu) {
  const g = Uint8Array.from(nen.g); const px = 200 / 25.4;
  for (const o of mau.o) {
    if (!chon.has(o.hang + ':' + o.cot)) continue;
    const rm = ngau(1.35, 1.9) * px; const cx = (o.x + ngau(-0.35, 0.35)) * px; const cy = (o.y + ngau(-0.35, 0.35)) * px; const dam = ngau(25, 90);
    for (let y = Math.floor(cy - rm - 1); y <= cy + rm + 1; y++) for (let x = Math.floor(cx - rm - 1); x <= cx + rm + 1; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > rm * rm) continue;
      if (kieu === 'luoi' && ((x + y) & 3) === 0) continue; // tô thưa kiểu gạch chéo
      if (rnd() < 0.04) continue; // lỗ nhỏ do mực
      g[y * nen.w + x] = Math.min(g[y * nen.w + x], dam);
    }
  }
  return g;
}

/** Chụp giả lập: nghiêng, phối cảnh, nền tối, ánh sáng lệch, mờ, nhiễu. */
function chup(g, w0, h0, mau, W, H, thamSo) {
  const px = 200 / 25.4; const { gocDo, keo, sang, nhieu } = thamSo;
  const cx = W / 2; const cy = H / 2; const ra = (gocDo * Math.PI) / 180;
  const xoay90 = Math.abs(gocDo) % 180 === 90;
  const pw = 0.84 * (xoay90 ? Math.min(H, W * 0.707) : Math.min(W, H * 0.707)); const ph = pw * (297 / 210);
  const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    let x = (sx * pw) / 2 + gauss() * keo * pw; let y = (sy * ph) / 2 + gauss() * keo * ph;
    return [cx + x * Math.cos(ra) - y * Math.sin(ra), cy + x * Math.sin(ra) + y * Math.cos(ra)];
  });
  // Ánh xạ ngược: ảnh (u,v) → trang (mm) bằng homography từ quad → hình chữ nhật trang
  const A = []; const b = [];
  const dst = [[0, 0], [210, 0], [210, 297], [0, 297]];
  for (let i = 0; i < 4; i++) {
    const [u, v] = quad[i]; const [x, y] = dst[i];
    A.push([u, v, 1, 0, 0, 0, -x * u, -x * v]); b.push(x); A.push([0, 0, 0, u, v, 1, -y * u, -y * v]); b.push(y);
  }
  for (let i = 0; i < 8; i++) { let m = i; for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r; [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]]; for (let r = i + 1; r < 8; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < 8; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } }
  const hh = []; for (let i = 7; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < 8; c++) s -= A[i][c] * hh[7 - c]; hh[7 - i] = s / A[i][i]; } hh.reverse();
  const Hn = [...hh, 1];
  const out = new Float32Array(W * H);
  const gx = ngau(-1, 1) * sang; const gy = ngau(-1, 1) * sang;
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
    const d = Hn[6] * u + Hn[7] * v + 1; const xm = (Hn[0] * u + Hn[1] * v + Hn[2]) / d; const ym = (Hn[3] * u + Hn[4] * v + Hn[5]) / d;
    let val;
    if (xm < 0 || ym < 0 || xm > 210 || ym > 297) val = 62 + 10 * Math.sin(u / 90) ;
    else {
      const fx = xm * px; const fy = ym * px; const x0 = Math.min(w0 - 2, Math.floor(fx)); const y0 = Math.min(h0 - 2, Math.floor(fy)); const tx = fx - x0; const ty = fy - y0;
      val = (g[y0 * w0 + x0] * (1 - tx) + g[y0 * w0 + x0 + 1] * tx) * (1 - ty) + (g[(y0 + 1) * w0 + x0] * (1 - tx) + g[(y0 + 1) * w0 + x0 + 1] * tx) * ty;
      val *= 0.9; // giấy hơi xám
    }
    const shade = 1 + gx * ((u - cx) / W) + gy * ((v - cy) / H);
    out[v * W + u] = val * shade;
  }
  // làm mờ 3x3 + nhiễu
  const r = new Uint8Array(W * H);
  for (let v = 1; v < H - 1; v++) for (let u = 1; u < W - 1; u++) {
    let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += out[(v + dy) * W + u + dx];
    r[v * W + u] = Math.max(0, Math.min(255, s / 9 + gauss() * nhieu));
  }
  return r;
}

const pdf = {
  hoi_thi: path.join(goc, 'bieu-mau', 'phieu-hoi-thi.pdf'),
  ve_sinh: path.join(goc, 'bieu-mau', 'phieu-ve-sinh.pdf'),
};
const coPython = spawnSync('python', ['-c', 'import fitz'], { encoding: 'utf8' }).status === 0 && fs.existsSync(pdf.hoi_thi);

for (const loai of ['hoi_thi', 've_sinh']) {
  test(`đọc phiếu ${loai}: chụp nghiêng, méo, thiếu sáng, nhiễu → đúng 100% ô`, { skip: !coPython && 'cần Python + PyMuPDF + file PDF phiếu' }, async () => {
    const { taoMau } = await import('../public/js/mau-phieu.js');
    const { docPhieu } = await import('../public/js/omr.js');
    const mau = taoMau(loai);
    const f = path.join(tmp, loai + '.pgm'); assert.ok(dungPgm(pdf[loai], f), 'dựng ảnh từ PDF');
    const nen = docPgm(f);
    let sai = 0; let tong = 0; let khongDoc = 0;
    const thuNghiem = [
      { gocDo: 0, keo: 0, sang: 0, nhieu: 0 }, { gocDo: 6, keo: 0.01, sang: 0.15, nhieu: 5 }, { gocDo: -9, keo: 0.02, sang: 0.3, nhieu: 7 },
      { gocDo: 4, keo: 0.025, sang: 0.35, nhieu: 8 }, { gocDo: -3, keo: 0.015, sang: 0.2, nhieu: 6 }, { gocDo: 180, keo: 0.01, sang: 0.15, nhieu: 5 }, { gocDo: 90, keo: 0.01, sang: 0.2, nhieu: 5 },
    ];
    for (const [k, ts] of thuNghiem.entries()) {
      const chon = new Set(); const dapAn = new Map();
      mau.hang.forEach((h, i) => {
        const so = mau.nhieuLuaChon ? (rnd() < 0.55 ? 0 : 1 + (rnd() < 0.35 ? 1 : 0)) : (rnd() < 0.2 ? 0 : 1);
        const cs = new Set(); while (cs.size < so) cs.add(Math.floor(rnd() * mau.cot.length));
        for (const c of cs) chon.add(i + ':' + c);
        dapAn.set(h.id, [...cs].map((c) => mau.cot[c].id).sort());
      });
      const W = Math.abs(ts.gocDo) % 180 === 90 ? 3200 : 2400; const H = Math.abs(ts.gocDo) % 180 === 90 ? 2400 : 3200;
      const g = toO(nen, mau, chon, k % 3 === 2 ? 'luoi' : 'kin');
      const anh = chup(g, nen.w, nen.h, mau, W, H, ts);
      const kq = docPhieu(anh, W, H, mau);
      if (!kq.ok) { khongDoc++; console.log('  thử', k, ts, 'KHÔNG ĐỌC ĐƯỢC:', kq.loi); continue; }
      for (const r of kq.hang) {
        tong++;
        const dung = JSON.stringify([...r.chon].sort()) === JSON.stringify(dapAn.get(r.id));
        if (!dung) { sai++; console.log(`  thử ${k} lớp ${r.id}: đọc ${r.chon} đáp án ${dapAn.get(r.id)} tỉ lệ ${JSON.stringify(r.tiLe)}`); }
      }
    }
    console.log(`  ${loai}: ${tong} hàng, sai ${sai}, ảnh không đọc được ${khongDoc}`);
    assert.equal(khongDoc, 0, 'mọi ảnh phải nhận ra khung phiếu');
    assert.equal(sai, 0, 'không được đọc sai hàng nào');
  });
}

test('từ chối ảnh không phải phiếu (trang trắng, nhiễu ngẫu nhiên)', async () => {
  const { taoMau } = await import('../public/js/mau-phieu.js');
  const { docPhieu } = await import('../public/js/omr.js');
  const mau = taoMau('hoi_thi');
  const W = 900; const H = 1200;
  const trang = new Uint8Array(W * H).fill(230);
  assert.equal(docPhieu(trang, W, H, mau).ok, false);
  const nhieu = Uint8Array.from({ length: W * H }, () => 120 + Math.floor(rnd() * 100));
  assert.equal(docPhieu(nhieu, W, H, mau).ok, false);
});
