'use strict';
// MÁY ĐỌC SỔ ĐẦU BÀI NGAY TRÊN MÁY CHỦ (miễn phí, ảnh không ra khỏi máy trường) — sếp chọn 07/11/2026.
// Chạy server/ocr/doc_sdb.py (VietOCR) trong môi trường Python riêng ở D:\THI-DUA-NAM-TRUC-OCR (cài một lần, xem docs).
// Một tiến trình Python thường trực (nạp mô hình ~15 giây lần đầu), nhận từng yêu cầu qua stdin/stdout dạng JSON từng dòng.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const GOC = process.env.OCR_GOC || 'D:\\THI-DUA-NAM-TRUC-OCR';
const PY = process.env.OCR_PYTHON || path.join(GOC, 'venv', 'Scripts', 'python.exe');
const SCRIPT = path.join(__dirname, 'doc_sdb.py');

let tt = null; // { proc, cho: Map(id → {ok, no, hen}), san: Promise }
let dem = 0;

/** Máy có bộ đọc chưa (đủ Python, mô hình, cấu hình). */
function coSan() {
  return fs.existsSync(PY) && fs.existsSync(path.join(GOC, 'vgg_transformer.pth')) && fs.existsSync(path.join(GOC, 'config', 'vgg-transformer.yml'));
}

function khoiDong() {
  if (tt) return tt;
  const proc = spawn(PY, [SCRIPT], { env: { ...process.env, OCR_GOC: GOC, PYTHONIOENCODING: 'utf-8' }, windowsHide: true });
  const cho = new Map(); let dem_ = '';
  let sanOk; let sanNo;
  const san = new Promise((ok, no) => { sanOk = ok; sanNo = no; });
  const cur = { proc, cho, san };
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (d) => {
    dem_ += d; let i;
    while ((i = dem_.indexOf('\n')) >= 0) {
      const dong = dem_.slice(0, i).trim(); dem_ = dem_.slice(i + 1);
      if (!dong) continue;
      let j; try { j = JSON.parse(dong); } catch { continue; }
      if (j.san_sang) { sanOk(); continue; }
      const c = cho.get(j.id); if (!c) continue;
      cho.delete(j.id); clearTimeout(c.hen);
      if (j.ok) c.ok(j); else c.no(new Error(j.loi || 'Máy đọc báo lỗi'));
    }
  });
  proc.stderr.on('data', () => {}); // cảnh báo của thư viện, bỏ qua
  proc.stdin.on('error', () => {}); // máy đọc vừa dừng giữa chừng: không để lỗi ghi ống làm sập máy chủ (1.46.7); yêu cầu đang chờ sẽ báo lỗi qua sự kiện exit
  const chet = (e) => {
    if (tt === cur) tt = null;
    sanNo(e);
    for (const c of cho.values()) { clearTimeout(c.hen); c.no(e); }
    cho.clear();
  };
  proc.on('error', (e) => chet(new Error('Không chạy được máy đọc: ' + e.message)));
  proc.on('exit', (code) => chet(new Error(`Máy đọc đã dừng (mã ${code})`)));
  tt = cur;
  return tt;
}

/**
 * Đọc một trang sổ đầu bài. buf: dữ liệu ảnh; ten: các tên gọi trong lớp; thuDau: thứ của ngày đầu trang (dự phòng khi không đọc được chữ in "Thứ…").
 * → { ngay: [{thu, muc: [...]}], dong: [...] }
 */
async function docTrang(buf, ten, thuDau, kieu) {
  if (!coSan()) throw new Error('Máy chủ chưa cài bộ đọc sổ đầu bài');
  const t = khoiDong();
  await t.san;
  const tep = path.join(os.tmpdir(), `sdb-${process.pid}-${Date.now()}-${++dem}.jpg`);
  fs.writeFileSync(tep, buf);
  const id = dem;
  try {
    return await new Promise((ok, no) => {
      const hen = setTimeout(() => { t.cho.delete(id); no(new Error('Máy đọc chạy quá lâu, thử lại hoặc chụp rõ hơn')); }, 240000);
      t.cho.set(id, { ok, no, hen });
      t.proc.stdin.write(JSON.stringify({ id, anh: tep, ten, thu_dau: thuDau, kieu }) + '\n');
    });
  } finally { fs.rm(tep, { force: true }, () => {}); }
}

/** Cắt ảnh cột 5–6 (tên HS nghỉ, kiểm tra đánh giá) của từng ngày, không đọc chữ viết tay → { ngay: [{thu, anh}] } (1.29.0). */
const catNgay = (buf, thuDau) => docTrang(buf, [], thuDau, 'cat');

/** Phân loại trang trong ảnh theo NỘI DUNG: 'so' (trang ngày của sổ đầu bài) hay 'tong_hop' (trang Tổng hợp chung) → { loai } (1.33.0). */
const phanLoai = (buf) => docTrang(buf, [], null, 'loai');

/** Tắt tiến trình đọc (khi máy chủ dừng). */
function tat() { if (tt) { try { tt.proc.kill(); } catch { /* đã dừng */ } tt = null; } }
process.on('exit', tat);

module.exports = { coSan, docTrang, catNgay, phanLoai, tat };
