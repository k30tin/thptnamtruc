'use strict';
// Máy chủ HTTP tối giản + bộ định tuyến (không cần cài thư viện ngoài).
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.gz': 'application/gzip', '.wasm': 'application/wasm',
};

function taoRouter() {
  const routes = [];
  const add = (method, pattern, opts, handler) => {
    if (typeof opts === 'function') { handler = opts; opts = {}; }
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:([a-z_]+)/gi, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    routes.push({ method, re, keys, opts, handler });
  };
  return {
    routes,
    get: (p, o, h) => add('GET', p, o, h),
    post: (p, o, h) => add('POST', p, o, h),
    put: (p, o, h) => add('PUT', p, o, h),
    del: (p, o, h) => add('DELETE', p, o, h),
  };
}

const BODY_MAX = 8 * 1024 * 1024;
function docBody(req, max = BODY_MAX) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > max) { reject(new HttpError(413, 'Dữ liệu gửi lên quá lớn')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new HttpError(400, 'Dữ liệu gửi lên không đúng định dạng JSON')); }
    });
    req.on('error', reject);
  });
}

function phucVuTinh(publicDir, urlPath, res) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(publicDir, rel));
  if (!file.startsWith(publicDir)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Không tìm thấy trang'); }
    if (file === path.join(publicDir, 'index.html')) { // trang chính: gắn mã bản vào địa chỉ tệp giao diện để luôn nạp bản mới nhất
      return fs.readFile(file, 'utf8', (e2, html) => {
        if (e2) { res.writeHead(500); return res.end('Lỗi đọc trang'); }
        const ma = require('./banmoi').maBan();
        res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
        res.end(html.replace(/(app\.css\?v=)[^"']*/g, '$1' + ma).replace(/(<meta name="ban-dung" content=")[^"]*/, '$1' + ma));
      });
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

function taoMayChu({ router, publicDir, xacThuc, tls }) {
  const xuLy = async (req, res) => {
    const url = new URL(req.url, 'http://x');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    if (tls) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
    if (!url.pathname.startsWith('/api/')) return phucVuTinh(publicDir, url.pathname, res);
    try {
      const route = router.routes.find((r) => r.method === req.method && r.re.test(url.pathname));
      if (!route) throw new HttpError(404, 'Không có chức năng này');
      const m = url.pathname.match(route.re);
      const params = {}; route.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      // Cán sự của LỚP TRỰC TUẦN (không có tài khoản) được dùng các chức năng đánh dấu truc: true — nhập nề nếp các lớp, kiểm tra học tập (1.23.0)
      const user = xacThuc.tuRequest(req) || (route.opts.truc && xacThuc.tuCanSuTruc ? xacThuc.tuCanSuTruc(req) : null);
      if (!route.opts.public) {
        if (!user) throw new HttpError(401, 'Vui lòng đăng nhập');
        if (user.doi_mat_khau && !route.opts.choPhepDoiMk) throw new HttpError(403, 'Vui lòng đổi mật khẩu lần đầu trước khi dùng tiếp');
        if (route.opts.roles && user.vai_tro !== 'admin' && !route.opts.roles.includes(user.vai_tro)) throw new HttpError(403, 'Tài khoản không có quyền thực hiện chức năng này');
      }
      const body = ['POST', 'PUT', 'DELETE'].includes(req.method) ? await docBody(req, route.opts.bodyMax) : {};
      const query = Object.fromEntries(url.searchParams);
      const ctx = { req, res, user, params, query, body, ip: req.socket.remoteAddress };
      const out = await route.handler(ctx);
      if (out && out.__raw) {
        const h = { 'Content-Type': out.__raw.type };
        if (out.__raw.filename) h['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(out.__raw.filename)}`;
        res.writeHead(200, h); return res.end(out.__raw.body);
      }
      if (out && out.__cookie) { res.setHeader('Set-Cookie', out.__cookie); delete out.__cookie; }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(out === undefined ? { ok: true } : out));
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ loi: status === 500 ? 'Lỗi hệ thống, vui lòng thử lại hoặc báo quản trị viên' : e.message }));
    }
  };
  return tls ? https.createServer(tls, xuLy) : http.createServer(xuLy);
}

/** Cổng HTTP chỉ để chuyển người dùng sang địa chỉ HTTPS (không phục vụ dữ liệu). */
function mayChuChuyenHuong(congHttps) {
  return http.createServer((req, res) => {
    const host = String(req.headers.host || 'localhost').replace(/:\d+$/, '').replace(/[^\w.\-\[\]:]/g, '');
    const duongDan = req.url; // Node đã loại ký tự xuống dòng khỏi URL nên không chèn được tiêu đề
    res.writeHead(301, { Location: `https://${host}:${congHttps}${duongDan}` });
    res.end();
  });
}

/** Xuất CSV có BOM để Excel mở đúng tiếng Việt. */
function csv(rows) {
  const esc = (v) => { v = v == null ? '' : String(v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
}

/** Đọc CSV đơn giản (có hỗ trợ dấu ngoặc kép), tự nhận dấu , hoặc ; làm phân cách. */
function docCsv(text) {
  text = text.replace(/^﻿/, '');
  const dong = text.split(/\r\n|\r|\n/).filter((l) => l.trim());
  if (!dong.length) return [];
  const dem = (c) => (dong[0].match(new RegExp(c, 'g')) || []).length;
  const sep = dem('	') > Math.max(dem(';'), dem(',')) ? '	' : dem(';') > dem(',') ? ';' : ',';
  return dong.map((l) => {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (q) { if (c === '"') { if (l[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === sep) { out.push(cur.trim()); cur = ''; }
      else cur += c;
    }
    out.push(cur.trim());
    return out;
  });
}

module.exports = { HttpError, taoRouter, taoMayChu, mayChuChuyenHuong, csv, docCsv };
