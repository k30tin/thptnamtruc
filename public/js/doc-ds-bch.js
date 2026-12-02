// ĐỌC DANH SÁCH BCH ĐOÀN TRƯỜNG (hoặc BGH) từ file Excel/CSV, ô dán, hoặc chữ đọc từ ảnh → [{ ten, chuc_vu }].
// Dùng chung bộ đọc .xlsx / văn bản của danh sách GVCN (doc-ds-gvcn.js).
import { suaTenOcr } from './doc-ds-gvcn.js';

export const boDau = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const khoa = (s) => boDau(s).toLowerCase().replace(/\s+/g, ' ').trim();
const CHUC_VU = /((?:ủy|uỷ|uy)\s*vi[êe]n\s*(?:ban\s*)?(?:thường\s*vụ|thuong\s*vu|btv)|phó\s*bí\s*thư|pho\s*bi\s*thu|bí\s*thư|bi\s*thu|ủy\s*viên\s*thường\s*vụ|uỷ\s*viên\s*thường\s*vụ|ủy\s*viên|uỷ\s*viên|uy\s*vien(\s*thuong\s*vu)?|trưởng\s*ban|phó\s*ban|chủ\s*tịch|phó\s*hiệu\s*trưởng|hiệu\s*trưởng|uv\s*btv|ubtv|uv)/i;
const chuanCv = (s) => {
  const k = khoa(s);
  if (!k) return '';
  if (/pho bi thu/.test(k)) return 'Phó Bí thư';
  if (/bi thu/.test(k)) return 'Bí thư';
  if (/thuong vu|btv/.test(k)) return 'Ủy viên Ban Thường vụ';
  if (/uy vien|^uv$/.test(k)) return 'Ủy viên BCH';
  if (/pho hieu truong/.test(k)) return 'Phó Hiệu trưởng';
  if (/hieu truong/.test(k)) return 'Hiệu trưởng';
  return String(s).trim().replace(/\s+/g, ' ').slice(0, 40);
};
const sachTen = (c) => String(c ?? '').normalize('NFC').replace(/^[\s\-–:.,;|\d)]+/, '').replace(/[^\p{L}\p{M}\s.'’-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
const NGUYEN_AM = /[aeiouy]/i;
const TIEU_DE = /ban chap hanh|doan truong|doan tncs|danh sach|nhiem ky|truong thpt|cong hoa|doc lap/;
/** Giống họ tên người: 2–6 từ, mỗi từ viết hoa chữ đầu, có nguyên âm, không phải chức vụ / tiêu đề. */
const laTen = (s) => {
  const t = sachTen(s); const tu = t.split(' ').filter(Boolean);
  if (tu.length < 2 || tu.length > 6) return false;
  if (CHUC_VU.test(t) || /^(ho|ho va|stt|danh sach|ban chap hanh|doan|truong|lop|chi doan|ghi chu|chuc vu|ngay sinh)\b/.test(khoa(t))) return false;
  return tu.every((w) => /^\p{Lu}/u.test(w) && NGUYEN_AM.test(boDau(w)));
};

/** Mảng dòng (mảng ô) → [{ ten, chuc_vu }]. Có dòng tiêu đề "Họ tên" / "Chức vụ" thì theo cột đó; không thì tự nhận ô giống họ tên. */
export function phanTichDsBch(dong, tuAnh = false) {
  let cotTen = -1; let cotCv = -1; const kq = []; const thay = new Set();
  for (const hang of dong) {
    const ks = hang.map(khoa);
    const iTen = ks.findIndex((c) => /^ho( va)? ten|^ho ten|^ten/.test(c));
    if (iTen >= 0 && cotTen < 0) { cotTen = iTen; cotCv = ks.findIndex((c) => /chuc vu|chuc danh|nhiem vu/.test(c)); continue; }
    let ten = ''; let cv = '';
    if (cotTen >= 0 && hang[cotTen]) { ten = sachTen(hang[cotTen]); if (cotCv >= 0) cv = chuanCv(hang[cotCv]); }
    else {
      const o = hang.find((c) => laTen(c)); if (o) ten = sachTen(o);
      const c = hang.find((x) => CHUC_VU.test(String(x))); if (c) cv = chuanCv(String(c).match(CHUC_VU)[0]);
    }
    if (!ten && tuAnh) {
      // chữ từ ảnh có thể dính thành một dòng: bỏ chức vụ, số thứ tự, ngày sinh; lấy các từ viết hoa liền nhau làm họ tên
      const ca = hang.join(' ');
      const m = ca.match(CHUC_VU); if (m) cv = chuanCv(m[0]);
      const tu = sachTen(ca.replace(CHUC_VU, ' ').replace(/\d+[/.-]\d+([/.-]\d+)?/g, ' ')).split(' ').filter((w) => /^\p{Lu}/u.test(w) && NGUYEN_AM.test(boDau(w)) && w.length > 1);
      if (tu.length >= 2) ten = tu.slice(0, 5).join(' ');
    }
    if (!ten || ten.split(' ').length < 2 || TIEU_DE.test(khoa(ten))) continue;
    if (tuAnh) ten = suaTenOcr(ten);
    const k = khoa(ten); if (thay.has(k)) continue; thay.add(k);
    kq.push({ ten, chuc_vu: cv });
  }
  return kq;
}

/** Gợi ý tên đăng nhập: vai trò + "." + tên riêng + chữ đầu họ, đệm (Nguyễn Văn An → bch.annv); trùng thì thêm số. */
export function goiYTenDangNhap(ten, vaiTro, daDung) {
  const tu = boDau(ten).toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (!tu.length) return '';
  const goc = `${vaiTro}.${tu[tu.length - 1]}${tu.slice(0, -1).map((w) => w[0]).join('')}`.slice(0, 36);
  let t = goc; let i = 2;
  while (daDung.has(t)) t = `${goc}${i++}`;
  daDung.add(t);
  return t;
}
