// ĐỌC DANH SÁCH GVCN từ file Excel (.xlsx), file CSV/văn bản, ô dán từ Excel, hoặc chữ đọc từ ảnh.
// Không cần thư viện ngoài: .xlsx là tệp nén zip, giải nén bằng DecompressionStream có sẵn của trình duyệt.

const giaiMa = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const lapChu = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => giaiMa(m[1])).join('');
const cotSo = (ref) => { let n = 0; for (const ch of ref.replace(/[0-9]/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

async function giaiNen(u8, phuongPhap) {
  if (phuongPhap === 0) return u8;
  if (phuongPhap !== 8) throw new Error('File Excel dùng kiểu nén lạ, hãy lưu lại thành .xlsx hoặc .csv');
  const ds = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(ds).arrayBuffer());
}

/** Trả về mảng dòng, mỗi dòng là mảng ô (chuỗi) của trang tính đầu tiên. */
export async function docXlsx(buf) {
  const u8 = new Uint8Array(buf); const dv = new DataView(buf instanceof ArrayBuffer ? buf : u8.buffer, u8.byteOffset, u8.byteLength);
  let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Đây không phải file Excel .xlsx');
  const soMuc = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  const muc = new Map(); const td = new TextDecoder();
  for (let i = 0; i < soMuc; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const pp = dv.getUint16(p + 10, true); const nen = dv.getUint32(p + 20, true); const dl = dv.getUint16(p + 28, true); const dx = dv.getUint16(p + 30, true); const dc = dv.getUint16(p + 32, true); const lh = dv.getUint32(p + 42, true);
    muc.set(td.decode(u8.subarray(p + 46, p + 46 + dl)), { pp, nen, lh }); p += 46 + dl + dx + dc;
  }
  const doc = async (ten) => { const m = muc.get(ten); if (!m) return null; const o = m.lh + 30 + dv.getUint16(m.lh + 26, true) + dv.getUint16(m.lh + 28, true); return td.decode(await giaiNen(u8.subarray(o, o + m.nen), m.pp)); };
  const dsSheet = [...muc.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]));
  if (!dsSheet.length) throw new Error('File Excel không có trang tính nào');
  const chung = []; const xs = await doc('xl/sharedStrings.xml');
  if (xs) for (const m of xs.matchAll(/<si>([\s\S]*?)<\/si>/g)) chung.push(lapChu(m[1]));
  const sheet = await doc(dsSheet[0]); const dong = [];
  for (const r of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const hang = [];
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /\br="([A-Z]+)\d+"/.exec(c[1]); const loai = /\bt="(\w+)"/.exec(c[1])?.[1]; const nd = c[2] || '';
      let v = '';
      if (loai === 'inlineStr') v = lapChu(nd);
      else { const m = /<v>([\s\S]*?)<\/v>/.exec(nd); if (m) v = loai === 's' ? (chung[Number(m[1])] ?? '') : giaiMa(m[1]); }
      hang[ref ? cotSo(ref[1]) : hang.length] = v.trim();
    }
    dong.push(Array.from(hang, (x) => x ?? ''));
  }
  return dong;
}

/** Đọc file văn bản có thể không phải UTF-8 (Excel "CSV Macintosh", UTF-16…). */
export function docTepChu(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1258').decode(b); }
}

/** Chuỗi văn bản (dán từ Excel, CSV, chữ từ ảnh) → mảng dòng gồm các ô. */
export function tachDong(text) {
  const ds = String(text || '').replace(/^﻿/, '').split(/\r\n|\r|\n/).filter((l) => l.trim());
  const dem = (ch) => ds.reduce((a, l) => a + l.split(ch).length - 1, 0);
  const ngan = dem('\t') >= ds.length * 0.5 ? '\t' : dem(';') >= ds.length * 0.5 ? ';' : dem(',') >= ds.length * 0.5 ? ',' : dem('|') >= ds.length * 0.5 ? '|' : null;
  return ds.map((l) => (ngan ? l.split(ngan) : l.split(/\s{2,}/)).map((c) => c.replace(/^"|"$/g, '').trim()));
}

