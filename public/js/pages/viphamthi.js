// VI PHẠM QUY CHẾ THI / THÁI ĐỘ SAI TRONG KỲ THI CHUNG (1.53.0): sổ học sinh vi phạm theo từng kỳ thi + ảnh biên bản.
// Nhà trường chốt 15/11/2026: mỗi học sinh vi phạm, mỗi lần, trừ 30 điểm vào TỔNG ĐIỂM HỌC KỲ của lớp
// (thi giữa kỳ I, thi học kỳ I → học kỳ I; thi giữa kỳ II, thi học kỳ II → học kỳ II). Máy chủ tự trừ ở mục Tổng hợp → Học kỳ.
import { get, post, del } from '../api.js';
import { thuNhoAnh } from './_anh.js';
import { S } from '../app.js';
import { esc, lam, toast, tabs, xacNhan, xemAnhTo } from '../ui.js';

const KY = [['gk1', 'Thi giữa kỳ I'], ['hk1', 'Thi học kỳ I'], ['gk2', 'Thi giữa kỳ II'], ['hk2', 'Thi học kỳ II']];
const LOAI = { quy_che: 'Vi phạm quy chế thi', thai_do: 'Thái độ sai trong kỳ thi chung' };
const DIEM_TRU = 30;
const hkCua = (ky) => (ky.endsWith('1') ? 'I' : 'II');

