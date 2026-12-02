'use strict';
// Xác thực: băm mật khẩu scrypt, phiên đăng nhập bằng cookie HttpOnly, giới hạn đăng nhập sai.
const crypto = require('node:crypto');
const db = require('./db');
const { HttpError } = require('./http');

const PHIEN_GIO = 24;

function bamMatKhau(mk) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(mk, salt, 64);
  return `s1$${salt.toString('hex')}$${h.toString('hex')}`;
}
function kiemMatKhau(mk, luu) {
  const [v, salt, h] = String(luu).split('$');
  if (v !== 's1') return false;
  const t = crypto.scryptSync(mk, Buffer.from(salt, 'hex'), 64);
  const g = Buffer.from(h, 'hex');
  return t.length === g.length && crypto.timingSafeEqual(t, g);
}
const taoMatKhauNgauNhien = (n = 8) => {
  const bang = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.randomBytes(n), (b) => bang[b % bang.length]).join('');
};
const taoPin = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

function layCookie(req, ten) {
  const c = req.headers.cookie || '';
  const m = c.split(';').map((s) => s.trim()).find((s) => s.startsWith(ten + '='));
  return m ? decodeURIComponent(m.slice(ten.length + 1)) : null;
}

function taoPhien(userId) {
  const ma = crypto.randomBytes(32).toString('hex');
  db.run('INSERT INTO phien VALUES (?,?,?)', ma, userId, Date.now() + PHIEN_GIO * 3600e3);
  return ma;
}
/** Đặt dungHttps.bat = true khi máy chủ chạy HTTPS để cookie phiên có cờ Secure. */
const dungHttps = { bat: false };
const cookieDat = (ma) => `sid=${ma}; HttpOnly;${dungHttps.bat ? ' Secure;' : ''} SameSite=Lax; Path=/; Max-Age=${PHIEN_GIO * 3600}`;
const cookieXoa = () => `sid=; HttpOnly;${dungHttps.bat ? ' Secure;' : ''} SameSite=Lax; Path=/; Max-Age=0`;

function tuRequest(req) {
  const ma = layCookie(req, 'sid');
  if (!ma) return null;
  const p = db.get('SELECT * FROM phien WHERE ma = ?', ma);
  if (!p || p.het_han < Date.now()) { if (p) db.run('DELETE FROM phien WHERE ma = ?', ma); return null; }
  const u = db.get('SELECT id, ten_dang_nhap, ho_ten, vai_tro, lop_id, doi_mat_khau, hoat_dong, nhiem_vu FROM nguoi_dung WHERE id = ?', p.nguoi_dung_id);
  return u && u.hoat_dong ? u : null;
}

// Giới hạn đăng nhập sai / tra cứu sai theo khoá (IP + tên đăng nhập).
const thatBai = new Map();
function kiemTraKhoa(khoa, toiDa = 6, phut = 10) {
  const e = thatBai.get(khoa);
  if (e && e.den > Date.now() && e.so >= toiDa) throw new HttpError(429, `Thử sai quá nhiều lần, vui lòng đợi ${phut} phút rồi thử lại`);
}
function ghiThatBai(khoa, phut = 10) {
  const e = thatBai.get(khoa);
  if (!e || e.den < Date.now()) thatBai.set(khoa, { so: 1, den: Date.now() + phut * 60e3 });
  else e.so++;
}
const xoaThatBai = (khoa) => thatBai.delete(khoa);
setInterval(() => { for (const [k, v] of thatBai) if (v.den < Date.now()) thatBai.delete(k); db.run('DELETE FROM phien WHERE het_han < ?', Date.now()); }, 600e3).unref();

function hopLeMatKhau(mk) {
  if (typeof mk !== 'string' || mk.length < 8) return 'Mật khẩu cần ít nhất 8 ký tự';
  if (!/[A-Za-z]/.test(mk) || !/\d/.test(mk)) return 'Mật khẩu cần có cả chữ và số';
  return null;
}

module.exports = {
  bamMatKhau, kiemMatKhau, taoMatKhauNgauNhien, taoPin, taoPhien, cookieDat, cookieXoa, dungHttps, tuRequest, layCookie,
  kiemTraKhoa, ghiThatBai, xoaThatBai, hopLeMatKhau,
  xacThuc: { tuRequest },
};
