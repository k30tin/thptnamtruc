// HỘI THI: tải ảnh thông báo kết quả → máy đọc ra từng lớp → duyệt → lưu và tính điểm học kỳ. Có nhập tay nhanh.
import { get, post, put, del, luuChuoi } from '../api.js';
import { S } from '../app.js';
import { esc, so, lam, toast, xacNhan, optionsLop, giaTri, pill, bang, dau } from '../ui.js';
import { khungDocAnh, khungChonAnh, xemAnh } from './_anh.js';

const KQ = { nhat: 'Giải nhất', nhi: 'Giải nhì', ba: 'Giải ba', kk: 'Giải tư', nam: 'Giải năm', tren_tb: 'Trên trung bình khối', tham_gia: 'Không có giải', xung_phong: 'Xung phong tổ chức / gửi bài', khong_tham_gia: 'Lớp không thi / không tham gia / đối phó (trừ điểm)' };
const diemLop = (k) => { const g = S.cfg.giai_lop; return g[k] ?? (k === 'nam' || k === 'tham_gia' ? 3 : k === 'xung_phong' ? S.cfg.xung_phong : k === 'khong_tham_gia' ? S.cfg.khong_tham_gia : 0); };
const KQ_NGAN = { nhat: 'Nhất', nhi: 'Nhì', ba: 'Ba', kk: 'Tư', nam: 'Năm', tren_tb: 'Trên TB', tham_gia: 'Không giải', xung_phong: 'Xung phong', khong_tham_gia: 'Không thi' };
const HIEN = ['nhat', 'nhi', 'ba', 'kk', 'nam'];
const optKq = (chon, coTrong = true) => (coTrong ? `<option value="" ${chon === '' ? 'selected' : ''}>— (khối không thi / chưa nhập)</option>` : '') + Object.entries(KQ).filter(([v]) => HIEN.includes(v) || v === chon || v === 'tham_gia' || v === 'khong_tham_gia').map(([v, t]) => `<option value="${v}" ${v === chon ? 'selected' : ''}>${t}</option>`).join('');