export async function render(root) {
  const st = { ky: 'gk1', lop: S.lops[0]?.id || '' };
  let dsHs = []; let data = { ds: [], anh: [] }; let chon = []; let nhap = []; // nhap: các dòng đã nhập vào bảng nhưng CHƯA bấm Lưu
  root.innerHTML = `<h1>Vi phạm quy chế thi</h1><div id="tb"></div><div id="nd"></div>`;
  const nd = root.querySelector('#nd');
  const veTabs = () => {
    root.querySelector('#tb').innerHTML = tabs(KY, st.ky);
    root.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { if (nhap.length && !confirm(`Còn ${nhap.length} học sinh chưa lưu. Chuyển kỳ thi sẽ mất các dòng này. Chuyển không?`)) return; nhap = []; st.ky = b.dataset.tab; chon.forEach((c) => URL.revokeObjectURL(c.url)); chon = []; veTabs(); tai(); }));
  };
  async function taiHs() { try { dsHs = (await get(`/hoc-sinh?lop_id=${st.lop}`)).filter((h) => h.hoat_dong).sort((a, b) => Number(a.ma.split('-').pop()) - Number(b.ma.split('-').pop())); } catch { dsHs = []; } }
  async function tai() {
    nd.innerHTML = '<div class="muted small">Đang tải…</div>';
    try { [data] = await Promise.all([get(`/vi-pham-thi?ky_thi=${st.ky}`), taiHs()]); } catch (e) { nd.innerHTML = `<div class="note bad">${esc(e.message)}</div>`; return; }
    ve();
  }
  const tenKy = () => KY.find((k) => k[0] === st.ky)[1];

  function ve() {
    const theoLop = new Map(); for (const v of data.ds) theoLop.set(v.lop_id, (theoLop.get(v.lop_id) || 0) + 1);
    nd.innerHTML = `<div class="card"><h2>Ảnh biên bản, danh sách vi phạm — ${esc(tenKy())}</h2>
      <p class="small muted">Tải ảnh chụp biên bản hoặc danh sách học sinh vi phạm để lưu hồ sơ và đối chiếu (bấm ảnh để xem to).</p>
      <div class="row" style="gap:10px;align-items:center;flex-wrap:wrap"><input id="vFile" type="file" accept="image/*" multiple><button class="btn" id="vLuuAnh" type="button" disabled>💾 Lưu ảnh</button><span class="small muted" id="vGy">Chọn tệp ảnh trước, nút Lưu ảnh mới sáng lên</span></div>
      <div id="vChon" class="row" style="gap:10px;flex-wrap:wrap;margin-top:8px"></div>
      <h3 style="margin:14px 0 6px">Ảnh đã lưu</h3>
      <div class="row" style="gap:12px;flex-wrap:wrap">${data.anh.map((a) => `<div style="width:150px"><img src="/api/vi-pham-thi/anh/${a.id}" data-xem="/api/vi-pham-thi/anh/${a.id}" alt="Ảnh vi phạm #${a.id}" title="Bấm để xem to" style="width:100%;border:1px solid #ccc;border-radius:6px;cursor:zoom-in"><div class="small muted">${esc(String(a.tao_luc).slice(0, 16))}</div><button class="btn sm ghost" data-xa="${a.id}" type="button">Xoá ảnh</button></div>`).join('') || '<span class="muted small">Chưa có ảnh nào.</span>'}</div></div>
      <div class="card"><h2>${esc(tenKy())}</h2>
      <p class="small muted">Ghi học sinh <b>vi phạm quy chế thi</b> hoặc <b>thái độ sai trong kỳ thi chung</b> của kỳ thi này. Mỗi học sinh, mỗi lần: <b>trừ ${DIEM_TRU} điểm vào tổng điểm Học kỳ ${hkCua(st.ky)}</b> của lớp (máy tự trừ ở mục <i>Tổng hợp → Học kỳ</i>). Nhập từng học sinh rồi bấm <b>Thêm vào danh sách</b> (dòng màu vàng là <b>chưa lưu</b>), nhập xong cả danh sách thì bấm <b>💾 Lưu danh sách</b>. Dòng đã lưu mà ghi nhầm thì bấm ✕ để xoá, điểm được cộng lại ngay.</p>
      <div class="row" style="gap:10px;align-items:end;flex-wrap:wrap">
        <div><label for="vLop">Lớp</label><select id="vLop">${S.lops.map((l) => `<option value="${l.id}" ${l.id === st.lop ? 'selected' : ''}>${esc(l.ten || l.id)}</option>`).join('')}</select></div>
        <div style="min-width:220px"><label for="vHs">Học sinh (chọn trong danh sách lớp)</label><select id="vHs"><option value="">— chọn học sinh —</option>${dsHs.map((h) => `<option value="${esc(h.ma)}">${Number(h.ma.split('-').pop())}. ${esc(h.ho_ten || h.ma)}</option>`).join('')}</select></div>
        <div style="min-width:200px"><label for="vTen">hoặc gõ họ tên</label><input id="vTen" placeholder="Họ tên học sinh" autocomplete="off"></div>
        <div><label for="vLoai">Loại vi phạm</label><select id="vLoai">${Object.entries(LOAI).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>
        <div style="flex:1 1 200px"><label for="vNd">Ghi chú (môn thi, nội dung vi phạm)</label><input id="vNd" placeholder="Ví dụ: Môn Toán, mang tài liệu vào phòng thi" autocomplete="off"></div>
        <button class="btn sec" id="vThem" type="button">➕ Thêm vào danh sách</button></div>
      <div class="tw" style="margin-top:12px"><table class="table-in"><thead><tr><th>STT</th><th>Họ và tên học sinh</th><th>Lớp</th><th>Loại vi phạm</th><th>Ghi chú</th><th>Điểm trừ lớp</th><th></th></tr></thead><tbody>
      ${data.ds.map((v, i) => `<tr><td>${i + 1}</td><td><b>${esc(v.ho_ten)}</b> <span class="small muted">đã lưu</span></td><td>${esc(v.lop_id)}</td><td>${esc(LOAI[v.loai] || v.loai)}</td><td>${esc(v.noi_dung || '')}</td><td class="num"><span class="neg">−${DIEM_TRU}</span></td><td><button class="btn sm ghost" data-xoa="${v.id}" type="button" aria-label="Xoá dòng ${i + 1}">✕</button></td></tr>`).join('')}
      ${nhap.map((v, i) => `<tr style="background:#fff8d6"><td>${data.ds.length + i + 1}</td><td><b>${esc(v.ten)}</b> <span class="small" style="color:#9a6b00">chưa lưu</span></td><td>${esc(v.lop_id)}</td><td>${esc(LOAI[v.loai])}</td><td>${esc(v.noi_dung || '')}</td><td class="num"><span class="neg">−${DIEM_TRU}</span></td><td><button class="btn sm ghost" data-bo="${i}" type="button" aria-label="Bỏ dòng chưa lưu ${i + 1}">✕</button></td></tr>`).join('')}
      ${data.ds.length + nhap.length ? '' : '<tr><td colspan="7" class="muted">Chưa có học sinh vi phạm trong kỳ thi này.</td></tr>'}
      </tbody></table></div>
      <div class="row between" style="margin-top:10px;align-items:center;flex-wrap:wrap;gap:8px"><span class="small ${nhap.length ? '' : 'muted'}" id="vTt">${nhap.length ? `<b>${nhap.length} học sinh chưa lưu.</b> Bấm Lưu danh sách để ghi vào hệ thống và trừ điểm lớp.` : 'Chưa có dòng nào chờ lưu.'}</span><button class="btn" id="vLuu" type="button" ${nhap.length ? '' : 'disabled'}>💾 Lưu danh sách${nhap.length ? ` (${nhap.length} học sinh)` : ''}</button></div>
      ${theoLop.size ? `<div class="small" style="margin-top:8px"><b>Tổng hợp theo lớp:</b> ${[...theoLop.entries()].map(([l, n]) => `${esc(l)}: ${n} lượt (−${n * DIEM_TRU} đ)`).join(' · ')}</div>` : ''}
      </div>`;
    const q = (s) => nd.querySelector(s);
    q('#vLop').addEventListener('change', async (e) => { st.lop = e.target.value; await taiHs(); q('#vHs').innerHTML = `<option value="">— chọn học sinh —</option>${dsHs.map((h) => `<option value="${esc(h.ma)}">${Number(h.ma.split('-').pop())}. ${esc(h.ho_ten || h.ma)}</option>`).join('')}`; });
    q('#vThem').addEventListener('click', () => them(q));
    q('#vLuu').addEventListener('click', (e) => luuDs(e.target));
    nd.querySelectorAll('[data-bo]').forEach((b) => b.addEventListener('click', () => { nhap.splice(Number(b.dataset.bo), 1); ve(); }));
    q('#vTen').addEventListener('keydown', (e) => { if (e.key === 'Enter') them(q); });
    nd.querySelectorAll('[data-xoa]').forEach((b) => b.addEventListener('click', async () => { if (await xacNhan('Xoá dòng vi phạm này? Điểm của lớp được cộng lại.', 'Xoá') && await lam(b, () => del(`/vi-pham-thi/${b.dataset.xoa}`), 'Đã xoá') !== undefined) await tai(); }));
    nd.querySelectorAll('img[data-xem]').forEach((im) => im.addEventListener('click', () => xemAnhTo(im.dataset.xem, `Ảnh vi phạm ${tenKy()}`)));
    nd.querySelectorAll('[data-xa]').forEach((b) => b.addEventListener('click', async () => { if (await xacNhan('Xoá ảnh này?', 'Xoá') && await lam(b, () => del(`/vi-pham-thi/anh/${b.dataset.xa}`), 'Đã xoá ảnh') !== undefined) await tai(); }));
    q('#vFile').addEventListener('change', (e) => { chon.forEach((c) => URL.revokeObjectURL(c.url)); chon = [...e.target.files].map((f) => ({ f, url: URL.createObjectURL(f) })); veChon(); });
    q('#vLuuAnh').addEventListener('click', (e) => luuAnh(e.target));
    veChon();
  }

  /** Thêm một học sinh vào danh sách chờ (chưa ghi vào hệ thống). */
  function them(q) {
    const hs = q('#vHs').value; const ten = q('#vTen').value.trim();
    if (!hs && !ten) { toast('Chọn học sinh trong danh sách hoặc gõ họ tên', 'bad'); return; }
    const lop = q('#vLop').value; const loai = q('#vLoai').value; const nd_ = q('#vNd').value;
    const tenHs = ten || dsHs.find((h) => h.ma === hs)?.ho_ten || hs;
    if (nhap.some((x) => x.lop_id === lop && x.loai === loai && ((hs && x.hs_ma === hs) || (!hs && x.ten === tenHs))) && !confirm(`${tenHs} đã có trong danh sách chờ lưu với cùng loại vi phạm. Thêm thêm một lần nữa (vi phạm lần thứ hai)?`)) return;
    nhap.push({ lop_id: lop, hs_ma: hs, ten: tenHs, ho_ten: ten, loai, noi_dung: nd_ });
    st.lop = lop; ve(); // vẽ lại, giữ lớp; ô chọn học sinh và họ tên để trống cho người tiếp theo
    nd.querySelector('#vLoai').value = loai; nd.querySelector('#vNd').value = nd_;
    nd.querySelector('#vHs').focus();
  }
  /** Ghi cả danh sách chờ vào hệ thống: mỗi học sinh trừ 30 điểm vào tổng học kỳ của lớp. */
  async function luuDs(btn) {
    if (!nhap.length) return;
    const n0 = nhap.length; let xong = 0; const loi = [];
    await lam(btn, async () => {
      for (const v of [...nhap]) {
        try { await post('/vi-pham-thi', { ky_thi: st.ky, lop_id: v.lop_id, hs_ma: v.hs_ma, ho_ten: v.ho_ten, loai: v.loai, noi_dung: v.noi_dung }); nhap.splice(nhap.indexOf(v), 1); xong++; }
        catch (e) { loi.push(`${v.ten}: ${e.message}`); }
      }
    }, null);
    if (xong) toast(`Đã lưu ${xong}/${n0} học sinh vào ${tenKy()}. Mỗi lớp bị trừ ${DIEM_TRU} điểm cho mỗi lượt vào tổng Học kỳ ${hkCua(st.ky)}`, 'ok');
    if (loi.length) toast(`Chưa lưu được: ${loi.slice(0, 3).join('; ')}`, 'bad');
    await tai();
  }

  function veChon() {
    const box = nd.querySelector('#vChon'); if (!box) return;
    box.innerHTML = chon.map((c, i) => `<div style="width:130px"><img src="${c.url}" data-xem="${c.url}" alt="Ảnh chọn ${i + 1}" title="Bấm để xem to" style="width:100%;border:1px solid #ccc;border-radius:6px;cursor:zoom-in"></div>`).join('');
    box.querySelectorAll('[data-xem]').forEach((im) => im.addEventListener('click', () => xemAnhTo(im.dataset.xem, 'Ảnh chọn')));
    const nut = nd.querySelector('#vLuuAnh'); nut.disabled = !chon.length; nut.textContent = chon.length ? `💾 Lưu ${chon.length} ảnh` : '💾 Lưu ảnh';
    nd.querySelector('#vGy').textContent = chon.length ? 'Bấm Lưu ảnh để ghi vào hồ sơ' : 'Chọn tệp ảnh trước, nút Lưu ảnh mới sáng lên';
  }
  async function luuAnh(btn) {
    let n = 0;
    await lam(btn, async () => { for (const c of chon) { const { b64 } = await thuNhoAnh(c.f); await post('/vi-pham-thi/anh', { ky_thi: st.ky, anh: b64 }); n++; } }, null);
    if (n) { toast(`Đã lưu ${n} ảnh`, 'ok'); chon.forEach((c) => URL.revokeObjectURL(c.url)); chon = []; }
    await tai();
  }

  veTabs(); await tai();
}
