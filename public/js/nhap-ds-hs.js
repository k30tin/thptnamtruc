// NHẬP NỀ NẾP THEO DANH SÁCH HỌC SINH (1.48.0): Khối → Lớp → danh sách học sinh, tick từng lỗi, Lưu; bảng tổng hợp tên học sinh ở dưới.
// Lưu bằng chính các API ghi nhận có sẵn (mỗi tick = một dòng ghi nhận gắn mã học sinh), nên điểm và thống kê tính như mọi dòng khác.
import { get, post, put, del } from './api.js';
import { thuNhoAnh } from './pages/_anh.js';
import { S } from './app.js';
import { esc, lam, toast, xacNhan, xemAnhTo } from './ui.js';
import { COT_NEN_NEP } from './doc-nen-nep.js';

const GHI_CHU = 'Nhập theo danh sách lớp';

export function khungNhapDs(el, t) {
  const COT_ALL = COT_NEN_NEP.map((c) => ({ ...c, loi: S.loi.find((l) => l.ma === c.ma && l.hoat_dong) })).filter((c) => c.loi);
  // Cột Vệ sinh KHÔNG nhập tay theo học sinh: lấy tự động từ biên bản ở tab Lao động – vệ sinh (1.49.2)
  const COT = COT_ALL.filter((c) => c.ma !== 'TRUC_NHAT');
  const LOI_KHAC = S.loi.filter((l) => l.hoat_dong && l.nhom === 'nenep_tru' && l.kieu !== 'tu_dong' && l.kieu !== 'gio' && l.don_vi === 'hs' && !COT.some((c) => c.ma === l.ma));
  const maKhac = new Set(LOI_KHAC.map((l) => l.ma));
  const ngayMd = (() => { const d = new Date(`${t.tu_ngay}T00:00:00`); d.setDate(d.getDate() + 4); const x = d.toISOString().slice(0, 10); return x > t.den_ngay ? t.den_ngay : x; })();
  let anhDa = []; let chon = []; // ảnh đã lưu của tuần; tệp vừa chọn chưa lưu
  let khoi = 10; let lop = null; let dsHs = []; let cu = []; // cu: các dòng ghi nhận đã lưu của lớp đang chọn (có hs_ma)
  const sl = new Map(); // "mã HS|mã lỗi" → số lần trong tuần
  const khac = new Map(); // mã HS → { ma: mã lỗi ở cột Khác, n: số lần }
  const khacGoc = new Map(); // mã HS → mã lỗi Khác đã lưu từ trước (để sửa/xoá đúng)
  // Kiểu nhập (1.51.0): 'ten' = theo tên học sinh; 'sl' = chỉ theo số lượng (tuần thi, lớp trực không ghi tên)
  let kieu = 'ten'; let slCu = []; // slCu: dòng số lượng đã lưu của lớp (không gắn mã học sinh)
  const GHI_CHU_SL = 'Nhập theo số lượng (không có tên học sinh)';
  const nHs = (h, ma) => sl.get(`${h}|${ma}`) || 0;
  const tenHs = (m) => dsHs.find((h) => h.ma === m)?.ho_ten || m;
  const stt = (m) => Number(m.split('-').pop());
  const boDau = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();

  // Tìm theo tên: chỉ ẩn/hiện dòng, không vẽ lại bảng nên các ô đã tick không mất
  function loc() {
    const k = boDau(q('#dsTim').value).split(/\s+/).filter(Boolean); let n = 0; const dong = q('#dsBang').querySelectorAll('tbody tr[data-tim]');
    dong.forEach((tr) => { const ok = k.every((w) => tr.dataset.tim.includes(w)); tr.style.display = ok ? '' : 'none'; if (ok) n++; });
    q('#dsTimKq').textContent = k.length ? `Thấy ${n}/${dong.length} học sinh` : '';
  }
  function guiTim() {
    const o = q('#dsTim'); o.addEventListener('input', loc);
    q('#dsXoaTim').addEventListener('click', () => { o.value = ''; loc(); o.focus(); });
    const mic = q('#dsMic'); const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { mic.disabled = true; mic.title = 'Trình duyệt này không hỗ trợ nhập bằng giọng nói (dùng Chrome hoặc Edge)'; return; }
    let nghe = null;
    mic.addEventListener('click', () => {
      if (nghe) { nghe.stop(); return; }
      const r = new SR(); r.lang = 'vi-VN'; r.interimResults = true; r.maxAlternatives = 1; nghe = r;
      mic.textContent = '⏹ Đang nghe… (bấm để dừng)';
      r.onresult = (e) => { o.value = [...e.results].map((x) => x[0].transcript).join(' ').replace(/[.,!?]/g, '').trim(); loc(); };
      r.onerror = (e) => toast(e.error === 'not-allowed' ? 'Chưa cho phép dùng micro: bấm biểu tượng ổ khoá cạnh địa chỉ web → cho phép Micro' : e.error === 'no-speech' ? 'Em chưa nghe thấy tiếng, sếp nói lại nhé' : `Không nghe được: ${e.error}`, 'warn');
      r.onend = () => { nghe = null; mic.textContent = '🎤 Nói tên'; };
      try { r.start(); } catch { nghe = null; mic.textContent = '🎤 Nói tên'; }
    });
  }

  el.innerHTML = `<div><h3 style="margin:0 0 6px">Nhập nề nếp theo danh sách học sinh — tuần ${t.so_tuan}</h3>
    <p class="small muted">Chọn khối → chọn lớp → gõ <b>số lần</b> vi phạm trong tuần của từng học sinh vào cột lỗi (đi muộn 3 lần thì gõ 3; để trống là không vi phạm) → bấm <b>Lưu</b>. Lưu lại lần nữa là sửa: đổi số thì máy thêm hoặc bớt cho khớp. Xem ảnh bảng tổng hợp bên cạnh để tick cho đúng.</p>
    <div id="dsUp" style="margin-bottom:12px">
      <div id="dsAnhDa"></div>
      <details id="dsThem" style="margin-top:6px"><summary style="cursor:pointer"><b>➕ Tải thêm / thay ảnh</b> <span class="small muted">(chỉ cần khi chưa có ảnh hoặc ảnh chụp lại)</span></summary>
        <div style="margin-top:8px"><label for="dsFile">Chọn ảnh (được chọn cùng lúc 3 tờ: khối 10, 11, 12), kiểm tra khối rồi bấm Lưu ảnh</label>
        <div class="row" style="gap:10px;align-items:center;flex-wrap:wrap"><input id="dsFile" type="file" accept="image/*" multiple><button class="btn" id="dsLuuAnh" type="button" disabled>💾 Lưu ảnh</button><span class="small muted" id="dsLuuGy">Chọn tệp ảnh trước, nút Lưu ảnh mới sáng lên</span></div><div id="dsChon"></div></div></details></div>
    <div class="row" style="gap:12px;align-items:end;flex-wrap:wrap"><div class="seg" id="dsKhoi" role="group"></div>
    <div><label>Kiểu nhập</label><div class="seg" id="dsKieu" role="group"></div></div>
    <div><label for="dsNgay">Ngày ghi nhận (để trống nếu bảng không ghi ngày)</label><input id="dsNgay" type="date" min="${t.tu_ngay}" max="${t.den_ngay}" value=""></div></div>
    <div id="dsLop" class="row" style="gap:6px;flex-wrap:wrap;margin-top:10px"></div>
    <div id="dsBang" style="margin-top:12px"></div><div id="dsTong"></div></div>
    <div style="margin-top:16px"><h3 style="margin:0 0 6px">Số lượt vi phạm theo lớp — khối <span id="khTong"></span></h3><div id="dsKhoiTong"></div></div>`;
  const q = (s) => el.querySelector(s);

  const veKhoi = () => {
    q('#dsKhoi').innerHTML = [10, 11, 12].map((k) => `<button data-k="${k}" class="${k === khoi ? 'on' : ''}">Khối ${k}</button>`).join('');
    q('#dsKhoi').querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { khoi = Number(b.dataset.k); lop = null; dsHs = []; q('#dsBang').innerHTML = ''; q('#dsTong').innerHTML = ''; veKhoi(); veLop(); tongKhoi(); }));
    q('#khTong').textContent = khoi;
  };
  const veLop = () => {
    q('#dsLop').innerHTML = S.lops.filter((l) => l.khoi === khoi).map((l) => `<button class="btn sm ${l.id === lop ? '' : 'sec'}" data-l="${l.id}">${esc(l.ten || l.id)}</button>`).join('') || '<span class="muted small">Chưa có lớp.</span>';
    q('#dsLop').querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => chonLop(b.dataset.l)));
  };

  async function chonLop(id) {
    lop = id; veLop(); q('#dsBang').innerHTML = '<div class="muted small">Đang tải danh sách…</div>';
    try {
      const [hs, gn] = await Promise.all([get(`/hoc-sinh?lop_id=${id}`), get(`/ghi-nhan?tuan_id=${t.id}&lop_id=${id}&nhom=nenep`)]);
      dsHs = hs.filter((h) => h.hoat_dong).sort((a, b) => stt(a.ma) - stt(b.ma));
      cu = gn.filter((g) => g.hs_ma);
      slCu = gn.filter((g) => !g.hs_ma && (maKhac.has(g.ma_loi) || COT.some((c) => c.ma === g.ma_loi)));
    } catch (e) { q('#dsBang').innerHTML = `<div class="note bad small">${esc(e.message)}</div>`; return; }
    sl.clear(); khac.clear(); khacGoc.clear();
    for (const g of cu) {
      if (maKhac.has(g.ma_loi)) { if (!khacGoc.has(g.hs_ma)) { khacGoc.set(g.hs_ma, g.ma_loi); khac.set(g.hs_ma, { ma: g.ma_loi, n: 0 }); } if (khac.get(g.hs_ma).ma === g.ma_loi) khac.get(g.hs_ma).n++; }
      else sl.set(`${g.hs_ma}|${g.ma_loi}`, nHs(g.hs_ma, g.ma_loi) + 1);
    }
    veNoiDung();
  }
  const veNoiDung = () => { if (kieu === 'sl') { q('#dsTong').innerHTML = ''; veSl(); } else { veBang(); veTong(); } };
  const veKieu = () => {
    q('#dsKieu').innerHTML = [['ten', 'Theo tên học sinh'], ['sl', 'Theo số lượng (tuần thi)']].map(([k, ten]) => `<button data-kieu="${k}" class="${k === kieu ? 'on' : ''}">${ten}</button>`).join('');
    q('#dsKieu').querySelectorAll('[data-kieu]').forEach((b) => b.addEventListener('click', () => { kieu = b.dataset.kieu; veKieu(); if (lop && dsHs) veNoiDung(); }));
  };

  // Kiểu theo số lượng: mỗi lỗi một ô số lượt của cả lớp; lưu thành MỘT dòng ghi nhận (không gắn học sinh) cho mỗi lỗi
  const veSl = () => {
    const dsLoi = [...COT.map((c) => ({ ma: c.ma, ten: c.loi.ten, diem: c.loi.diem })), ...LOI_KHAC.map((l) => ({ ma: l.ma, ten: l.ten, diem: l.diem }))];
    const tong = (ma) => slCu.filter((g) => g.ma_loi === ma).reduce((a, g) => a + Number(g.so_luong || 0), 0);
    q('#dsBang').innerHTML = `<div class="row" style="align-items:flex-start;gap:14px;flex-wrap:wrap"><div id="dsAnhKhoi" style="flex:1 1 260px;max-width:380px;position:sticky;top:8px"></div><div style="flex:3 1 480px;min-width:300px">
      <div class="note small">Kiểu <b>theo số lượng</b> dùng cho tuần thi, khi lớp trực chỉ ghi số lượt, không ghi tên. Gõ <b>số lượt vi phạm của cả lớp ${esc(lop)}</b> ở từng lỗi (để trống hoặc 0 là không có). Điểm trừ vẫn tính cho lớp như bình thường. Dòng nhập kiểu này không có tên học sinh nên không hiện ở danh sách học sinh vi phạm.${cu.length ? ` Lớp này còn <b>${cu.length} lượt đã nhập theo tên</b>, được cộng thêm vào.` : ''} Lỗi vệ sinh lấy từ biên bản ở tab Lao động – vệ sinh.</div>
      <div class="tw"><table class="table-in"><thead><tr><th>Lỗi</th><th>Điểm trừ / lượt</th><th>Số lượt cả lớp</th></tr></thead><tbody>
      ${dsLoi.map((l) => `<tr><td>${esc(l.ten)}</td><td class="num">−${l.diem} đ</td><td style="text-align:center"><input type="number" min="0" max="200" step="1" inputmode="numeric" data-sl="${l.ma}" aria-label="${esc(l.ten)}: số lượt cả lớp" value="${tong(l.ma) || ''}" style="width:80px;text-align:center"></td></tr>`).join('')}
      </tbody></table></div>
      <div class="row between" style="margin-top:10px"><div class="small muted">Lớp ${esc(lop)}</div><button class="btn" id="dsLuuSl">Lưu số lượng lớp ${esc(lop)}</button></div></div></div>`;
    q('#dsLuuSl').addEventListener('click', (e) => luuSl(e.target, tong));
    anhBenBang();
  };
  async function luuSl(btn, tong) {
    const ngay = q('#dsNgay').value; const doi = [];
    q('#dsBang').querySelectorAll('input[data-sl]').forEach((i) => { const n = Math.max(0, Math.min(200, Math.floor(Number(i.value) || 0))); if (n !== tong(i.dataset.sl)) doi.push([i.dataset.sl, n]); });
    if (!doi.length) { toast('Không có thay đổi nào để lưu', 'warn'); return; }
    await lam(btn, async () => {
      for (const [ma, n] of doi) {
        for (const g of slCu.filter((x) => x.ma_loi === ma)) await del(`/ghi-nhan/${g.id}`);
        if (n > 0) await post('/ghi-nhan', { tuan_id: t.id, lop_id: lop, ma_loi: ma, so_luong: n, ngay, ghi_chu: GHI_CHU_SL });
      }
      return true;
    }, `Đã lưu số lượng lớp ${lop} (${doi.length} lỗi thay đổi)`);
    await chonLop(lop); tongKhoi();
  }

  const veBang = () => {
    q('#dsBang').innerHTML = `<div class="row" style="align-items:flex-start;gap:14px;flex-wrap:wrap"><div id="dsAnhKhoi" style="flex:1 1 260px;max-width:380px;position:sticky;top:8px"></div><div style="flex:3 1 520px;min-width:300px"><div class="row" style="gap:8px;align-items:end;flex-wrap:wrap;margin-bottom:8px"><div style="flex:1 1 240px"><label for="dsTim">Tìm học sinh theo tên (hoặc số thứ tự)</label><input id="dsTim" type="search" placeholder="Gõ tên, ví dụ: Anh, Minh…" autocomplete="off"></div>
      <button class="btn sec sm" id="dsMic" type="button" title="Đọc tên học sinh bằng giọng nói">🎤 Nói tên</button><button class="btn ghost sm" id="dsXoaTim" type="button">Xoá tìm</button><span class="small muted" id="dsTimKq" aria-live="polite"></span></div>
      ${slCu.length ? `<div class="note small" style="margin-bottom:8px">Lớp này còn <b>${slCu.reduce((a, g) => a + Number(g.so_luong || 0), 0)} lượt đã nhập theo số lượng</b> (không có tên), được cộng thêm vào điểm. Xem và sửa ở kiểu <i>Theo số lượng</i>.</div>` : ''}
      <div class="tw"><table class="table-in"><thead><tr><th>STT</th><th>Họ và tên</th>${COT.map((c) => `<th title="${esc(c.loi.ten)}">${esc(c.ten)}<div class="small muted">−${c.loi.diem} đ</div></th>`).join('')}<th>Khác</th></tr></thead><tbody>
      ${dsHs.map((h) => `<tr data-tim="${esc(boDau(`${stt(h.ma)} ${h.ho_ten || ''}`))}"><td>${stt(h.ma)}</td><td>${esc(h.ho_ten || h.ma)}</td>
        ${COT.map((c) => `<td style="text-align:center"><input type="number" min="0" max="20" step="1" inputmode="numeric" data-h="${esc(h.ma)}" data-m="${c.ma}" aria-label="${esc(c.ten)} — ${esc(h.ho_ten || h.ma)}: số lần" value="${nHs(h.ma, c.ma) || ''}" style="width:58px;text-align:center"></td>`).join('')}
        <td style="white-space:nowrap"><select data-kh="${esc(h.ma)}" style="max-width:150px"><option value="">—</option>${LOI_KHAC.map((l) => `<option value="${l.ma}" ${khac.get(h.ma)?.ma === l.ma ? 'selected' : ''}>${esc(l.ten.slice(0, 40))}</option>`).join('')}</select> <input type="number" min="1" max="20" step="1" data-kn="${esc(h.ma)}" aria-label="Số lần lỗi khác — ${esc(h.ho_ten || h.ma)}" value="${khac.get(h.ma)?.n || ''}" placeholder="lần" style="width:52px;text-align:center"${khac.get(h.ma) ? '' : ' disabled'}></td></tr>`).join('') || `<tr><td colspan="${COT.length + 3}" class="muted">Lớp chưa có học sinh.</td></tr>`}
      </tbody></table></div>
      <div class="row between" style="margin-top:10px"><div class="small muted">Lớp ${esc(lop)} · ${dsHs.length} học sinh</div><button class="btn" id="dsLuu">Lưu nề nếp lớp ${esc(lop)}</button></div></div></div>`;
    const soLan = (v) => Math.max(0, Math.min(20, Math.floor(Number(v) || 0)));
    q('#dsBang').querySelectorAll('input[data-h]').forEach((i) => i.addEventListener('input', () => { const k = `${i.dataset.h}|${i.dataset.m}`; const n = soLan(i.value); if (n) sl.set(k, n); else sl.delete(k); veTong(); }));
    q('#dsBang').querySelectorAll('select[data-kh]').forEach((x) => x.addEventListener('change', () => {
      const h = x.dataset.kh; const o = q('#dsBang').querySelector(`input[data-kn="${h}"]`);
      if (x.value) { const n = soLan(o.value) || 1; khac.set(h, { ma: x.value, n }); o.disabled = false; o.value = n; } else { khac.delete(h); o.disabled = true; o.value = ''; }
      veTong();
    }));
    q('#dsBang').querySelectorAll('input[data-kn]').forEach((o) => o.addEventListener('input', () => { const h = o.dataset.kn; if (khac.has(h)) { khac.get(h).n = soLan(o.value) || 1; veTong(); } }));
    q('#dsLuu').addEventListener('click', (e) => luu(e.target));
    guiTim(); anhBenBang();
  };

  // Bảng tên học sinh theo từng lỗi (cập nhật ngay khi tick)
  const veTong = () => {
    const dong = [...COT.map((c) => ({ ten: c.ten, ds: dsHs.filter((h) => nHs(h.ma, c.ma) > 0).map((h) => ({ h, n: nHs(h.ma, c.ma) })) })),
      ...LOI_KHAC.map((l) => ({ ten: l.ten.slice(0, 60), ds: dsHs.filter((h) => khac.get(h.ma)?.ma === l.ma).map((h) => ({ h, n: khac.get(h.ma).n })) })).filter((d) => d.ds.length)];
    q('#dsTong').innerHTML = `<h3 style="margin:14px 0 6px">Học sinh vi phạm của lớp ${esc(lop)}</h3><div class="tw"><table class="table-in"><thead><tr><th>Lỗi</th><th>Số HS</th><th>Số lượt</th><th>Họ tên (số lần)</th></tr></thead><tbody>
      ${dong.map((d) => `<tr><td>${esc(d.ten)}</td><td class="num">${d.ds.length}</td><td class="num">${d.ds.reduce((a, x) => a + x.n, 0)}</td><td>${d.ds.map(({ h, n }) => `${esc(h.ho_ten || h.ma)}${n > 1 ? ` <b>×${n}</b>` : ''}`).join(', ') || '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table></div>`;
  };

  async function luu(btn) {
    const ngay = q('#dsNgay').value;
    // số lần mong muốn của từng ô; chỉ đụng tới các ô mà bảng đang thể hiện (lỗi Khác khác loại đã lưu từ trước thì giữ nguyên)
    const muon = new Map(sl);
    for (const [h, v] of khac) muon.set(`${h}|${v.ma}`, v.n);
    const hienThi = (g) => !maKhac.has(g.ma_loi) || g.ma_loi === khacGoc.get(g.hs_ma) || g.ma_loi === khac.get(g.hs_ma)?.ma;
    const hang = new Map(); for (const g of cu.filter(hienThi)) { const k = `${g.hs_ma}|${g.ma_loi}`; (hang.get(k) || hang.set(k, []).get(k)).push(g); }
    const bo = []; const them = [];
    for (const k of new Set([...muon.keys(), ...hang.keys()])) {
      const co = hang.get(k) || []; const can = muon.get(k) || 0;
      if (can > co.length) for (let i = co.length; i < can; i++) them.push(k);
      else if (can < co.length) bo.push(...co.slice(can));
    }
    if (!bo.length && !them.length) { toast('Không có thay đổi nào để lưu', 'warn'); return; }
    const ok = await lam(btn, async () => {
      for (const g of bo) await del(`/ghi-nhan/${g.id}`);
      for (const k of them) { const [hs, ma] = k.split('|'); await post('/ghi-nhan', { tuan_id: t.id, lop_id: lop, ma_loi: ma, hs_ma: hs, so_luong: 1, ngay, ghi_chu: GHI_CHU, cho_phep_trung: true }); }
      return true;
    }, `Đã lưu lớp ${lop}: thêm ${them.length} lượt, bớt ${bo.length} lượt`);
    // tải lại để đồng bộ (kể cả khi lỗi giữa chừng)
    await chonLop(lop); tongKhoi();
    return ok;
  }

  // Tổng hợp cả khối: số học sinh theo từng lỗi ở từng lớp (dữ liệu đã lưu)
  async function tongKhoi() {
    const box = q('#dsKhoiTong'); box.innerHTML = '<div class="muted small">Đang tính…</div>';
    try {
      const gn = await get(`/ghi-nhan?tuan_id=${t.id}&nhom=nenep`);
      const lops = S.lops.filter((l) => l.khoi === khoi);
      // cộng cả dòng theo tên (mỗi dòng 1 lượt) và dòng nhập theo số lượng (không có tên)
      const dem = (l, m) => gn.filter((g) => g.lop_id === l && (m === 'KHAC' ? maKhac.has(g.ma_loi) : g.ma_loi === m)).reduce((a, g) => a + (g.hs_ma ? 1 : Number(g.so_luong || 0)), 0);
      const o = 'border:1px solid #9fb0c8;padding:6px 10px;text-align:center';
      let vsAll = []; try { vsAll = (await get(`/ve-sinh/dong?hoc_ky=${t.hoc_ky}`)).filter((x) => x.so_tuan === t.so_tuan && x.lop_id); } catch { /* không bắt buộc */ }
      const vsLop = (l) => vsAll.filter((x) => x.lop_id === l);
      const vsO = (l) => { const d = vsLop(l); if (!d.length) return `<td style="${o}">0</td>`; const anh = [...new Set(d.filter((x) => x.anh_id).map((x) => x.anh_id))];
        return `<td style="${o};background:#fff8e1" title="Lấy tự động từ biên bản ở tab Lao động – vệ sinh"><b>${d.length}</b> lần<div class="small muted">${d.map((x) => esc(String(x.ngay).slice(8, 10) + '/' + String(x.ngay).slice(5, 7))).join(', ')}</div>${anh.map((i) => `<img src="/api/anh/${i}" data-xem="/api/anh/${i}" data-tdx="Biên bản vệ sinh (lớp ${esc(l)})" title="Bấm xem biên bản vệ sinh" alt="Biên bản vệ sinh" style="width:46px;height:46px;object-fit:cover;border:1px solid #ccc;border-radius:4px;cursor:zoom-in;margin:2px">`).join('')}</td>`; };
      const hang = lops.map((l) => ({ l, v: [...COT_ALL.map((c) => (c.ma === 'TRUC_NHAT' ? vsLop(l.id).length : dem(l.id, c.ma))), dem(l.id, 'KHAC')] }));
      const tc = (k) => hang.reduce((a, h) => a + h.v[k], 0);
      box.innerHTML = `<div class="tw"><table style="border-collapse:collapse;width:100%"><thead><tr style="background:#e8f0fb"><th style="${o}">Lớp</th>${COT_ALL.map((c) => `<th style="${o}">${esc(c.ten)}${c.ma === 'TRUC_NHAT' ? '<div class="small muted" style="font-weight:400">từ biên bản</div>' : ''}</th>`).join('')}<th style="${o}">Khác</th><th style="${o};background:#d6e4f7">Tổng lỗi vi phạm</th></tr></thead><tbody>
        ${hang.map(({ l, v }) => { const tg = v.reduce((a, b) => a + b, 0); return `<tr><td style="${o};font-weight:700">${esc(l.ten || l.id)}</td>${v.map((n, k) => (COT_ALL[k]?.ma === 'TRUC_NHAT' ? vsO(l.id) : `<td style="${o}">${n || ''}</td>`)).join('')}<td style="${o};font-weight:700;background:#f3f7fd">${tg}</td></tr>`; }).join('')}
        <tr style="background:#e8f0fb;font-weight:700"><td style="${o}">Cả khối ${khoi}</td>${COT_ALL.map((c, k) => `<td style="${o}">${tc(k)}</td>`).join('')}<td style="${o}">${tc(COT_ALL.length)}</td><td style="${o}">${hang.reduce((a, h) => a + h.v.reduce((x, y) => x + y, 0), 0)}</td></tr></tbody></table></div>
        <div class="hint">Lớp không có học sinh vi phạm thì tổng là 0. Số liệu là số lượt (một học sinh đi muộn 3 lần tính 3 lượt), đếm cả dòng nhập theo tên và dòng nhập theo số lượng. Cột <b>Vệ sinh</b> tự lấy từ biên bản kiểm tra ở tab Lao động – vệ sinh (không nhập tay); bấm ảnh nhỏ để xem biên bản.</div>`;
      guiXem(box);
    } catch (e) { box.innerHTML = `<div class="note bad small">${esc(e.message)}</div>`; }
  }

  // ---- Ảnh: chọn tệp → xem trước + chọn khối → Lưu ảnh → dùng để đối chiếu khi tick học sinh
  const urlAnh = (id) => `/api/nen-nep/anh/${id}/tep`;
  const optKhoi = (v) => `<option value="">— chọn khối —</option>${[10, 11, 12].map((k) => `<option value="${k}" ${Number(v) === k ? 'selected' : ''}>Khối ${k}</option>`).join('')}`;
  const guiXem = (goc) => goc.querySelectorAll('img[data-xem]').forEach((im) => im.addEventListener('click', (e) => { e.preventDefault(); xemAnhTo(im.dataset.xem, im.dataset.tdx || 'Ảnh'); }));
  const veChon = () => {
    q('#dsChon').innerHTML = chon.length ? `<div class="row" style="gap:10px;flex-wrap:wrap;margin-top:8px">${chon.map((c, i) => `<div style="width:150px"><img src="${c.url}" data-xem="${c.url}" data-tdx="Ảnh chọn ${i + 1}: ${esc(c.f.name)}" title="Bấm để xem ảnh to" alt="Ảnh chọn ${i + 1}" style="width:100%;border:1px solid #ccc;border-radius:6px;cursor:zoom-in"><select data-ck="${i}" aria-label="Khối của ảnh ${i + 1}" style="width:100%">${optKhoi(c.khoi)}</select></div>`).join('')}</div><div class="small muted" style="margin-top:4px">Bấm vào ảnh để xem to.</div><button class="btn" id="dsLuuAnh2" type="button" style="margin-top:8px">💾 Lưu ${chon.length} ảnh để đối chiếu</button>` : '';
    const nut = q('#dsLuuAnh'); nut.disabled = !chon.length; nut.textContent = chon.length ? `💾 Lưu ảnh (${chon.length}) để đối chiếu` : '💾 Lưu ảnh'; q('#dsLuuGy').textContent = chon.length ? 'Kiểm tra khối của từng ảnh rồi bấm Lưu ảnh' : 'Chọn tệp ảnh trước, nút Lưu ảnh mới sáng lên';
    q('#dsLuuAnh2')?.addEventListener('click', (e) => luuAnh(e.target));
    guiXem(q('#dsChon'));
    q('#dsChon').querySelectorAll('[data-ck]').forEach((x) => x.addEventListener('change', () => { chon[Number(x.dataset.ck)].khoi = Number(x.value) || null; }));
  };
  q('#dsLuuAnh').addEventListener('click', (e) => luuAnh(e.target));
  q('#dsFile').addEventListener('change', (e) => {
    chon.forEach((c) => URL.revokeObjectURL(c.url));
    chon = [...e.target.files].map((f, i) => ({ f, url: URL.createObjectURL(f), khoi: [10, 11, 12][i] || null }));
    veChon();
  });
  async function luuAnh(btn) {
    if (chon.some((c) => !c.khoi)) { toast('Chọn khối cho từng ảnh trước khi lưu', 'bad'); return; }
    let n = 0;
    await lam(btn, async () => { for (const c of chon) { const { b64 } = await thuNhoAnh(c.f); await post('/nen-nep/anh', { tuan_id: t.id, anh: b64, dung_ai: false, khoi: c.khoi }); n++; } }, null);
    if (n) { toast(`Đã lưu ${n} ảnh. Bấm khối → lớp để đối chiếu`, 'ok'); chon.forEach((c) => URL.revokeObjectURL(c.url)); chon = []; q('#dsFile').value = ''; veChon(); }
    await taiAnh();
  }
  async function taiAnh() {
    try { anhDa = await get(`/nen-nep/anh?tuan_id=${t.id}`); } catch { anhDa = []; }
    q('#dsAnhDa').innerHTML = anhDa.length ? `<div class="small muted">✓ Ảnh đã lưu của tuần ${t.so_tuan} (đổi khối nếu cần; ảnh khối nào hiện cạnh bảng lớp của khối đó):</div><div class="row" style="gap:10px;flex-wrap:wrap">${anhDa.map((a) => `<div style="width:130px"><a href="${urlAnh(a.id)}" target="_blank" rel="noopener"><img src="${urlAnh(a.id)}" data-xem="${urlAnh(a.id)}" data-tdx="Ảnh đã lưu #${a.id} (khối ${a.khoi || '?'})" title="Bấm để xem ảnh to" alt="Ảnh #${a.id}" style="width:100%;border:1px solid #ccc;border-radius:6px;cursor:zoom-in"></a>
        <select data-ak="${a.id}" aria-label="Khối của ảnh ${a.id}" style="width:100%">${optKhoi(a.khoi)}</select><button class="btn sm ghost" data-ax="${a.id}" type="button">Xoá ảnh</button></div>`).join('')}</div>` : '<div class="small muted">Tuần này chưa lưu ảnh nào.</div>';
    guiXem(q('#dsAnhDa'));
    q('#dsAnhDa').querySelectorAll('[data-ak]').forEach((x) => x.addEventListener('change', async () => { if (await lam(x, () => put(`/nen-nep/anh/${x.dataset.ak}/khoi`, { khoi: Number(x.value) || null }), 'Đã đổi khối của ảnh') !== undefined) { await taiAnh(); anhBenBang(); } }));
    q('#dsAnhDa').querySelectorAll('[data-ax]').forEach((b) => b.addEventListener('click', async () => { if (await xacNhan('Xoá ảnh này?', 'Xoá') && await lam(b, () => post(`/nen-nep/anh/${b.dataset.ax}/hoan-tac`, {}), 'Đã xoá ảnh') !== undefined) { await taiAnh(); anhBenBang(); } }));
    q('#dsThem').open = !anhDa.length || q('#dsThem').open;
    anhBenBang();
  }
  // Ảnh của khối đang chọn hiện cạnh bảng học sinh để đối chiếu
  function anhBenBang() {
    const box = q('#dsAnhKhoi'); if (!box) return;
    const ds = anhDa.filter((a) => a.khoi === khoi);
    box.innerHTML = ds.length ? ds.map((a) => `<a href="${urlAnh(a.id)}" target="_blank" rel="noopener" title="Bấm để xem ảnh to"><img src="${urlAnh(a.id)}" data-xem="${urlAnh(a.id)}" data-tdx="Ảnh bảng tổng hợp khối ${khoi}" alt="Ảnh bảng tổng hợp khối ${khoi}" style="width:100%;border:1px solid #ccc;border-radius:6px;margin-bottom:6px;cursor:zoom-in"></a>`).join('') + `<div class="small muted">Ảnh khối ${khoi} — đối chiếu với lớp ${esc(lop || '')}</div>`
      : `<div class="note warn small">Chưa có ảnh của khối ${khoi}. Chọn tệp ở trên, chọn khối rồi bấm <b>Lưu ảnh</b>.</div>`;
    guiXem(box);
  }

  veKieu(); veKhoi(); veLop(); tongKhoi(); taiAnh();
}
