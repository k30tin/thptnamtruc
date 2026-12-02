'use strict';
// PHẦN CHỈ CHẠY TRONG TRÌNH DUYỆT của bản index.html độc lập (1.68.0):
//  nạp SQLite (sql.js) → mở/ lưu CSDL trong IndexedDB → dựng "máy chủ thu nhỏ" (nen.js) → chặn fetch('/api/…') →
//  nạp giao diện (các tệp .js đã gói) bằng import map → hiện dải thông tin cho người dùng thử.
(function () {
  const $app = () => document.getElementById('app');
  const thongBao = (html) => { const e = $app(); if (e) e.innerHTML = `<div class="pad" style="max-width:720px;margin:24px auto;line-height:1.55">${html}</div>`; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const DB_FILE = '/du-lieu/thi-dua.sqlite';
  const KHOA_MK = 'td_mk_lan_dau'; const KHOA_COOKIE = 'td_cookie';
  const nho = { doc: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, ghi: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* bỏ qua */ } } };

  // ----- giải nén gói -----
  async function giaiNen(b64) {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const ds = new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip')));
    return JSON.parse(await ds.text());
  }

  // ----- IndexedDB -----
  const idb = {
    mo: () => new Promise((ok, no) => { const q = indexedDB.open('thi-dua-nen-nep', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }),
    async doc(k) { const d = await this.mo(); return new Promise((ok, no) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result || null); q.onerror = () => no(q.error); }); },
    async ghi(k, v) { const d = await this.mo(); return new Promise((ok, no) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); },
    async xoa(k) { const d = await this.mo(); return new Promise((ok, no) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); },
  };

  // ----- nạp sql.js từ mạng (chỉ cần Internet ở lần mở đầu; trình duyệt nhớ lại cho các lần sau) -----
  function taiScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('không tải được ' + src)); }; document.head.appendChild(s); }); }
  async function napSqlJs() {
    const nguon = ['https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/', 'https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/', 'https://unpkg.com/sql.js@1.10.3/dist/'];
    let cuoi;
    for (const g of nguon) { try { await taiScript(g + 'sql-wasm.js'); return await window.initSqlJs({ locateFile: (f) => g + f }); } catch (e) { cuoi = e; } }
    throw new Error('Không tải được thư viện SQLite (lần mở đầu cần có Internet). ' + (cuoi && cuoi.message || ''));
  }

  async function chay() {
    thongBao('⏳ Đang khởi động… (lần đầu mất vài giây)');
    const kho = await giaiNen(document.getElementById('kho').textContent.trim());
    const SQL = await napSqlJs();

    // ----- CSDL -----
    let luuDuoc = true;
    const byteCu = await idb.doc('db').catch(() => { luuDuoc = false; return null; });
    const dbChinh = byteCu ? new SQL.Database(byteCu) : new SQL.Database();
    dbChinh.run('PRAGMA foreign_keys = ON');
    let ban = false; let hen = null; let dangLuu = Promise.resolve();
    const danhDau = () => { ban = true; clearTimeout(hen); hen = setTimeout(luu, 600); };
    function luu() {
      if (!ban) return dangLuu; ban = false;
      const bytes = dbChinh.export(); dbChinh.run('PRAGMA foreign_keys = ON'); // export() đặt lại các PRAGMA
      dangLuu = idb.ghi('db', bytes).catch((e) => { luuDuoc = false; capNhatDai('⚠️ Không lưu được dữ liệu vào trình duyệt: ' + e.message); });
      return dangLuu;
    }
    window.addEventListener('pagehide', () => { luu(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') luu(); });

    const bangDoc = /^\s*(select|pragma\s+table_info|pragma\s+foreign_keys\s*=)/i;
    const taoDatabaseSync = ({ fs }) => class DatabaseSync {
      constructor(file) {
        this.file = file; this.chinh = file === DB_FILE;
        this.sql = this.chinh ? dbChinh : new SQL.Database(new Uint8Array(fs.readFileSync(file)));
      }
      exec(s) {
        const m = /^\s*VACUUM\s+INTO\s+'((?:[^']|'')*)'\s*;?\s*$/i.exec(s);
        if (m) { fs.writeFileSync(m[1].replace(/''/g, "'"), this.sql.export()); this.sql.run('PRAGMA foreign_keys = ON'); return; }
        if (/^\s*ATTACH\s/i.test(s)) throw Object.assign(new Error('Bản chạy trong trình duyệt không khôi phục được ở mục này. Hãy dùng nút «⬆ Nạp file .sqlite» ở dải xanh góc dưới bên trái màn hình.'), { status: 400 });
        this.sql.exec(s); if (this.chinh && !bangDoc.test(s)) danhDau();
      }
      prepare(s) {
        const self = this; const doc = /^\s*(select|pragma|with)/i.test(s);
        const chuan = (p) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : typeof v === 'bigint' ? Number(v) : v));
        const mo = (p) => { const st = self.sql.prepare(s); if (p.length) st.bind(chuan(p)); return st; };
        return {
          all: (...p) => { const st = mo(p); try { const r = []; while (st.step()) r.push(st.getAsObject()); return r; } finally { st.free(); } },
          get: (...p) => { const st = mo(p); try { return st.step() ? st.getAsObject() : undefined; } finally { st.free(); } },
          run: (...p) => {
            const st = mo(p); try { while (st.step()); } finally { st.free(); }
            const changes = self.sql.getRowsModified(); const last = self.sql.exec('SELECT last_insert_rowid()')[0].values[0][0];
            if (self.chinh && !doc) danhDau();
            return { changes, lastInsertRowid: last };
          },
        };
      }
      close() { if (!this.chinh) this.sql.close(); }
    };

    // ----- máy chủ thu nhỏ -----
    const nen = window.TaoNen({ dbFile: DB_FILE, maBan: kho.maBan, nguon: kho.may, taoDatabaseSync, crypto: window.crypto });
    const kq = nen.khoiDong(nho.doc(KHOA_MK) || undefined);
    if (kq.mkMoi) nho.ghi(KHOA_MK, kq.mkMoi);
    if (kq.hong.length) console.error('Module lỗi:', kq.hong);
    await luu();

    // ----- "cookie" của phiên đăng nhập -----
    let jar = {}; try { jar = JSON.parse(nho.doc(KHOA_COOKIE) || '{}'); } catch { jar = {}; }
    const chuoiCookie = () => Object.entries(jar).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ');
    function datCookie(sc) {
      const [kv, ...tt] = sc.split(';'); const i = kv.indexOf('='); const ten = kv.slice(0, i).trim(); const gt = decodeURIComponent(kv.slice(i + 1).trim());
      const het = tt.some((t) => /^\s*max-age\s*=\s*0\s*$/i.test(t));
      if (het || !gt) delete jar[ten]; else jar[ten] = gt;
      nho.ghi(KHOA_COOKIE, JSON.stringify(jar));
    }

    // ----- chặn fetch('/api/…') và các tệp tĩnh đã gói -----
    const fetchGoc = window.fetch.bind(window);
    const tinh = kho.tinh || {};
    window.fetch = async function (input, init = {}) {
      const dich = typeof input === 'string' ? input : (input && input.url) || String(input);
      let u; try { u = new URL(dich, location.href); } catch { return fetchGoc(input, init); }
      const cungNguon = u.protocol === location.protocol && u.host === location.host;
      if (cungNguon && tinh[u.pathname] !== undefined) return new Response(tinh[u.pathname], { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
      if (!(cungNguon && u.pathname.startsWith('/api/'))) return fetchGoc(input, init);
      const h = {}; const hs = init.headers || (input && input.headers);
      if (hs) { if (typeof hs.forEach === 'function' && !Array.isArray(hs)) hs.forEach((v, k) => { h[k] = v; }); else Object.assign(h, hs); }
      const ck = chuoiCookie(); if (ck) h.cookie = ck;
      await new Promise((r) => setTimeout(r, 0)); // trả lại luồng giao diện giữa các yêu cầu
      const r = await nen.goi({ method: (init.method || (input && input.method) || 'GET').toUpperCase(), url: u.pathname + u.search, body: init.body, headers: h });
      if (r.setCookie) datCookie(r.setCookie);
      const hdr = { 'Content-Type': r.type };
      if (r.filename) hdr['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(r.filename)}`;
      return new Response(r.status === 204 ? null : r.body, { status: r.status, headers: hdr });
    };

    // ảnh <img src="/api/…"> và liên kết <a href="/api/…"> không đi qua fetch: đổi sang địa chỉ blob
    const doiSrc = async (el) => {
      const v = el.getAttribute('src'); if (!v || !v.startsWith('/api/') || el.dataset.daDoi === v) return; el.dataset.daDoi = v;
      try { const r = await window.fetch(v); if (r.ok) el.setAttribute('src', URL.createObjectURL(await r.blob())); } catch { /* ảnh lỗi thì thôi */ }
    };
    const quet = (n) => { if (n.nodeType !== 1) return; if (n.tagName === 'IMG') doiSrc(n); n.querySelectorAll && n.querySelectorAll('img[src^="/api/"]').forEach(doiSrc); };
    new MutationObserver((ms) => { for (const m of ms) { if (m.type === 'attributes') quet(m.target); else m.addedNodes.forEach(quet); } })
      .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    document.addEventListener('click', async (e) => {
      const a = e.target.closest && e.target.closest('a[href^="/api/"]'); if (!a) return;
      e.preventDefault();
      try {
        const r = await window.fetch(a.getAttribute('href')); if (!r.ok) throw new Error('Không mở được tệp');
        const url = URL.createObjectURL(await r.blob());
        if (a.hasAttribute('download')) { const b = document.createElement('a'); b.href = url; b.download = a.getAttribute('download') || 'tep'; document.body.appendChild(b); b.click(); b.remove(); } else window.open(url, '_blank');
      } catch (er) { alert(er.message); }
    }, true);

    // ----- nạp giao diện bằng import map (mỗi tệp .js đã gói thành một blob) -----
    const imports = {};
    for (const [p, src] of Object.entries(kho.js)) imports['app-virt://' + p] = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const im = document.createElement('script'); im.type = 'importmap'; im.textContent = JSON.stringify({ imports }); document.head.appendChild(im);
    window.addEventListener('error', (e) => { if (!$app() || /Đang khởi động|Đang tải/.test($app().textContent)) thongBao('❌ Giao diện bị lỗi khi nạp: ' + esc(e.message)); });
    const md = document.createElement('script'); md.type = 'module'; md.textContent = "import 'app-virt:///js/app.js';"; document.body.appendChild(md);

    // ----- dải thông tin cho bản chạy thử -----
    let dai = null; let noiDai = '';
    function capNhatDai(canhBao) { if (!dai) return; dai.querySelector('[data-canh]').innerHTML = canhBao || ''; }
    function dungDai() {
      dai = document.createElement('div'); dai.id = 'daiThu';
      dai.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:9999;max-width:min(420px,calc(100vw - 20px));font:13px/1.45 system-ui,Segoe UI,Arial,sans-serif;color:#1f2937';
      document.body.appendChild(dai); veDai(false);
    }
    function veDai(mo) {
      const mk = nho.doc(KHOA_MK); let canMk = false;
      try { const a = nen.layDb().get("SELECT doi_mat_khau d FROM nguoi_dung WHERE ten_dang_nhap = 'admin'"); canMk = !!(a && a.d); } catch { /* bỏ qua */ }
      const mkHtml = mk && canMk ? `<div style="background:#fff7d6;border:1px solid #f2d36b;border-radius:8px;padding:6px 9px;margin-top:6px">Đăng nhập lần đầu: <b>admin</b> / <b style="user-select:all">${esc(mk)}</b><br><span style="color:#6b5b00">Hệ thống sẽ bắt đổi mật khẩu ngay sau đó.</span></div>` : '';
      if (mk && !canMk) nho.ghi(KHOA_MK, null);
      dai.innerHTML = `<div style="background:#fff;border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 4px 18px rgba(0,0,0,.18);padding:${mo ? '10px 12px' : '6px 10px'}">
        <div style="display:flex;gap:8px;align-items:center;cursor:pointer" data-bat><b style="color:#1c4f9c">🧪 Bản chạy thử trên trình duyệt</b><span style="margin-left:auto">${mo ? '▾' : '▸'}</span></div>
        <div data-canh style="color:#b45309;margin-top:4px">${luuDuoc ? '' : '⚠️ Trình duyệt này không cho lưu dữ liệu (cửa sổ ẩn danh?) — thoát là mất.'}</div>
        ${mo ? `<div style="margin-top:6px">Dữ liệu chỉ nằm <b>trong trình duyệt của máy này</b> (không gửi đi đâu, máy khác không thấy). Nên bấm <b>Tải bản sao lưu</b> thường xuyên.</div>${mkHtml}
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
          <button data-sl style="${nutCss()}">⬇ Tải bản sao lưu</button>
          <button data-nap style="${nutCss()}">⬆ Nạp file .sqlite</button>
          <button data-xoa style="${nutCss('#fee2e2;color:#991b1b')}">🗑 Xoá hết, làm lại</button>
          <input type="file" data-tep accept=".sqlite,.db" hidden></div>` : mkHtml}</div>`;
      dai.querySelector('[data-bat]').onclick = () => { noiDai = noiDai === 'mo' ? '' : 'mo'; veDai(noiDai === 'mo'); };
      if (!mo) return;
      dai.querySelector('[data-sl]').onclick = async () => {
        await luu(); const b = dbChinh.export(); dbChinh.run('PRAGMA foreign_keys = ON');
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b], { type: 'application/octet-stream' }));
        a.download = `thi-dua-sao-luu-${new Date().toISOString().slice(0, 10)}.sqlite`; document.body.appendChild(a); a.click(); a.remove();
      };
      const tep = dai.querySelector('[data-tep]');
      dai.querySelector('[data-nap]').onclick = () => tep.click();
      tep.onchange = async () => {
        const f = tep.files[0]; if (!f) return;
        if (!confirm('Nạp file này sẽ THAY TOÀN BỘ dữ liệu đang có trong trình duyệt. Tiếp tục?')) return;
        const b = new Uint8Array(await f.arrayBuffer());
        try { const t = new SQL.Database(b); t.exec('SELECT 1 FROM nguoi_dung LIMIT 1'); t.exec('SELECT 1 FROM lop LIMIT 1'); t.close(); } catch { alert('Đây không phải file sao lưu của hệ thống thi đua.'); return; }
        await idb.ghi('db', b); nho.ghi(KHOA_COOKIE, null); nho.ghi(KHOA_MK, null); location.reload();
      };
      dai.querySelector('[data-xoa]').onclick = async () => {
        if (!confirm('XOÁ HẾT dữ liệu thi đua trong trình duyệt này và bắt đầu lại từ đầu? (Không khôi phục được nếu chưa tải bản sao lưu)')) return;
        await idb.xoa('db'); nho.ghi(KHOA_COOKIE, null); nho.ghi(KHOA_MK, null); location.reload();
      };
    }
    const nutCss = (mau = '#e0ecff;color:#1c4f9c') => `border:0;border-radius:8px;padding:6px 10px;font:inherit;font-weight:600;cursor:pointer;background:${mau}`;
    dungDai();
    window.addEventListener('hashchange', () => { if (dai) veDai(noiDai === 'mo'); });
    setInterval(() => { if (dai && noiDai !== 'mo') veDai(false); }, 4000);
  }

  chay().catch((e) => { console.error(e); thongBao(`❌ <b>Không khởi động được.</b><br>${esc(e.message)}<br><br>Nếu thấy dòng nói về Internet: lần mở đầu cần có mạng để nạp thư viện SQLite; mở lại khi có mạng.`); });
})();
