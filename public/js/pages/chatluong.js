// CHẤT LƯỢNG THI: điểm TB các môn của từng lớp (mốc bàn giao, HK I, HK II) → điểm TB lớp, xếp hạng trong khối, tăng/giảm bậc.
// Từ 1.52.0: nhập theo BẢNG ĐIỂM TB MÔN của cả khối (giống bảng "Thống kê điểm trung bình môn khối" của nhà trường), đọc được từ ảnh chụp.
import { get, put } from '../api.js';
import { S } from '../app.js';
import { esc, so, lam, toast, tabs, hangHtml, bang, xemAnhTo } from '../ui.js';
import { docBangDiemMon, MON_KHOI, TEN_MON } from '../doc-diem-mon.js';

const LOAI = { moc: 'Mốc (bàn giao đầu năm / đầu vào lớp 10)', hk1: 'Học kỳ I', hk2: 'Học kỳ II' };
const TAT_CA_MON = Object.keys(TEN_MON);

const tb = (a) => { const v = a.filter((x) => x != null && Number.isFinite(x)); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null; };
const lamTron = (x, n = 2) => (x == null ? null : Math.round((x + Number.EPSILON) * 10 ** n) / 10 ** n);
/** Xếp hạng giống máy chủ: điểm cao hạng 1, bằng điểm thì cùng hạng. */
function xepHang(ds) {
  const c = ds.filter((x) => x.v != null).sort((a, b) => b.v - a.v); const out = new Map();
  c.forEach((x, i) => out.set(x.id, i > 0 && x.v === c[i - 1].v ? out.get(c[i - 1].id) : i + 1));
  return out;
}
const soDiem = (s) => { const t = String(s ?? '').trim().replace(',', '.'); if (t === '') return null; const v = Number(t); return Number.isFinite(v) ? v : null; };