const MA_LOP = /(?<![0-9A-Za-z])(10|11|12)\s*[AaĂ]\s*0?(\d{1,2})(?![0-9])/;
const lamSach = (c) => String(c ?? '').normalize('NFC').replace(/^[\s\-–:.,;|\d)]+/, '').replace(/[\s|]+$/, '');
const sachTen = (c) => lamSach(c).replace(/[^\p{L}\p{M}\s.'’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80);
const sachMon = (c) => lamSach(c).replace(/[^\p{L}\p{M}\s.,&\/()'’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40);
/** Mảng dòng → [{lop_id, ten, mon}] ; bỏ dòng không có mã lớp (tiêu đề…). Có dòng tiêu đề chứa "Môn" / "Họ tên" thì theo cột đó, nếu không thì theo thứ tự: Lớp, Họ tên, Môn. Mỗi lớp chỉ lấy dòng đầu tiên. */
export function phanTichDsGvcn(dong) {
  const kq = []; const thay = new Set(); let cotMon = -1; let cotTen = -1;
  for (const hang of dong) {
    const tieuDe = hang.map((o) => String(o ?? '').normalize('NFC').toLowerCase());
    if (!hang.some((o) => MA_LOP.test(String(o ?? '')))) {
      const m = tieuDe.findIndex((c) => /^(môn|bộ môn|môn dạy|môn giảng dạy)/.test(c.trim())); const t = tieuDe.findIndex((c) => /(họ.*tên|giáo viên|gvcn|chủ nhiệm)/.test(c));
      if (m >= 0) { cotMon = m; cotTen = t; }
      continue;
    }
    let lop = null; const con = [];
    hang.forEach((o, idx) => {
      const c = String(o ?? '').normalize('NFC').trim(); if (!c) return;
      const m = !lop && MA_LOP.exec(c);
      if (m) { lop = `${m[1]}A${Number(m[2])}`; const du = c.replace(MA_LOP, ' ').trim(); if (du && /\p{L}/u.test(du)) con.push([idx, du]); return; }
      if (/^\d+([.,]\d+)?$/.test(c) || !/\p{L}/u.test(c)) return;
      con.push([idx, c]);
    });
    if (!lop || thay.has(lop)) continue;
    let ten = ''; let mon = '';
    if (cotMon >= 0) { mon = sachMon(hang[cotMon]); const ct = cotTen >= 0 ? cotTen : (con.find(([i]) => i !== cotMon) || [])[0]; ten = sachTen(ct >= 0 ? (hang[ct] ?? '') : ''); if (!ten) ten = sachTen((con.find(([i]) => i !== cotMon) || [])[1]); }
    else { ten = sachTen((con[0] || [])[1]); mon = sachMon((con[1] || [])[1]); }
    thay.add(lop); kq.push({ lop_id: lop, ten, mon });
  }
  return kq;
}

// ---- Sửa lỗi chữ đọc từ ảnh (máy đọc chỉ có bộ tiếng Anh nên thiếu dấu, dính chữ)
export const MON = ['Toán', 'Ngữ văn', 'Tiếng Anh', 'Vật lí', 'Hoá học', 'Sinh học', 'Lịch sử', 'Địa lí', 'Giáo dục kinh tế và pháp luật', 'Tin học', 'Công nghệ', 'Giáo dục thể chất', 'Giáo dục quốc phòng và an ninh', 'Âm nhạc', 'Mĩ thuật', 'Hoạt động trải nghiệm, hướng nghiệp'];
const boDau = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z]/g, '');
function khoangCach(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const ALIAS = [['Tin', 'Tin học'], ['Lý', 'Vật lí'], ['Vật lý', 'Vật lí'], ['Địa lý', 'Địa lí'], ['Hóa học', 'Hoá học'], ['Hóa', 'Hoá học'], ['GDKTPL', 'Giáo dục kinh tế và pháp luật'], ['GDCD', 'Giáo dục kinh tế và pháp luật'], ['GDQPAN', 'Giáo dục quốc phòng và an ninh'], ['GDQP', 'Giáo dục quốc phòng và an ninh'], ['Thể dục', 'Giáo dục thể chất'], ['GDTC', 'Giáo dục thể chất'], ['Văn', 'Ngữ văn']];
const MON_KHOA = [...MON.map((m) => [boDau(m), m]), ...ALIAS.map(([k, m]) => [boDau(k), m])];
// cho phép sai ít ký tự: tên ngắn phải khớp tuyệt đối, tên vừa sai tối đa 1, tên dài sai tối đa 2–30%
const nguong = (kk) => (kk.length <= 2 ? 0 : kk.length <= 6 ? 1 : Math.max(2, Math.floor(kk.length * 0.3)));
/** Môn đọc sai chữ (Héahoc, TiếngAoh, Lichsw…) → tên môn đúng có dấu nếu gần giống đúng một môn trong danh sách; không chắc thì giữ nguyên. */
export function khopMon(m) {
  const k = boDau(m); if (!k) return m;
  const hang = MON_KHOA.map(([kk, ten]) => [khoangCach(k, kk), ten, kk]).sort((a, b) => a[0] - b[0]);
  const [d, ten, kk] = hang[0];
  return d <= nguong(kk) && (!hang[1] || hang[1][1] === ten || hang[1][0] > d) ? ten : m;
}
const HO = { nguyen: 'Nguyễn', tran: 'Trần', le: 'Lê', pham: 'Phạm', hoang: 'Hoàng', huynh: 'Huỳnh', phan: 'Phan', vu: 'Vũ', vo: 'Võ', dang: 'Đặng', bui: 'Bùi', do: 'Đỗ', ho: 'Hồ', ngo: 'Ngô', duong: 'Dương', ly: 'Lý', truong: 'Trương', trieu: 'Triệu', dam: 'Đàm', luong: 'Lương', dinh: 'Đinh', doan: 'Đoàn', trinh: 'Trịnh', mai: 'Mai', lai: 'Lại', cao: 'Cao', vuong: 'Vương', tong: 'Tống', quach: 'Quách', ta: 'Tạ' };
/** Họ tên đọc từ ảnh: tách chữ bị dính (ThiNga → Thi Nga), khôi phục họ và chữ "Thị" thông dụng. Phần tên riêng vẫn có thể thiếu dấu, sếp cần đối chiếu. */
export function suaTenOcr(ten) {
  const t = String(ten || '').normalize('NFC').replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2').replace(/\s+/g, ' ').trim();
  return t.split(' ').map((w, i) => {
    const k = boDau(w);
    if (i === 0 && HO[k] && (w === w.normalize('NFD').replace(/\p{M}/gu, '') || k === 'nguyen')) return HO[k]; // Nguyên, Nguyển… → Nguyễn
    if (i > 0 && k === 'thi' && w === w.normalize('NFD').replace(/\p{M}/gu, '')) return 'Thị';
    return w;
  }).join(' ');
}

/** Chữ môn đọc từ ảnh → tên môn đúng nếu khớp (cho phép sai vài ký tự), không khớp thì null (để trống, tránh ghi môn sai). */
export function timMon(m) {
  const k = boDau(m); if (!k) return null;
  const hang = MON_KHOA.map(([kk, ten]) => [khoangCach(k, kk), ten, kk]).sort((a, b) => a[0] - b[0]);
  const [d, ten, kk] = hang[0];
  return d <= nguong(kk) && (!hang[1] || hang[1][1] === ten || hang[1][0] > d) ? ten : null;
}
const NGUYEN_AM = /[aeiouyăâêôơư]/i;
/** Bỏ mẩu chữ rác do viền bảng/nét bút (tt, x, hw, Thhww…) khỏi họ tên đọc từ ảnh. */
const boRac = (ds) => ds.filter((w) => !(w.length <= 2 && /^\p{Ll}/u.test(w)) && NGUYEN_AM.test(w.normalize('NFD').replace(/\p{M}/gu, '')));

/** Dòng chữ đọc từ ảnh (mỗi dòng là mảng ô tách theo khoảng trống giữa các cột) → [{lop_id, ten, mon}] đã sửa lỗi thường gặp. */
export function phanTichDsGvcnAnh(dong) {
  return phanTichDsGvcn(dong).map((x) => {
    let tu = x.ten.split(' ').filter(Boolean); let mon = x.mon ? timMon(x.mon) : null;
    if (!mon) for (let k = Math.min(3, tu.length - 2); k >= 1; k--) { const m = timMon(tu.slice(-k).join(' ')); if (m) { mon = m; tu = tu.slice(0, -k); break; } }
    return { lop_id: x.lop_id, ten: suaTenOcr(boRac(tu).join(' ')), mon: mon || '' };
  });
}