export async function render(root) {
  const st = { hk: 1, khoiTk: 0, ds: [] };
  root.innerHTML = `<h1>Kết quả hội thi</h1>
    <p class="muted small">Kết quả hội thi, ngoại khoá của từng lớp. Điểm cộng vào học kỳ của lớp: nhất ${S.cfg.giai_lop.nhat} · nhì ${S.cfg.giai_lop.nhi} · ba ${S.cfg.giai_lop.ba} · tư ${S.cfg.giai_lop.kk} · năm ${S.cfg.giai_lop.nam ?? 3} · không có giải (lớp có tham gia) +3. Mỗi nội dung chỉ tính giải cao nhất; điểm của GVCN tự tính theo bảng riêng.</p>
    <div id="dk"></div>
    <div class="row between" style="margin:12px 0"><div class="seg"><button data-hk="1">Học kỳ I</button><button data-hk="2">Học kỳ II</button></div></div>
    <div class="card"><h2>Dán bảng kết quả (Lớp – Xếp thứ)</h2>
      <p class="small muted">Cách nhanh nhất khi đã có bảng kết quả dạng chữ: mở bảng trong Word/Excel, bôi đen cột <b>Lớp</b> và <b>Xếp thứ</b> (có thể kèm cả bảng), sao chép rồi dán vào ô dưới. Xếp thứ 1, 2, 3, 4 tương ứng giải nhất, nhì, ba, khuyến khích; các thứ hạng khác không có giải. Sếp sửa lại ở bước duyệt nếu nhà trường quy định khác.</p>
      <textarea id="dan" style="min-height:120px" placeholder="12A6&#9;1&#10;12A3&#9;2&#10;12A11&#9;3"></textarea>
      <div style="margin-top:10px"><button class="btn" id="btnDan">Đọc bảng đã dán</button> <button class="btn sec" id="btnTayKhoi" type="button">Hoặc nhập tay theo khối (10A1…12A11)</button></div></div>
    <div class="card" id="tai"></div><div id="duyet"></div>
    <div class="card"><h2>Lớp xung phong gửi bài dự thi cấp trên <span class="pill ok">+${S.cfg.xung_phong} điểm / lần</span></h2>
      <p class="small muted">Dùng cho cuộc thi do <b>cấp trên phát động</b>: lớp đăng ký xung phong và được chọn gửi bài / sản phẩm dự thi thì mỗi lần được cộng ${S.cfg.xung_phong} điểm (GVCN cộng thêm theo tiêu chí VI.3). Ghi tên cuộc thi, tick các lớp được chọn gửi bài. Nếu lớp sau đó còn đạt giải ở chính cuộc thi này thì ghi riêng ở phần Kết quả, hai khoản không chặn nhau.</p>
      <form id="xp"><div class="fgrid"><div class="full"><label for="xpNd">Tên cuộc thi cấp trên</label><input id="xpNd" maxlength="150" required placeholder="VD: Cuộc thi Tìm hiểu pháp luật cấp tỉnh"></div></div>
        ${[10, 11, 12].map((k) => `<h3>Khối ${k}</h3><div class="grid g4">${S.lops.filter((l) => l.khoi === k).map((l) => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="xp_${l.id}"> ${l.ten}</label>`).join('')}</div>`).join('')}
        <div style="margin-top:14px"><button class="btn">Lưu các lớp xung phong (+${S.cfg.xung_phong} điểm mỗi lớp)</button></div></form></div>
    <div class="card"><h2>Bảng tổng hợp điểm các hội thi</h2>
      <p class="small muted">Mỗi hội thi đã lưu <b>tự thành một cột</b> (xếp theo thứ tự đã nhập). Ô ghi giải và điểm cộng của lớp; <b>Tổng điểm</b> là tổng các hội thi trong học kỳ, bằng điểm hội thi ở Tổng hợp → Học kỳ. Dấu — là lớp không có dòng kết quả ở hội thi đó (VD khối không thi).</p>
      <div class="row between" style="gap:10px;flex-wrap:wrap;margin:8px 0"><div class="seg" id="tkKhoi"><button data-k="0" class="on">Cả 3 khối</button><button data-k="10">Khối 10</button><button data-k="11">Khối 11</button><button data-k="12">Khối 12</button></div><button class="btn sm sec" id="tkCsv" type="button">⬇ Tải bảng (Excel/CSV)</button></div>
      <div id="tk"></div></div>
    <div class="card"><h2>Kết quả đã lưu</h2><div id="ds"></div></div>
    <details class="card"><summary>Nhập tay nhanh nhiều lớp (không cần ảnh)</summary><div id="tay" style="margin-top:12px"></div></details>`;
  const q = (s) => root.querySelector(s);
  const veHk = () => root.querySelectorAll('[data-hk]').forEach((b) => { b.classList.toggle('on', Number(b.dataset.hk) === st.hk); b.onclick = () => { st.hk = Number(b.dataset.hk); veHk(); q('#duyet').innerHTML = ''; taiDs(); }; });

  q('#btnTayKhoi').addEventListener('click', () => { veDuyet({ anh_id: null, ban_nhap: { tieu_de: '', ds: [], bo_qua: [] }, tu_dong: false, canh_bao: '' }); q('#duyet').scrollIntoView({ behavior: 'smooth' }); });
  q('#btnDan').addEventListener('click', async (e) => {
    const ban = await lam(e.target, () => post('/hoat-dong/doc-bang', { text: q('#dan').value }));
    if (ban) veDuyet({ anh_id: null, ban_nhap: ban, tu_dong: true, canh_bao: '' });
  });
  khungChonAnh(q('#tai'), {
    tieuDe: 'Tải ảnh kết quả hội thi', loai: 'hoi_thi', coBang: true,
    goiY: 'Tải ảnh chụp (hoặc ảnh chụp màn hình) <b>bảng thông báo kết quả</b> có cột Lớp – Xếp thứ. Máy đọc ra từng lớp để sếp đối chiếu cạnh ảnh rồi mới lưu. Nếu Ban giám khảo dùng phiếu tô ô của hệ thống thì chọn "Phiếu in từ hệ thống".',
    onXong: (dl) => veDuyet(dl),
  });

  function veDuyet(dl) {
    const bn = dl.ban_nhap; const tuDong = dl.tu_dong;
    // Bảng theo KHỐI (1.40.0): luôn đủ 33 lớp xếp 10A1…10A11, 11A1…, 12A1…; lớp máy đọc được thì tick sẵn, còn lại sếp chọn giải rồi dòng tự tick.
    const doc = new Map(bn.ds.map((x) => [x.lop_id, x]));
    const theoKhoi = (id) => { const l = S.lops.find((z) => z.id === id); return l ? l.khoi : Number(String(id).match(/^\d+/)?.[0]) || 0; };
    const tatCa = [...new Set([...S.lops.map((l) => l.id), ...doc.keys()])].sort((x, y) => theoKhoi(x) - theoKhoi(y) || String(x).localeCompare(String(y), 'vi', { numeric: true }));
    // 1.64.0: sếp TICK khối nào có thi (ảnh/bảng dán thì máy tick sẵn theo lớp đọc được); chỉ hiện lớp của khối đó. Lớp khối có thi mà chưa có kết quả = không tham gia.
    const khoiThi = new Set(dl.khoi_thi || bn.ds.map((x) => theoKhoi(x.lop_id)));
    const pillVang = '<span class="pill warn" title="Khối này có thi nhưng lớp chưa có kết quả: mặc định là không tham gia (bị trừ điểm). Lớp nào có thi thì chọn lại giải.">⚠ chưa có kết quả</span> ';
    const dong = (id) => { const x = doc.get(id); const co = !!x; const kh = theoKhoi(id); const thi = khoiThi.has(kh); const vang = !co && thi; const ketQua = co ? x.ket_qua : vang ? 'khong_tham_gia' : '';
      return `<tr data-lop="${id}" data-khoi="${kh}" data-goc="${co ? x.ket_qua : ''}" ${thi ? '' : 'hidden'}><td><input type="checkbox" class="giu" ${co || vang ? 'checked' : ''} aria-label="Lưu dòng này"></td><td>Khối ${kh}</td><td><b>${id}</b>${co && x.chac_chan === false ? ' <span class="pill warn" title="Máy đọc chưa chắc, hãy đối chiếu ảnh">⚠ kiểm tra</span>' : ''}</td>
      <td><span class="vang">${vang ? pillVang : ''}</span><select class="kq">${optKq(ketQua, true)}</select>${co && x.xep_thu ? `<span class="small muted"> · ảnh: thứ ${x.xep_thu}</span>` : ''}</td><td class="num dl">${ketQua ? dau(diemLop(ketQua)) : '<span class="muted">—</span>'}</td></tr>`; };
    q('#duyet').innerHTML = `<div class="card"><h2>2. Duyệt kết quả trước khi lưu</h2>
      ${dl.canh_bao ? `<div class="note ${tuDong ? 'warn' : ''} small">${esc(dl.canh_bao)}</div>` : ''}
      ${bn.bo_qua?.length ? `<div class="note warn small">Máy bỏ qua: ${bn.bo_qua.map(esc).join('; ')}</div>` : ''}
      <div class="grid ${dl.anh_id ? 'g2' : ''}" style="align-items:start">
        ${dl.anh_id ? `<div><img src="/api/anh/${dl.anh_id}" alt="Ảnh kết quả" style="width:100%;border:1px solid var(--line);border-radius:10px;cursor:zoom-in" id="anhXem"><div class="hint">Bấm vào ảnh để phóng to và đối chiếu. Máy đọc chữ có thể nhầm, nhất là chữ viết tay.</div></div>` : ''}
        <div><div class="fgrid"><div class="full"><label for="ndHt">Tên nội dung thi / hoạt động</label><input id="ndHt" maxlength="150" value="${esc(bn.tieu_de || '')}" placeholder="VD: Hội thi phòng chống ma tuý cấp trường"></div></div>
          <div id="khoiThi" class="row" style="gap:16px;margin-top:12px;align-items:center;flex-wrap:wrap"><b>Khối nào tham gia hội thi này?</b>${[10, 11, 12].map((k) => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-k="${k}" ${khoiThi.has(k) ? 'checked' : ''}> Khối ${k}</label>`).join('')}</div>
          <div class="note small" id="chuaChonKhoi" ${khoiThi.size ? 'hidden' : ''}>Sếp tick khối có thi ở trên để hiện danh sách lớp.</div>
          <div class="hint" style="margin:6px 0">Tick đúng khối có thi (VD kéo co: khối 10, 11; bóng chuyền: khối 12) thì <b>chỉ hiện lớp của khối đó</b>; khối không tick bị ẩn và không tính điểm. Lớp thuộc khối có thi thì <b>bắt buộc có kết quả</b>: lớp không thi / chưa nhập là “Lớp không thi / không tham gia” và <b>bị trừ ${-diemLop('khong_tham_gia')} điểm</b> (GVCN −5, tiêu chí IV.4). Lớp nào thực ra có thi thì chọn lại giải. Hạng 1–5 = nhất, nhì, ba, tư, năm (+20, +15, +10, +5, +3); các hạng thấp hơn = Không có giải (+3).</div>
          <div class="tw" style="margin-top:6px;max-height:520px;overflow:auto"><table class="table-in"><thead><tr><th>Lưu</th><th>Khối</th><th>Lớp</th><th>Xếp thứ / Giải</th><th>Điểm lớp</th></tr></thead><tbody id="tb">${tatCa.map(dong).join('')}</tbody></table></div></div></div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" id="huy">Bỏ bản này</button><button class="btn" id="luu">Lưu kết quả & tính điểm</button></div></div>`;
    const tb = q('#tb');
    const capVang = (tr) => { tr.querySelector('.vang').innerHTML = tr.querySelector('.kq').value === 'khong_tham_gia' && !tr.dataset.goc ? pillVang : ''; };
    tb.querySelectorAll('tr').forEach((tr) => tr.querySelector('.kq').addEventListener('change', (e) => { tr.querySelector('.dl').innerHTML = e.target.value ? dau(diemLop(e.target.value)) : '<span class="muted">—</span>'; tr.querySelector('.giu').checked = !!e.target.value; capVang(tr); }));
    const apKhoi = () => {
      const bat = new Set([...q('#khoiThi').querySelectorAll('input:checked')].map((c) => Number(c.dataset.k)));
      tb.querySelectorAll('tr').forEach((tr) => {
        const sel = tr.querySelector('.kq'); const thi = bat.has(Number(tr.dataset.khoi));
        tr.hidden = !thi;
        if (thi && !sel.value) sel.value = tr.dataset.goc || 'khong_tham_gia';
        if (!thi) sel.value = '';
        tr.querySelector('.giu').checked = !!sel.value;
        tr.querySelector('.dl').innerHTML = sel.value ? dau(diemLop(sel.value)) : '<span class="muted">—</span>';
        capVang(tr);
      });
      q('#chuaChonKhoi').hidden = bat.size > 0;
    };
    q('#khoiThi').querySelectorAll('input').forEach((c) => c.addEventListener('change', apKhoi));
    q('#anhXem')?.addEventListener('click', () => xemAnh(dl.anh_id));
    q('#huy').addEventListener('click', () => { q('#duyet').innerHTML = ''; });
    q('#luu').addEventListener('click', async (e) => {
      const ds = [...tb.querySelectorAll('tr')].filter((tr) => tr.querySelector('.giu').checked && tr.querySelector('.kq').value).map((tr) => ({ lop_id: tr.dataset.lop, ket_qua: tr.querySelector('.kq').value }));
      if (!ds.length) return toast('Chưa có lớp nào được tick lưu', 'bad');
      const vang = ds.filter((d) => d.ket_qua === 'khong_tham_gia');
      if (vang.length && !(await xacNhan(`${vang.length} lớp (${vang.map((d) => d.lop_id).join(', ')}) sẽ bị TRỪ ĐIỂM vì không thi / không tham gia. Đúng như vậy chứ?`, 'Đúng, lưu'))) return;
      const r = await lam(e.target, () => post('/hoat-dong/luu-tu-anh', { anh_id: dl.anh_id, hoc_ky: st.hk, noi_dung: q('#ndHt').value, ds }));
      if (!r) return;
      toast(`Đã lưu ${r.da_luu.length} lớp${r.bo_qua.length ? `, bỏ qua ${r.bo_qua.length}` : ''}`, 'ok');
      q('#duyet').innerHTML = `<div class="card"><h2>Đã lưu và tính điểm</h2>${bang([{ t: 'Lớp', k: 'lop_id' }, { t: 'Kết quả', k: (x) => KQ[x.ket_qua] }, { t: 'Điểm cộng cho lớp', k: (x) => `<b>${dau(x.diem_lop)}</b>`, num: true }, { t: 'Điểm GVCN', k: (x) => dau(x.diem_gvcn), num: true }], r.da_luu)}
        ${r.bo_qua.length ? `<div class="note warn small">Bỏ qua: ${r.bo_qua.map((b) => `${b.lop_id} (${esc(b.ly_do)})`).join('; ')}</div>` : ''}<p class="small muted">Điểm đã cộng vào học kỳ ${st.hk} của lớp và hiện ở <a href="#/tong-hop">Tổng hợp → Học kỳ</a>.</p></div>`;
      taiDs();
    });
  }

  async function taiDs() {
    const ds = await get(`/hoat-dong?hoc_ky=${st.hk}`);
    st.ds = ds; veTk();
    const nhom = [...new Set(ds.map((x) => x.noi_dung))];
    q('#ds').innerHTML = nhom.length ? nhom.map((n) => {
      const dong_ = ds.filter((x) => x.noi_dung === n); const anh = dong_.find((x) => x.anh_id)?.anh_id;
      return `<h3 style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">${esc(n)} <span class="pill">Khối ${[...new Set(dong_.map((x) => parseInt(x.lop_id, 10)).filter(Boolean))].sort((a, b) => a - b).join(', ')}</span> ${anh ? `<button class="btn sm ghost" data-anh="${anh}">Xem ảnh</button> <button class="btn sm ghost" data-hoantac="${anh}">Hoàn tác cả lô</button>` : ''}</h3>
        ${bang([{ t: 'Lớp', k: 'lop_id' }, { t: 'Kết quả', k: (x) => KQ[x.ket_qua] }, { t: 'Điểm lớp', k: (x) => `<b>${dau(diemLop(x.ket_qua))}</b>`, num: true }, { t: 'Hình ảnh', k: (x) => x.anh_id ? `<button class="btn sm sec" data-anh="${x.anh_id}" title="Mở ảnh kết quả để đối chiếu lớp ${esc(x.lop_id)}">🖼 Hình ảnh</button>` : '<span class="small muted">Chưa có ảnh</span>' }, { t: '', k: (x) => `${x.ket_qua === 'xung_phong' ? '' : `<button class="btn sm sec" data-sua="${x.id}" data-lop="${esc(x.lop_id)}" data-nd="${esc(x.noi_dung)}" data-kq="${x.ket_qua}" title="Sửa giải của lớp ${esc(x.lop_id)}">✏️ Chỉnh sửa</button> `}<button class="btn sm ghost" data-x="${x.id}">Xoá</button>` }], dong_.sort((a, b) => a.lop_id.localeCompare(b.lop_id, 'vi', { numeric: true })))}`;
    }).join('') : '<p class="muted">Chưa có kết quả nào trong học kỳ này.</p>';
    q('#ds').querySelectorAll('[data-anh]').forEach((b) => b.addEventListener('click', () => xemAnh(b.dataset.anh)));
    q('#ds').querySelectorAll('[data-hoantac]').forEach((b) => b.addEventListener('click', async () => { if (await xacNhan('Hoàn tác: xoá toàn bộ kết quả được lưu từ ảnh này?', 'Hoàn tác')) { await lam(b, () => post(`/anh/${b.dataset.hoantac}/hoan-tac`), 'Đã hoàn tác cả lô'); taiDs(); } }));
    // Chỉnh sửa ngay tại dòng: ô Kết quả thành hộp chọn, cột nút thành 💾 Lưu / Huỷ (1.63.0)
    q('#ds').querySelectorAll('[data-sua]').forEach((b) => b.addEventListener('click', () => {
      const tr = b.closest('tr'); const o = tr.children; // 0 Lớp · 1 Kết quả · 2 Điểm lớp · 3 Hình ảnh · 4 nút
      const opts = Object.entries(KQ).filter(([v]) => v !== 'xung_phong').map(([v, t]) => `<option value="${v}" ${v === b.dataset.kq ? 'selected' : ''}>${t}</option>`).join('');
      o[1].innerHTML = `<select aria-label="Kết quả đúng của lớp ${esc(b.dataset.lop)}">${opts}</select>`;
      const sel = o[1].querySelector('select');
      sel.addEventListener('change', () => { o[2].innerHTML = `<b>${dau(diemLop(sel.value))}</b>`; });
      tr.style.background = '#fff8dc';
      o[4].innerHTML = '<button class="btn sm" data-luu>💾 Lưu</button> <button class="btn sm ghost" data-huy>Huỷ</button>';
      o[4].querySelector('[data-huy]').addEventListener('click', () => taiDs());
      o[4].querySelector('[data-luu]').addEventListener('click', async (e) => {
        if (sel.value === b.dataset.kq) return taiDs();
        const r = await lam(e.target, () => put(`/hoat-dong/${b.dataset.sua}`, { ket_qua: sel.value }), `Đã lưu: lớp ${b.dataset.lop} → ${KQ[sel.value]}`);
        if (r !== undefined) taiDs();
      });
      sel.focus();
    }));
    q('#ds').querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', async () => { if (await xacNhan('Xoá kết quả này?', 'Xoá')) { await lam(b, () => del(`/hoat-dong/${b.dataset.x}`), 'Đã xoá'); taiDs(); } }));
  }

  /** Bảng tổng hợp điểm (1.65.0): mỗi nội dung hội thi đã lưu là một cột; tổng điểm = tổng các cột. Điểm tính như `diemLop` (giống máy chủ). */
  function tinhTk() {
    const ds = st.ds; const dauTien = new Map();
    for (const x of ds) if (!dauTien.has(x.noi_dung) || x.id < dauTien.get(x.noi_dung)) dauTien.set(x.noi_dung, x.id);
    const cot = [...dauTien.entries()].sort((a, b) => a[1] - b[1]).map((e) => e[0]);
    const lops = S.lops.filter((l) => !st.khoiTk || l.khoi === st.khoiTk).sort((a, b) => a.khoi - b.khoi || String(a.id).localeCompare(String(b.id), 'vi', { numeric: true }));
    const dong = lops.map((l, i) => {
      const o = cot.map((n) => { const r = ds.filter((x) => x.lop_id === l.id && x.noi_dung === n); return r.length ? { d: r.reduce((s, x) => s + diemLop(x.ket_qua), 0), t: r.map((x) => KQ_NGAN[x.ket_qua] || x.ket_qua).join(' + '), anh: (r.find((x) => x.anh_id) || {}).anh_id } : null; });
      return { stt: i + 1, lop: l.id, o, tong: Math.round(o.reduce((s, c) => s + (c ? c.d : 0), 0) * 100) / 100 };
    });
    return { cot, dong };
  }
  function veTk() {
    const { cot, dong } = tinhTk();
    const anhCot = (n) => (st.ds.find((x) => x.noi_dung === n && x.anh_id) || {}).anh_id; // ảnh đại diện của hội thi (ghi ở tiêu đề cột)
    q('#tk').innerHTML = !cot.length ? '<p class="muted">Chưa có hội thi nào trong học kỳ này. Mỗi hội thi đã lưu sẽ tự thành một cột.</p>'
      : `<div class="bang-tuan tk-hoithi">${bang([{ t: 'STT', k: (x) => x.stt, num: true }, { t: 'Lớp', k: (x) => `<b>${esc(x.lop)}</b>` },
        ...cot.map((n, i) => ({ t: `${esc(n)}${anhCot(n) ? ` <button class="btn sm ghost" type="button" data-anh="${anhCot(n)}" title="Xem ảnh kết quả của hội thi này">🖼</button>` : ''}`, k: (x) => (x.o[i] ? `<span class="small muted">${esc(x.o[i].t)}</span><br><b>${dau(x.o[i].d)}</b>${x.o[i].anh ? ` <button class="btn sm sec" type="button" data-anh="${x.o[i].anh}" title="Mở ảnh kết quả của hội thi này (lớp ${esc(x.lop)})">🖼 Ảnh</button>` : ''}` : '<span class="muted">—</span>'), num: true })),
        { t: 'Tổng điểm', k: (x) => `<b>${dau(x.tong)}</b>`, num: true }], dong)}</div>`;
    q('#tk').querySelectorAll('[data-anh]').forEach((b) => b.addEventListener('click', () => xemAnh(b.dataset.anh)));
  }
  q('#tkKhoi').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    st.khoiTk = Number(b.dataset.k); q('#tkKhoi').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); veTk();
  }));
  q('#tkCsv').addEventListener('click', () => {
    const { cot, dong } = tinhTk(); if (!cot.length) return toast('Chưa có hội thi nào để tải', 'bad');
    const o = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const dongCsv = [['STT', 'Lớp', ...cot, 'Tổng điểm'].map(o).join(','), ...dong.map((x) => [x.stt, o(x.lop), ...x.o.map((c) => (c ? c.d : '')), x.tong].join(','))];
    luuChuoi('﻿' + dongCsv.join('\r\n'), `tong-hop-hoi-thi-hk${st.hk}${st.khoiTk ? `-khoi${st.khoiTk}` : ''}.csv`);
  });

  function veTay() {
    q('#tay').innerHTML = `<form id="nh"><div class="fgrid"><div class="full"><label>Tên nội dung thi / hoạt động</label><input name="noi_dung" required maxlength="150"></div></div>
      <div class="row" id="tayKhoi" style="gap:16px;margin:10px 0;align-items:center;flex-wrap:wrap"><b>Khối tham gia:</b>${[10, 11, 12].map((k) => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-k="${k}" checked> Khối ${k}</label>`).join('')}<span class="small muted">Bỏ tick khối không thi để ẩn các lớp khối đó.</span></div>
      ${[10, 11, 12].map((k) => `<div data-blk="${k}"><h3>Khối ${k}</h3><div class="grid g4">${S.lops.filter((l) => l.khoi === k).map((l) => `<div><label>${l.ten}</label><select name="k_${l.id}"><option value="">—</option>${optKq('')}</select></div>`).join('')}</div></div>`).join('')}
      <div style="margin-top:14px"><button class="btn">Lưu kết quả các lớp đã chọn</button></div></form>`;
    q('#tayKhoi').querySelectorAll('input').forEach((c) => c.addEventListener('change', () => {
      const blk = q(`#tay [data-blk="${c.dataset.k}"]`); blk.hidden = !c.checked;
      if (!c.checked) blk.querySelectorAll('select').forEach((s) => { s.value = ''; });
    }));
    q('#nh').addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = giaTri(e.target); const muc = Object.entries(v).filter(([k, x]) => k.startsWith('k_') && x);
      if (!muc.length) return toast('Chọn kết quả cho ít nhất một lớp', 'bad');
      let ok = 0; const loi = [];
      for (const [k, x] of muc) { try { await post('/hoat-dong', { hoc_ky: st.hk, lop_id: k.slice(2), noi_dung: v.noi_dung, ket_qua: x }); ok++; } catch (er) { loi.push(`${k.slice(2)}: ${er.message}`); } }
      if (ok) toast(`Đã lưu ${ok} lớp`, 'ok'); if (loi.length) toast(loi.join(' | '), 'bad');
      taiDs();
    });
  }

  q('#xp').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nd = q('#xpNd').value.trim(); const chon = [...q('#xp').querySelectorAll('input[type=checkbox]:checked')].map((c) => c.name.slice(3));
    if (!chon.length) return toast('Tick ít nhất một lớp được chọn gửi bài', 'bad');
    let ok = 0; const loi = [];
    for (const lop of chon) { try { await post('/hoat-dong', { hoc_ky: st.hk, lop_id: lop, noi_dung: nd, ket_qua: 'xung_phong' }); ok++; } catch (er) { loi.push(`${lop}: ${er.message}`); } }
    if (ok) { toast(`Đã cộng ${S.cfg.xung_phong} điểm cho ${ok} lớp xung phong`, 'ok'); q('#xp').reset(); }
    if (loi.length) toast(loi.join(' | '), 'bad');
    taiDs();
  });
  veHk(); veTay(); await Promise.all([khungDocAnh(q('#dk')), taiDs()]);
}
