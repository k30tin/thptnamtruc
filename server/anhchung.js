'use strict';
// DÙNG CHUNG cho các module có ảnh (tách riêng 1.67.0): nhận dạng ảnh, giới hạn dung lượng, lấy ảnh theo mã.
// Không phải module nghiệp vụ, không đăng ký đường dẫn: module ảnh hỏng cũng không kéo theo các module dùng ảnh.
const db = require('./db');
const { HttpError } = require('./http');

const TOI_DA = 8 * 1024 * 1024;

function nhanDangAnh(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 7 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 11 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

const layAnh = (id, loai) => {
  const a = db.get('SELECT id, loai, mime, trang_thai, ban_nhap, canh_bao, tao_luc FROM tai_lieu_anh WHERE id = ?', id);
  if (!a || (loai && a.loai !== loai)) throw new HttpError(404, 'Không tìm thấy ảnh');
  return a;
};

module.exports = { TOI_DA, nhanDangAnh, layAnh };
