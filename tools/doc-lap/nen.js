'use strict';
// NỀN CHẠY ĐỘC LẬP (1.68.0): "máy chủ thu nhỏ" để chạy NGUYÊN mã máy chủ của web ngay trong trình duyệt (không cần Node, không cần máy chủ thật).
// Cung cấp bản thay thế (shim) cho node:fs/path/crypto/process/Buffer…, bộ nạp module kiểu CommonJS và bộ định tuyến /api/*.
// Dùng ở hai nơi: (1) nhúng vào index.html xuất ra bởi tools/xuat-index-html.js; (2) tools/doc-lap/thu-node.js để thử trên Node.
(function (G) {
  function taoNen(opt) {
    const enc = new TextEncoder(); const dec = new TextDecoder();
    const loi = (code, msg) => Object.assign(new Error(msg), { code });

    // ---------- Buffer ----------
    class Buf extends Uint8Array {
      static from(x, e) {
        if (typeof x === 'string') {
          if (e === 'hex') { const n = x.length >> 1; const b = new Buf(n); for (let i = 0; i < n; i++) b[i] = parseInt(x.substr(i * 2, 2), 16); return b; }
          if (e === 'base64') {
            const s = atob(x.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/')); const b = new Buf(s.length);
            for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b;
          }
          if (e === 'latin1' || e === 'binary') { const b = new Buf(x.length); for (let i = 0; i < x.length; i++) b[i] = x.charCodeAt(i) & 255; return b; }
          const u = enc.encode(x); const b = new Buf(u.length); b.set(u); return b;
        }
        if (x instanceof ArrayBuffer) x = new Uint8Array(x);
        const b = new Buf(x.length); b.set(x); return b;
      }
      static alloc(n) { return new Buf(n); }
      static concat(l) { let n = 0; for (const a of l) n += a.length; const b = new Buf(n); let o = 0; for (const a of l) { b.set(a, o); o += a.length; } return b; }
      static isBuffer(x) { return x instanceof Uint8Array; }
      toString(e, s = 0, t = this.length) {
        const v = this.subarray(s, t);
        if (e === 'hex') return Array.from(v, (c) => c.toString(16).padStart(2, '0')).join('');
        if (e === 'base64') { let r = ''; for (let i = 0; i < v.length; i += 0x8000) r += String.fromCharCode.apply(null, v.subarray(i, i + 0x8000)); return btoa(r); }
        if (e === 'latin1' || e === 'binary') { let r = ''; for (let i = 0; i < v.length; i++) r += String.fromCharCode(v[i]); return r; }
        return dec.decode(v);
      }
      equals(o) { if (this.length !== o.length) return false; for (let i = 0; i < this.length; i++) if (this[i] !== o[i]) return false; return true; }
    }

    // ---------- path (posix) ----------
    const norm = (p) => {
      const abs = p.startsWith('/'); const out = [];
      for (const s of p.split('/')) {
        if (!s || s === '.') continue;
        if (s === '..') { if (out.length && out[out.length - 1] !== '..') out.pop(); else if (!abs) out.push('..'); } else out.push(s);
      }
      return (abs ? '/' : '') + out.join('/') || (abs ? '/' : '.');
    };
    const path = {
      sep: '/',
      normalize: norm,
      join: (...a) => norm(a.filter(Boolean).join('/')),
      resolve: (...a) => { let r = ''; for (let i = a.length - 1; i >= 0 && !r.startsWith('/'); i--) r = a[i] + (r ? '/' + r : ''); return norm(r.startsWith('/') ? r : '/' + r); },
      dirname: (p) => { const q = p.replace(/\/+$/, ''); const i = q.lastIndexOf('/'); return i < 0 ? '.' : i === 0 ? '/' : q.slice(0, i); },
      basename: (p, ext) => { let b = p.replace(/\/+$/, '').split('/').pop(); if (ext && b.endsWith(ext)) b = b.slice(0, -ext.length); return b; },
      extname: (p) => { const b = path.basename(p); const i = b.lastIndexOf('.'); return i <= 0 ? '' : b.slice(i); },
    };

    // ---------- fs (trong bộ nhớ: bản sao lưu tạo ra nằm ở đây, người dùng tải về qua chức năng sao lưu của web) ----------
    const files = new Map(); const dirs = new Set(['/']);
    const abs = (p) => path.resolve('/', String(p));
    const fdTable = new Map(); let fdNext = 3;
    const fs = {
      existsSync: (p) => { p = abs(p); return files.has(p) || dirs.has(p); },
      mkdirSync: (p) => { p = abs(p); while (p && p !== '/') { dirs.add(p); p = path.dirname(p); } },
      readFileSync: (p, o) => {
        const k = abs(p); if (!files.has(k)) throw loi('ENOENT', `ENOENT: no such file ${p}`);
        const b = Buf.from(files.get(k)); return o && (o === 'utf8' || o.encoding) ? b.toString() : b;
      },
      writeFileSync: (p, d) => { const k = abs(p); fs.mkdirSync(path.dirname(k)); files.set(k, typeof d === 'string' ? Buf.from(d) : Buf.from(d)); },
      copyFileSync: (a, b) => { fs.writeFileSync(b, fs.readFileSync(a)); },
      unlinkSync: (p) => { const k = abs(p); if (!files.delete(k)) throw loi('ENOENT', `ENOENT ${p}`); },
      renameSync: (a, b) => { fs.writeFileSync(b, fs.readFileSync(a)); fs.unlinkSync(a); },
      readdirSync: (p, o) => {
        const k = abs(p).replace(/\/$/, ''); const ten = new Map();
        for (const f of files.keys()) if (f.startsWith(k + '/')) { const r = f.slice(k.length + 1); const t = r.split('/')[0]; ten.set(t, r.includes('/') ? 'd' : 'f'); }
        for (const d of dirs) if (d.startsWith(k + '/')) { const t = d.slice(k.length + 1).split('/')[0]; if (t && !ten.has(t)) ten.set(t, 'd'); }
        const ds = [...ten.keys()].sort();
        return o && o.withFileTypes ? ds.map((name) => ({ name, isDirectory: () => ten.get(name) === 'd', isFile: () => ten.get(name) === 'f' })) : ds;
      },
      statSync: (p) => {
        const k = abs(p);
        if (files.has(k)) return { size: files.get(k).length, mtimeMs: Date.now(), isFile: () => true, isDirectory: () => false };
        if (dirs.has(k)) return { size: 0, mtimeMs: Date.now(), isFile: () => false, isDirectory: () => true };
        throw loi('ENOENT', `ENOENT ${p}`);
      },
      openSync: (p) => { const k = abs(p); if (!files.has(k)) throw loi('ENOENT', `ENOENT ${p}`); fdTable.set(fdNext, k); return fdNext++; },
      readSync: (fd, buf, off, len, pos) => { const d = files.get(fdTable.get(fd)); const n = Math.max(0, Math.min(len, d.length - pos)); buf.set(d.subarray(pos, pos + n), off); return n; },
      closeSync: (fd) => { fdTable.delete(fd); },
    };

    // ---------- crypto (đồng bộ; thay scrypt bằng băm SHA-256 lặp có muối — đủ cho bản chạy thử trên trình duyệt) ----------
    const K = new Uint32Array(64); const H0 = new Uint32Array(8);
    (function () {
      const nt = []; for (let n = 2; nt.length < 64; n++) { let ok = true; for (const p of nt) { if (p * p > n) break; if (n % p === 0) { ok = false; break; } } if (ok) nt.push(n); }
      nt.forEach((p, i) => { K[i] = Math.floor((Math.cbrt(p) % 1) * 4294967296); if (i < 8) H0[i] = Math.floor((Math.sqrt(p) % 1) * 4294967296); });
    })();
    const sha256 = (m) => {
      const l = m.length; const n = (((l + 9 + 63) >> 6) << 6); const w = new Uint8Array(n); w.set(m); w[l] = 0x80;
      const dv = new DataView(w.buffer); dv.setUint32(n - 4, (l * 8) >>> 0); dv.setUint32(n - 8, Math.floor(l / 536870912));
      const h = new Uint32Array(H0); const x = new Uint32Array(64);
      const R = (v, k) => (v >>> k) | (v << (32 - k));
      for (let o = 0; o < n; o += 64) {
        for (let i = 0; i < 16; i++) x[i] = dv.getUint32(o + i * 4);
        for (let i = 16; i < 64; i++) { const a = x[i - 15]; const b = x[i - 2]; x[i] = (x[i - 16] + (R(a, 7) ^ R(a, 18) ^ (a >>> 3)) + x[i - 7] + (R(b, 17) ^ R(b, 19) ^ (b >>> 10))) | 0; }
        let [a, b, c, d, e, f, g, hh] = h;
        for (let i = 0; i < 64; i++) {
          const t1 = (hh + (R(e, 6) ^ R(e, 11) ^ R(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + x[i]) | 0;
          const t2 = ((R(a, 2) ^ R(a, 13) ^ R(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
          hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
      }
      const out = new Buf(32); const ov = new DataView(out.buffer, out.byteOffset, 32); for (let i = 0; i < 8; i++) ov.setUint32(i * 4, h[i]); return out;
    };
    // scrypt thuần JS (RFC 7914): HMAC-SHA256 → PBKDF2(1 vòng) → ROMix/Salsa20/8
    const hmac = (khoa, tin) => {
      if (khoa.length > 64) khoa = sha256(khoa);
      const k = new Uint8Array(64); k.set(khoa); const ip = k.map((b) => b ^ 0x36); const op = k.map((b) => b ^ 0x5c);
      return sha256(Buf.concat([op, sha256(Buf.concat([ip, tin]))]));
    };
    const pbkdf2Mot = (mk, salt, dkLen) => {
      const khoi = []; for (let i = 1; khoi.length * 32 < dkLen; i++) khoi.push(hmac(mk, Buf.concat([salt, Buf.from([i >>> 24, (i >>> 16) & 255, (i >>> 8) & 255, i & 255])])));
      return Buf.concat(khoi).subarray(0, dkLen);
    };
    const salsa8 = (B, o, x) => {
      for (let i = 0; i < 16; i++) x[i] = B[o + i];
      const R = (a, b) => (a << b) | (a >>> (32 - b));
      for (let i = 0; i < 8; i += 2) {
        x[4] ^= R(x[0] + x[12], 7); x[8] ^= R(x[4] + x[0], 9); x[12] ^= R(x[8] + x[4], 13); x[0] ^= R(x[12] + x[8], 18);
        x[9] ^= R(x[5] + x[1], 7); x[13] ^= R(x[9] + x[5], 9); x[1] ^= R(x[13] + x[9], 13); x[5] ^= R(x[1] + x[13], 18);
        x[14] ^= R(x[10] + x[6], 7); x[2] ^= R(x[14] + x[10], 9); x[6] ^= R(x[2] + x[14], 13); x[10] ^= R(x[6] + x[2], 18);
        x[3] ^= R(x[15] + x[11], 7); x[7] ^= R(x[3] + x[15], 9); x[11] ^= R(x[7] + x[3], 13); x[15] ^= R(x[11] + x[7], 18);
        x[1] ^= R(x[0] + x[3], 7); x[2] ^= R(x[1] + x[0], 9); x[3] ^= R(x[2] + x[1], 13); x[0] ^= R(x[3] + x[2], 18);
        x[6] ^= R(x[5] + x[4], 7); x[7] ^= R(x[6] + x[5], 9); x[4] ^= R(x[7] + x[6], 13); x[5] ^= R(x[4] + x[7], 18);
        x[11] ^= R(x[10] + x[9], 7); x[8] ^= R(x[11] + x[10], 9); x[9] ^= R(x[8] + x[11], 13); x[10] ^= R(x[9] + x[8], 18);
        x[12] ^= R(x[15] + x[14], 7); x[13] ^= R(x[12] + x[15], 9); x[14] ^= R(x[13] + x[12], 13); x[15] ^= R(x[14] + x[13], 18);
      }
      for (let i = 0; i < 16; i++) B[o + i] += x[i];
    };
    const blockMix = (B, Y, r, x) => {
      const X = new Uint32Array(16); for (let i = 0; i < 16; i++) X[i] = B[(2 * r - 1) * 16 + i];
      for (let i = 0; i < 2 * r; i++) {
        for (let k = 0; k < 16; k++) X[k] ^= B[i * 16 + k];
        salsa8(X, 0, x); for (let k = 0; k < 16; k++) Y[i * 16 + k] = X[k];
      }
      for (let i = 0; i < r; i++) for (let k = 0; k < 16; k++) { B[i * 16 + k] = Y[2 * i * 16 + k]; B[(r + i) * 16 + k] = Y[(2 * i + 1) * 16 + k]; }
    };
    const scrypt = (mk, salt, N, r, p, dkLen) => {
      const B = pbkdf2Mot(mk, salt, p * 128 * r); const W = 32 * r;
      const X = new Uint32Array(W); const Y = new Uint32Array(W); const V = new Uint32Array(W * N); const x = new Uint32Array(16);
      for (let i = 0; i < p; i++) {
        const o = i * 128 * r;
        for (let k = 0; k < W; k++) X[k] = (B[o + 4 * k] | (B[o + 4 * k + 1] << 8) | (B[o + 4 * k + 2] << 16) | (B[o + 4 * k + 3] << 24)) >>> 0;
        for (let n = 0; n < N; n++) { V.set(X, n * W); blockMix(X, Y, r, x); }
        for (let n = 0; n < N; n++) { const j = X[(2 * r - 1) * 16] & (N - 1); for (let k = 0; k < W; k++) X[k] ^= V[j * W + k]; blockMix(X, Y, r, x); }
        for (let k = 0; k < W; k++) { const v = X[k]; B[o + 4 * k] = v & 255; B[o + 4 * k + 1] = (v >>> 8) & 255; B[o + 4 * k + 2] = (v >>> 16) & 255; B[o + 4 * k + 3] = v >>> 24; }
      }
      return pbkdf2Mot(mk, B, dkLen);
    };
    const ngauNhien = (n) => { const b = new Buf(n); (G.crypto || opt.crypto).getRandomValues(b); return b; };
    const cryptoShim = {
      randomBytes: ngauNhien,
      randomInt: (a, b) => { if (b === undefined) { b = a; a = 0; } const u = new Uint32Array(1); (G.crypto || opt.crypto).getRandomValues(u); return a + (u[0] % (b - a)); },
      scryptSync: (mk, salt, len) => scrypt(enc.encode(String(mk)), Buf.from(salt), 16384, 8, 1, len), // y hệt scryptSync mặc định của Node → đăng nhập được bằng cả dữ liệu thật đã băm trên máy chủ
      timingSafeEqual: (a, b) => { if (a.length !== b.length) throw new RangeError('độ dài khác nhau'); let r = 0; for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i]; return r === 0; },
    };

    // ---------- process, bộ hẹn giờ ----------
    const process_ = { env: { DB_FILE: opt.dbFile, KHONG_HTTPS: '1', KHONG_SAO_LUU: '1' }, platform: 'browser', cwd: () => '/', on() {}, version: 'v22', versions: {}, argv: [], hrtime: () => [0, 0] };
    const setIntervalShim = (...a) => { const id = setInterval(...a); return { unref() { return this; }, ref() { return this; }, id }; };

    // ---------- bộ nạp module CommonJS ----------
    const KHONG_CO = (ten) => async () => { throw Object.assign(new Error(`Chức năng "${ten}" cần máy chủ thật, bản chạy trong trình duyệt không có`), { status: 400 }); };
    const stubs = {
      'server/chungchi.js': { layChungChi: () => null, THU_MUC: '' },
      'server/banmoi.js': { maBan: () => opt.maBan },
      'server/ocr/may-doc.js': { coSan: () => false, docTrang: KHONG_CO('đọc sổ đầu bài'), catNgay: KHONG_CO('đọc sổ đầu bài'), phanLoai: KHONG_CO('đọc sổ đầu bài'), tat() {} },
    };
    const builtin = {
      'node:fs': fs, 'node:path': path, 'node:crypto': cryptoShim, 'node:os': { hostname: () => 'trinh-duyet', networkInterfaces: () => ({}), tmpdir: () => '/tmp' },
      'node:child_process': { spawnSync: () => ({ status: 1, stdout: '', stderr: '' }), spawn: () => { throw new Error('Không chạy được chương trình ngoài trong trình duyệt'); } },
      'node:http': { createServer: () => ({ listen() {}, on() {} }) }, 'node:https': { createServer: () => ({ listen() {}, on() {} }) },
    };
    const reg = opt.nguon; const cache = {};
    const DatabaseSync = opt.taoDatabaseSync({ fs, path, Buf });
    builtin['node:sqlite'] = { DatabaseSync };
    function nap(file) {
      if (stubs[file]) return stubs[file];
      if (cache[file]) return cache[file].exports;
      const src = reg[file]; if (src === undefined) throw new Error('Thiếu tệp ' + file);
      const module = { exports: {} }; cache[file] = module;
      if (file.endsWith('.json')) { module.exports = JSON.parse(src); return module.exports; }
      const f = new Function('require', 'module', 'exports', '__dirname', '__filename', 'process', 'Buffer', 'setInterval', src + '\n//# sourceURL=' + file);
      f(taoRequire(file), module, module.exports, path.dirname('/' + file), '/' + file, process_, Buf, setIntervalShim);
      return module.exports;
    }
    function taoRequire(file) {
      const dir = path.dirname(file);
      return (id) => {
        if (id.startsWith('node:')) { if (!(id in builtin)) throw new Error('Chưa hỗ trợ ' + id); return builtin[id]; }
        const p = path.join(dir, id);
        for (const c of [p, p + '.js']) if (stubs[c] || reg[c] !== undefined) return nap(c);
        throw new Error(`Không tìm thấy module ${id} (từ ${file})`);
      };
    }

    // ---------- khởi động: giống server.js ----------
    const MODULES = ['taikhoan', 'danhmuc', 'tuan', 'nhaplieu', 'baocaolop', 'hosolop', 'hoithi', 'laodongvs', 'gvcnds', 'anh', 'nennep', 'viphamthi', 'tonghop', 'hocsinh', 'khieunai', 'congkhai', 'hethong'];
    let router; let A; let HttpError; let db;
    function khoiDong(matKhauAdmin) {
      db = nap('server/db.js');
      const { seed } = nap('server/seed.js');
      A = nap('server/auth.js');
      const H = nap('server/http.js'); HttpError = H.HttpError;
      router = H.taoRouter();
      const hong = [];
      for (const m of MODULES) {
        try { nap(`server/modules/${m}.js`).register(router); } catch (e) { hong.push(m); console.error(`Module "${m}" không nạp được:`, e && e.stack ? e.stack : e); }
      }
      seed();
      let mkMoi = null;
      if (db.get("SELECT COUNT(*) n FROM nguoi_dung WHERE vai_tro = 'admin'").n === 0) {
        mkMoi = matKhauAdmin || A.taoMatKhauNgauNhien(10);
        db.run('INSERT INTO nguoi_dung (ten_dang_nhap, mat_khau, ho_ten, vai_tro) VALUES (?,?,?,?)', 'admin', A.bamMatKhau(mkMoi), 'Quản trị viên', 'admin');
      }
      return { hong, mkMoi };
    }

    // ---------- bộ phân phối /api/* (bản rút gọn của taoMayChu trong server/http.js) ----------
    const resStub = { setHeader() {}, writeHead() {}, end() {} };
    async function goi({ method = 'GET', url, body, headers = {} }) {
      const u = new URL(url, 'http://x');
      const h = {}; for (const k of Object.keys(headers)) h[k.toLowerCase()] = headers[k];
      const req = { method, url: u.pathname + u.search, headers: h, socket: { remoteAddress: '127.0.0.1' } };
      try {
        const route = router.routes.find((r) => r.method === method && r.re.test(u.pathname));
        if (!route) throw new HttpError(404, 'Không có chức năng này');
        const m = u.pathname.match(route.re);
        const params = {}; route.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        const user = A.xacThuc.tuRequest(req) || (route.opts.truc && A.xacThuc.tuCanSuTruc ? A.xacThuc.tuCanSuTruc(req) : null);
        if (!route.opts.public) {
          if (!user) throw new HttpError(401, 'Vui lòng đăng nhập');
          if (user.doi_mat_khau && !route.opts.choPhepDoiMk) throw new HttpError(403, 'Vui lòng đổi mật khẩu lần đầu trước khi dùng tiếp');
          if (route.opts.roles && user.vai_tro !== 'admin' && !route.opts.roles.includes(user.vai_tro)) throw new HttpError(403, 'Tài khoản không có quyền thực hiện chức năng này');
        }
        let b = {};
        if (['POST', 'PUT', 'DELETE'].includes(method) && body) {
          if (body.length > (route.opts.bodyMax || 8 * 1024 * 1024)) throw new HttpError(413, 'Dữ liệu gửi lên quá lớn');
          try { b = JSON.parse(typeof body === 'string' ? body : dec.decode(body)); } catch { throw new HttpError(400, 'Dữ liệu gửi lên không đúng định dạng JSON'); }
        }
        const out = await route.handler({ req, res: resStub, user, params, query: Object.fromEntries(u.searchParams), body: b, ip: '127.0.0.1' });
        if (out && out.__raw) return { status: 200, type: out.__raw.type, filename: out.__raw.filename || '', body: out.__raw.body };
        let setCookie = null; if (out && out.__cookie) { setCookie = out.__cookie; delete out.__cookie; }
        return { status: 200, type: 'application/json; charset=utf-8', body: JSON.stringify(out === undefined ? { ok: true } : out), setCookie };
      } catch (e) {
        const status = e.status || 500; if (status === 500) console.error(e);
        return { status, type: 'application/json; charset=utf-8', body: JSON.stringify({ loi: status === 500 ? 'Lỗi hệ thống, vui lòng thử lại hoặc báo quản trị viên' : e.message }) };
      }
    }

    return { Buf, fs, path, sha256, cryptoShim, khoiDong, goi, nap, layDb: () => db };
  }
  G.TaoNen = taoNen;
  if (typeof module !== 'undefined' && module.exports) module.exports = taoNen;
})(typeof window !== 'undefined' ? window : globalThis);