export async function render(root) {
  // 1.23.0: đồng chí BCH được giao "Nhập lao động – vệ sinh, chất lượng thi" nhận số liệu từ BGH để nhập; chưa giao thì BGH nhập như cũ
  const sua = !!S.user.quyen?.chat_luong;
  const giaoCl = (S.user.giao?.ldvs_cl || []).join(', ');
  const st = { loai: 'moc', khoi: 10 };
  root.innerHTML = `<h1>Chất lượng thi các lớp</h1>${!sua ? `<div class="note small">Điểm chất lượng thi ${giaoCl ? `do đ/c <b>${esc(giaoCl)}</b> nhập (nhận số liệu từ Ban giám hiệu)` : 'do Ban giám hiệu nhập'}. Tài khoản của thầy cô chỉ xem.</div>` : ''}<div id="tb"></div><div id="nd"></div>`;
  const veTabs = () => {
    root.querySelector('#tb').innerHTML = tabs([['moc', 'Nhập mốc'], ['hk1', 'Nhập HK I'], ['hk2', 'Nhập HK II'], ['kq', 'Kết quả so sánh']], st.loai);
    root.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
      if (daSua && st.loai !== 'kq' && !confirm('Bảng điểm đang có thay đổi chưa lưu. Chuyển tab sẽ mất phần chưa lưu. Chuyển không?')) return;
      st.loai = b.dataset.tab; veTabs(); tai();
    }));
  };
  const nd = root.querySelector('#nd');
  let grid = {}; let nghi = new Set(); let cu = {}; let anh = {}; let daSua = false; let kqCl = null;
  const bac = (b) => (b == null ? '<span class="muted">—</span>' : b > 0 ? `<span class="pos">+${b}</span>` : b < 0 ? `<span class="neg">${b}</span>` : '0');

  async function tai() {
    kqCl = await get('/tong-hop/chat-luong');
    if (st.loai === 'kq') {
      nd.innerHTML = `<div class="note small">Bậc tăng/giảm = thứ hạng mốc − thứ hạng hiện tại (trong khối). Dương là tăng bậc; mỗi bậc tăng được GVCN +${S.cfg.tien_bac_chat_luong} điểm (mục VI.1). Lớp tiên tiến cần giữ bậc hoặc tăng bậc. Điểm TB lớp = trung bình các môn có điểm trong bảng nhập.</div>` +
        [10, 11, 12].map((k) => `<h3>Khối ${k}</h3>${bang([{ t: 'Lớp', k: (x) => `<b>${esc(x.ten)}</b>` }, { t: 'Mốc', k: (x) => so(x.moc), num: true }, { t: 'Hạng', k: (x) => hangHtml(x.hang_moc), num: true },
          { t: 'HK I', k: (x) => so(x.hk1), num: true }, { t: 'Hạng', k: (x) => hangHtml(x.hang_hk1), num: true }, { t: 'Bậc so mốc', k: (x) => bac(x.bac_hk1), num: true },
          { t: 'HK II', k: (x) => so(x.hk2), num: true }, { t: 'Hạng', k: (x) => hangHtml(x.hang_hk2), num: true }, { t: 'Bậc so mốc', k: (x) => bac(x.bac_hk2), num: true }], kqCl.ds.filter((x) => x.khoi === k))}`).join('');
      return;
    }
    const dm = (await get('/diem-mon')).filter((r) => r.loai === st.loai);
    grid = {}; nghi = new Set(); cu = {}; daSua = false;
    for (const l of S.lops) grid[l.id] = {};
    for (const r of dm) if (grid[r.lop_id]) grid[r.lop_id][r.mon] = Number(r.diem).toFixed(2);
    for (const x of kqCl.ds) if (!Object.keys(grid[x.lop_id] || {}).length && x[st.loai] != null) cu[x.lop_id] = x[st.loai]; // điểm TB nhập thẳng theo cách cũ
    veBang();
  }

  const monKhoi = (k) => { const ds = [...MON_KHOI[k]]; for (const l of S.lops.filter((x) => x.khoi === k)) for (const m of Object.keys(grid[l.id] || {})) if (!ds.includes(m)) ds.push(m); return TAT_CA_MON.filter((m) => ds.includes(m)); };

  function veBang() {
    const k = st.khoi; const lops = S.lops.filter((l) => l.khoi === k); const mons = monKhoi(k);
    nd.innerHTML = `<div class="card"><h2>${esc(LOAI[st.loai])}</h2>
      <p class="small muted">Nhập <b>điểm trung bình từng môn của từng lớp</b> như bảng <i>Thống kê điểm trung bình môn khối</i> của nhà trường (ô trống là lớp không thi môn đó). Cột <b>Xếp thứ</b>, dòng <b>TB môn</b>, <b>Điểm TB lớp</b> và <b>Hạng</b> do máy tự tính. Điểm TB lớp (dùng để so bậc tăng/giảm với mốc) = trung bình các môn lớp có điểm. Nếu thi cả đề Sở và đề trường cùng kỳ thì dùng đề trường.</p>
      ${sua ? '' : '<div class="note warn small">Chỉ Ban giám hiệu / quản trị viên được sửa điểm. Bạn chỉ xem.</div>'}
      ${sua ? `<details id="docAnh" ${Object.keys(anh).length ? 'open' : ''} style="margin-bottom:10px"><summary style="cursor:pointer"><b>📷 Nhập từ ảnh chụp bảng điểm</b> <span class="small muted">(chọn ảnh từng khối; máy đọc điểm điền vào bảng, ô chưa chắc tô vàng; sếp kiểm tra rồi bấm Lưu)</span></summary>
        <div style="margin-top:8px"><div class="row" style="gap:10px;align-items:center;flex-wrap:wrap"><input id="fAnh" type="file" accept="image/*" multiple><span class="small muted">Chọn cùng lúc 3 ảnh (khối 10, 11, 12) hoặc từng ảnh một</span></div>
        <div id="dsAnh" class="row" style="gap:12px;flex-wrap:wrap;margin-top:8px"></div><div id="ttDoc" class="note small" style="margin-top:8px;display:none" aria-live="polite"></div></div></details>` : ''}
      <div class="seg" id="khoi" role="group" style="margin-bottom:10px">${[10, 11, 12].map((x) => `<button data-k="${x}" class="${x === k ? 'on' : ''}">Khối ${x}</button>`).join('')}</div>
      ${daSua ? '<div class="note warn small" id="chuaLuu">Bảng có thay đổi <b>chưa lưu</b>. Bấm <b>Lưu bảng điểm</b> ở dưới để ghi vào hệ thống.</div>' : '<div id="chuaLuu"></div>'}
      ${anh[k] ? `<div style="margin:8px 0"><div class="small muted">Ảnh đã chọn của khối ${k} (bấm để xem to, đối chiếu với bảng bên dưới):</div><img src="${anh[k].url}" data-xem="${anh[k].url}" alt="Ảnh bảng điểm khối ${k}" style="max-width:100%;max-height:340px;border:1px solid #ccc;border-radius:6px;cursor:zoom-in"></div>` : ''}
      <div class="tw"><table class="table-in" id="bd"><thead><tr><th>STT</th><th>Lớp</th>${mons.map((m) => `<th>${TEN_MON[m]}</th><th class="small muted">Xếp thứ</th>`).join('')}<th style="background:#d6e4f7">Điểm TB lớp</th><th style="background:#d6e4f7">Hạng</th></tr></thead><tbody>
      ${lops.map((l, i) => `<tr><td>${i + 1}</td><td><b>${esc(l.ten || l.id)}</b></td>${mons.map((m) => `<td style="text-align:center"><input type="number" step="0.01" min="0" max="10" inputmode="decimal" data-l="${l.id}" data-m="${m}" aria-label="${TEN_MON[m]} lớp ${esc(l.ten || l.id)}" value="${esc(grid[l.id]?.[m] ?? '')}" ${sua ? '' : 'disabled'} style="width:68px;text-align:center${nghi.has(`${l.id}|${m}`) ? ';background:#fff3b0;border-color:#d9a400' : ''}"></td><td class="num" data-xt="${l.id}|${m}" style="background:#eef3fb"></td>`).join('')}<td class="num" data-tbl="${l.id}" style="background:#f3f7fd;font-weight:700"></td><td class="num" data-hl="${l.id}" style="background:#f3f7fd;font-weight:700"></td></tr>`).join('')}
      <tr style="background:#e8f0fb;font-weight:700"><td colspan="2">TB môn</td>${mons.map((m) => `<td class="num" data-tbm="${m}"></td><td></td>`).join('')}<td class="num" data-tball></td><td></td></tr>
      </tbody></table></div>
      ${sua ? `<div class="row between" style="margin-top:12px;align-items:center;flex-wrap:wrap;gap:8px"><span class="small muted">Lưu ghi cả 3 khối của tab này một lần.</span><button class="btn" id="luu">💾 Lưu bảng điểm (cả 3 khối)</button></div>` : ''}</div>`;
    tinh();
    nd.querySelectorAll('#khoi [data-k]').forEach((b) => b.addEventListener('click', () => { st.khoi = Number(b.dataset.k); veBang(); }));
    nd.querySelectorAll('input[data-l]').forEach((i) => i.addEventListener('input', () => {
      const l = i.dataset.l; const m = i.dataset.m;
      if (String(i.value).trim() === '') delete grid[l][m]; else grid[l][m] = i.value;
      nghi.delete(`${l}|${m}`); i.style.background = ''; i.style.borderColor = ''; datSua(); tinh();
    }));
    nd.querySelectorAll('img[data-xem]').forEach((im) => im.addEventListener('click', () => xemAnhTo(im.dataset.xem, `Ảnh bảng điểm khối ${k}`)));
    if (sua) { nd.querySelector('#luu').addEventListener('click', (e) => luu(e.target)); guiAnh(); veDsAnh(); }
  }
  function datSua() { if (!daSua) { daSua = true; const c = nd.querySelector('#chuaLuu'); if (c) { c.className = 'note warn small'; c.innerHTML = 'Bảng có thay đổi <b>chưa lưu</b>. Bấm <b>Lưu bảng điểm</b> ở dưới để ghi vào hệ thống.'; } } }

  /** Tính lại cột Xếp thứ, Điểm TB lớp, Hạng, dòng TB môn theo các ô đang nhập. */
  function tinh() {
    const k = st.khoi; const lops = S.lops.filter((l) => l.khoi === k); const mons = monKhoi(k);
    const val = (l, m) => soDiem(grid[l.id]?.[m]);
    for (const m of mons) {
      const h = xepHang(lops.map((l) => ({ id: l.id, v: val(l, m) })));
      for (const l of lops) { const c = nd.querySelector(`[data-xt="${l.id}|${m}"]`); if (c) c.textContent = h.get(l.id) ?? ''; }
      const t = nd.querySelector(`[data-tbm="${m}"]`); if (t) { const v = lamTron(tb(lops.map((l) => val(l, m)))); t.textContent = v == null ? '' : v.toFixed(2); }
    }
    const tl = lops.map((l) => ({ id: l.id, v: tb(mons.map((m) => val(l, m))) ?? cu[l.id] ?? null }));
    const hl = xepHang(tl.map((x) => ({ id: x.id, v: x.v == null ? null : lamTron(x.v, 3) })));
    for (const x of tl) {
      const a = nd.querySelector(`[data-tbl="${x.id}"]`); const b = nd.querySelector(`[data-hl="${x.id}"]`);
      if (a) a.innerHTML = x.v == null ? '' : `${lamTron(x.v).toFixed(2)}${cu[x.id] != null && !mons.some((m) => val({ id: x.id }, m) != null) ? ' <span class="small muted" title="Điểm TB nhập thẳng theo cách cũ">(nhập thẳng)</span>' : ''}`;
      if (b) b.textContent = hl.get(x.id) ?? '';
    }
    const t = nd.querySelector('[data-tball]'); if (t) { const v = lamTron(tb(tl.map((x) => x.v))); t.textContent = v == null ? '' : v.toFixed(2); }
  }

  async function luu(btn) {
    const kiem = [];
    for (const l of S.lops) for (const [m, v] of Object.entries(grid[l.id] || {})) { const d = soDiem(v); if (d == null || d < 0 || d > 10) kiem.push(`${l.id} ${TEN_MON[m]}: "${v}"`); }
    if (kiem.length) { toast(`Điểm không hợp lệ (phải từ 0 đến 10): ${kiem.slice(0, 4).join('; ')}`, 'bad'); return; }
    if (nghi.size && !confirm(`Còn ${nghi.size} ô tô vàng (máy chưa chắc chắn) mà sếp chưa sửa hoặc chưa xác nhận. Vẫn lưu?`)) return;
    const ds = [];
    for (const l of S.lops) for (const m of TAT_CA_MON) { const d = soDiem(grid[l.id]?.[m]); ds.push({ lop_id: l.id, mon: m, diem: d == null ? '' : d }); }
    const ok = await lam(btn, () => put('/diem-mon', { loai: st.loai, ds }), 'Đã lưu bảng điểm. Điểm TB lớp và thứ hạng đã cập nhật');
    if (ok !== undefined) { daSua = false; await tai(); }
  }

  // ---- đọc ảnh: chọn tệp → chọn khối cho từng ảnh → Đọc điểm → điền vào bảng (chưa lưu)
  let chon = [];
  function guiAnh() {
    const f = nd.querySelector('#fAnh'); if (!f) return;
    f.addEventListener('change', () => {
      for (const c of chon) URL.revokeObjectURL(c.url);
      chon = [...f.files].map((file, i) => ({ file, url: URL.createObjectURL(file), khoi: [10, 11, 12][i] || st.khoi }));
      veDsAnh();
    });
  }
  function veDsAnh() {
    const box = nd.querySelector('#dsAnh'); if (!box) return;
    box.innerHTML = chon.length ? chon.map((c, i) => `<div style="width:190px"><img src="${c.url}" data-xem="${c.url}" alt="Ảnh ${i + 1}" title="Bấm để xem to" style="width:100%;border:1px solid #ccc;border-radius:6px;cursor:zoom-in"><label class="small" for="ck${i}">Ảnh này là khối</label><select id="ck${i}" data-ck="${i}" style="width:100%">${[10, 11, 12].map((k) => `<option value="${k}" ${c.khoi === k ? 'selected' : ''}>Khối ${k}</option>`).join('')}</select></div>`).join('') +
      `<div style="align-self:end"><button class="btn" id="docNut" type="button">🔍 Đọc điểm từ ${chon.length} ảnh</button><div class="small muted" style="margin-top:4px">Máy đọc trên máy tính này, không gửi ảnh đi đâu. Mỗi ảnh khoảng nửa phút.</div></div>` : '';
    box.querySelectorAll('[data-xem]').forEach((im) => im.addEventListener('click', () => xemAnhTo(im.dataset.xem, 'Ảnh bảng điểm')));
    box.querySelectorAll('[data-ck]').forEach((s) => s.addEventListener('change', () => { chon[Number(s.dataset.ck)].khoi = Number(s.value); }));
    box.querySelector('#docNut')?.addEventListener('click', (e) => doc(e.target));
  }
  async function doc(btn) {
    const tt = nd.querySelector('#ttDoc'); const hien = (h, lop = 'note small') => { tt.style.display = ''; tt.className = lop; tt.innerHTML = h; };
    if (new Set(chon.map((c) => c.khoi)).size !== chon.length) { hien('Hai ảnh đang cùng một khối. Chọn lại khối cho từng ảnh.', 'note bad small'); return; }
    btn.disabled = true; const canh = []; let nDoc = 0;
    try {
      for (const c of chon) {
        const lops = S.lops.filter((l) => l.khoi === c.khoi); const mons = MON_KHOI[c.khoi];
        hien(`Đang đọc ảnh khối ${c.khoi}… <span id="pc">0</span>%`);
        const kq = await docBangDiemMon(c.file, c.khoi, (p) => { const e = tt.querySelector('#pc'); if (e) e.textContent = p; }, lops.length);
        canh.push(...kq.canhBao.map((x) => `Khối ${c.khoi}: ${x}`));
        if (!kq.dong.length) continue;
        // điền vào bảng: các môn của mẫu khối đó được thay bằng số đọc được (ô trống trong ảnh = bỏ điểm cũ của ô đó)
        lops.forEach((l, i) => {
          const d = kq.dong[i]; if (!d) return;
          for (const m of mons) {
            const x = d[m]; if (!x) continue;
            if (x.v) grid[l.id][m] = x.v; else delete grid[l.id][m];
            if (x.nghi) nghi.add(`${l.id}|${m}`); else nghi.delete(`${l.id}|${m}`);
          }
        });
        anh[c.khoi] = { url: c.url }; nDoc++; daSua = true; st.khoi = c.khoi;
      }
    } catch (e) { hien(`Không đọc được ảnh: ${esc(e.message || e)}`, 'note bad small'); btn.disabled = false; return; }
    chon = chon.filter((c) => !anh[c.khoi] || anh[c.khoi].url !== c.url);
    veBang(); // vẽ lại (đóng khung chọn ảnh)
    const t2 = nd.querySelector('#ttDoc'); const k0 = nd.querySelector('#docAnh'); if (k0) k0.open = true;
    if (t2) { t2.style.display = ''; t2.className = canh.length ? 'note warn small' : 'note small'; t2.innerHTML = nDoc ? `✓ Đã điền điểm từ ${nDoc} ảnh vào bảng (<b>chưa lưu</b>). ${canh.length ? canh.map(esc).join('<br>') : 'Sếp đối chiếu với ảnh rồi bấm Lưu.'}` : canh.map(esc).join('<br>') || 'Không đọc được ảnh nào.'; }
  }

  veTabs(); await tai().catch((e) => { nd.innerHTML = `<div class="note bad">${esc(e.message)}</div>`; });
}
