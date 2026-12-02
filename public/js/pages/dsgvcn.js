// GIÁO VIÊN CHỦ NHIỆM: danh sách GVCN từng lớp; sửa tên, xoá tên; nhập hàng loạt từ file Excel (.xlsx/.csv), ô dán từ Excel hoặc ảnh chụp danh sách.
import { post } from '../api.js';
import { S, napNoiBo } from '../app.js';
import { esc, lam, toast, xacNhan, hopThoai, optionsLop } from '../ui.js';
import { docXlsx, docTepChu, tachDong, phanTichDsGvcn, phanTichDsGvcnAnh, MON, timMon, suaTenOcr } from '../doc-ds-gvcn.js';


export async function render(root) {
  await napNoiBo().catch(() => {}); // luôn lấy danh sách mới nhất từ máy chủ (không dùng bản đã nạp lúc đăng nhập)
  const sua = ['admin', 'bch'].includes(S.user.vai_tro);
  const st = { khoi: 0 };
  root.innerHTML = `<h1>Giáo viên chủ nhiệm</h1>
    <div class="card"><div class="row between"><h2 style="margin:0">Danh sách GVCN các lớp</h2><div class="seg" id="loc"></div></div><div id="ds" style="margin-top:10px"></div></div>
    ${sua ? `<div class="card"><h2>Nhập danh sách GVCN</h2>
      <p class="small muted">Chọn một trong ba cách. Máy đọc ra bảng xem trước để sếp kiểm tra, sửa rồi mới lưu. Mỗi dòng cần có <b>mã lớp</b> (VD 10A1), <b>họ tên GVCN</b> và nên có thêm <b>môn dạy</b> (cột Môn).</p>
      <div class="fgrid">
        <div><label for="fx">1. File Excel (.xlsx) hoặc .csv</label><input id="fx" type="file" accept=".xlsx,.csv,.txt,.tsv"></div>
        <div><label for="fa">2. Ảnh chụp danh sách GVCN (chọn được nhiều ảnh)</label><input id="fa" type="file" accept="image/*" multiple><div class="hint">Danh sách dài chụp nhiều ảnh: giữ Ctrl để chọn cùng lúc.</div></div>
        <div class="full" style="grid-column:span 2"><label for="dan">3. Hoặc dán chữ từ Excel / Word (mỗi dòng một lớp, cột Lớp và cột Họ tên)</label>
          <p class="small muted" style="margin:0 0 4px">Mở file Excel/Word, <b>bôi đen</b> các ô Lớp – Họ tên – Môn, bấm <b>Ctrl+C</b>, bấm vào ô dưới, bấm <b>Ctrl+V</b>, rồi bấm “Đọc phần đã dán”. Kéo thả cả tệp vào ô này cũng được.</p>
          <textarea id="dan" style="min-height:90px" placeholder="10A1&#9;Nguyễn Thị Hoa&#10;10A2&#9;Trần Văn Bình"></textarea>
          <div class="row" style="margin-top:6px"><button class="btn sec sm" id="docDan" type="button">Đọc phần đã dán</button></div></div></div>
      <datalist id="dlMon">${MON.map((m) => `<option value="${m}"></option>`).join('')}</datalist><div id="tienDo" class="small muted" style="margin-top:8px"></div><div id="xem"></div></div>` : ''}`;
  const dsEl = root.querySelector('#ds');

  function veDs() {
    root.querySelector('#loc').innerHTML = [[0, 'Cả trường'], [10, 'Khối 10'], [11, 'Khối 11'], [12, 'Khối 12']].map(([k, t]) => `<button data-k="${k}" class="${k === st.khoi ? 'on' : ''}">${t}</button>`).join('');
    root.querySelectorAll('#loc [data-k]').forEach((b) => b.addEventListener('click', () => { st.khoi = Number(b.dataset.k); veDs(); }));
    const lops = S.lops.filter((l) => !st.khoi || l.khoi === st.khoi);
    const co = lops.filter((l) => l.gvcn).length;
    dsEl.innerHTML = `<div class="small muted" style="margin-bottom:6px">Đã có tên GVCN: <b>${co}</b>/${lops.length} lớp</div><div class="tw"><table class="table-in"><thead><tr><th>Lớp</th><th>Họ tên GVCN</th><th>Môn dạy</th>${sua ? '<th></th>' : ''}</tr></thead><tbody>
      ${lops.map((l) => `<tr><td><b>${esc(l.ten)}</b></td><td>${l.gvcn ? esc(l.gvcn) : '<span class="muted">chưa có</span>'}</td><td>${l.mon ? esc(l.mon) : '<span class="muted">—</span>'}</td>${sua ? `<td style="white-space:nowrap"><button class="btn sm ghost" data-sua="${esc(l.id)}">${l.gvcn ? 'Sửa tên' : 'Thêm tên'}</button>${l.gvcn ? ` <button class="btn sm ghost" data-xoa="${esc(l.id)}">Xoá tên</button>` : ''}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
    dsEl.querySelectorAll('[data-sua]').forEach((b) => b.addEventListener('click', () => suaTen(b.dataset.sua)));
    dsEl.querySelectorAll('[data-xoa]').forEach((b) => b.addEventListener('click', () => xoaTen(b.dataset.xoa, b)));
  }

  async function luu(ds, btn, thongBao) {
    const r = await lam(btn, () => post('/gvcn-ds/luu', { ds }), thongBao);
    if (r === undefined) return false;
    await napNoiBo(); veDs(); return r;
  }
  async function suaTen(id) {
    const l = S.lops.find((x) => x.id === id); let lay = null;
    const ok = await hopThoai(`<h3 style="margin-top:0">Giáo viên chủ nhiệm lớp ${esc(l.ten)}</h3><label for="gT">Họ tên GVCN</label><input id="gT" maxlength="80" value="${esc(l.gvcn || '')}" style="width:100%"><label for="gM" style="margin-top:10px">Môn dạy</label><input id="gM" list="dlMon" maxlength="40" value="${esc(l.mon || '')}" style="width:100%" placeholder="VD: Toán"><datalist id="dlMon">${MON.map((m) => `<option value="${m}"></option>`).join('')}</datalist>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-dong="no">Thôi</button><button class="btn" data-dong="ok">Lưu</button></div>`, { onMo: (m) => { const i = m.querySelector('#gT'); lay = () => ({ ten: i.value, mon: m.querySelector('#gM').value }); setTimeout(() => i.focus(), 0); } });
    if (!ok) return;
    const { ten: t0, mon } = lay(); const ten = t0.trim(); if (!ten) return toast('Chưa nhập họ tên (muốn bỏ tên thì bấm "Xoá tên")', 'bad');
    await luu([{ lop_id: id, ten, mon: mon.trim() }], null, 'Đã lưu thông tin GVCN');
  }
  async function xoaTen(id, btn) {
    const l = S.lops.find((x) => x.id === id);
    if (!(await xacNhan(`Gỡ tên GVCN "${l.gvcn}" khỏi lớp ${l.ten}? (không xoá lớp, không xoá tài khoản)`, 'Xoá tên'))) return;
    await luu([{ lop_id: id, ten: '' }], btn, 'Đã xoá tên GVCN');
  }

  // ----- Nhập hàng loạt: đọc → bảng xem trước → lưu
  function xemTruoc(ds, nguon) {
    const kv = root.querySelector('#xem');
    if (!ds.length) { kv.innerHTML = '<div class="note warn small" style="margin-top:10px">Không tìm thấy dòng nào có mã lớp (VD 10A1) kèm họ tên. Sếp kiểm tra file hoặc đoạn đã dán rồi thử lại.</div>'; return; }
    const hang = (x) => {
      const l = S.lops.find((y) => y.id === x.lop_id); const doi = l && l.gvcn && l.gvcn !== x.ten;
      return `<tr><td><input type="checkbox" class="giu" ${l && x.ten ? 'checked' : ''}></td><td><select class="lop">${optionsLop(S.lops, x.lop_id)}</select>${l ? '' : ' <span class="pill warn">⚠ không có lớp này</span>'}</td>
        <td><input class="ten" maxlength="80" value="${esc(x.ten)}" style="min-width:220px"></td><td><input class="mon" list="dlMon" maxlength="40" value="${esc(x.mon || '')}" style="min-width:130px"></td><td class="small muted">${l?.gvcn ? (doi ? `đang là: ${esc(l.gvcn)} → sẽ đổi` : 'giống tên hiện tại') : 'lớp chưa có tên'}</td></tr>`;
    };
    kv.innerHTML = `<div style="margin-top:12px"><div class="note ok small">Máy đọc được <b>${ds.length}</b> lớp từ ${esc(nguon)}. Sếp sửa lại nếu sai rồi bấm Lưu. Bỏ tick dòng nào thì dòng đó không đổi.</div>
      <div class="tw" style="margin-top:8px"><table class="table-in"><thead><tr><th>Lưu</th><th>Lớp</th><th>Họ tên GVCN</th><th>Môn dạy</th><th>Hiện tại</th></tr></thead><tbody>${ds.map(hang).join('')}</tbody></table></div>
      <div class="row" style="margin-top:10px"><button class="btn" id="luuNhap">Lưu danh sách</button><button class="btn ghost" id="boNhap" type="button">Bỏ</button></div></div>`;
    kv.querySelector('#boNhap').addEventListener('click', () => { kv.innerHTML = ''; });
    kv.querySelector('#luuNhap').addEventListener('click', async (e) => {
      const ds2 = [...kv.querySelectorAll('tbody tr')].filter((tr) => tr.querySelector('.giu').checked).map((tr) => ({ lop_id: tr.querySelector('.lop').value, ten: tr.querySelector('.ten').value.trim(), mon: tr.querySelector('.mon').value.trim() }));
      if (!ds2.length) return toast('Chưa tick dòng nào', 'bad');
      if (ds2.some((x) => !x.ten)) return toast('Có dòng chưa có họ tên (bỏ tick nếu không muốn lưu dòng đó)', 'bad');
      if (new Set(ds2.map((x) => x.lop_id)).size !== ds2.length) return toast('Có lớp xuất hiện hai lần', 'bad');
      const r = await luu(ds2, e.target, null);
      if (r) { toast(`Đã lưu: ${r.sua} lớp đổi/thêm tên, ${r.giu} lớp giữ nguyên`, 'ok'); kv.innerHTML = ''; }
    });
  }
  const bao = (t) => { const e = root.querySelector('#tienDo'); if (e) e.textContent = t || ''; };
  if (sua) {
    const docTep = async (f) => {
      bao('Đang đọc file…');
      try {
        const buf = await f.arrayBuffer();
        const dong = /\.xlsx$/i.test(f.name) ? await docXlsx(buf) : tachDong(docTepChu(buf));
        xemTruoc(phanTichDsGvcn(dong), `file ${f.name}`); bao('');
      } catch (err) { bao(''); toast(err.message || 'Không đọc được file', 'bad'); }
    };
    root.querySelector('#fx').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) await docTep(f); e.target.value = ''; });
    root.querySelector('#docDan').addEventListener('click', () => {
      const chu = root.querySelector('#dan').value;
      if (!chu.trim()) { root.querySelector('#xem').innerHTML = '<div class="note warn small" style="margin-top:10px">Ô dán đang <b>trống</b> (chữ mờ trong ô chỉ là ví dụ). Sếp bôi đen các ô Lớp – Họ tên trong Excel/Word, Ctrl+C, bấm vào ô rồi Ctrl+V. Có sẵn tệp thì dùng cách 1 (Excel) hoặc cách 2 (ảnh).</div>'; return; }
      xemTruoc(phanTichDsGvcn(tachDong(chu)), 'phần đã dán');
    });
    // Kéo thả tệp vào ô dán: Excel/CSV đọc như cách 1, ảnh đọc như cách 2
    const oDan = root.querySelector('#dan');
    oDan.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
    oDan.addEventListener('drop', async (e) => {
      const f = e.dataTransfer?.files?.[0]; if (!f) return;
      e.preventDefault();
      const anh = [...e.dataTransfer.files].filter((x) => /^image\//.test(x.type));
      if (anh.length) await docAnh(anh);
      else if (/\.(xlsx|csv|txt|tsv)$/i.test(f.name)) await docTep(f);
      else toast('Ô này chỉ nhận tệp Excel (.xlsx, .csv) hoặc ảnh. Tệp Word (.docx): mở ra, bôi đen bảng, Ctrl+C rồi dán vào.', 'bad');
    });
    const docAnh = async (dsTep) => {
      const tep = Array.isArray(dsTep) ? dsTep : [dsTep];
      bao('Đang đọc chữ trên ảnh… (lần đầu có thể mất vài chục giây)');
      try {
        const { docDongTuAnh, docBangGvcn } = await import('../ocr-bang.js');
        const kq = []; const thay = new Set(); const loi = [];
        for (const [i, f] of tep.entries()) {
          const dau = tep.length > 1 ? `Ảnh ${i + 1}/${tep.length}: ` : '';
          try {
            const luoi = await docBangGvcn(f, (p) => bao(`${dau}đang đọc từng ô của bảng… ${Math.round(p)}%`), (v) => !!timMon(v));
            let mot = luoi ? luoi.dong.map((x) => ({ lop_id: x.lop, ten: suaTenOcr(x.ten), mon: timMon(x.mon) || '' })) : [];
            if (!mot.filter((x) => x.lop_id).length) { // không thấy khung bảng hoặc không đọc được mã lớp: đọc theo dòng chữ (đã xoá đường kẻ)
              const mot2 = phanTichDsGvcnAnh(await docDongTuAnh(f, (p) => bao(`${dau}đang đọc chữ trên ảnh… ${Math.round(p)}%`), 'vie', { xoaKe: true }));
              if (mot2.length > mot.filter((x) => x.lop_id).length) mot = mot2;
            }
            if (!mot.length) loi.push(f.name);
            for (const x of mot) { const k = x.lop_id || `?${x.ten}`; if (!thay.has(k)) { thay.add(k); kq.push(x); } } // ảnh chụp gối đầu: mỗi lớp lấy một dòng
          } catch { loi.push(f.name); }
        }
        xemTruoc(kq, tep.length > 1 ? `${tep.length} ảnh` : 'ảnh');
        if (loi.length) root.querySelector('#xem').insertAdjacentHTML('afterbegin', `<div class="note bad small" style="margin-top:10px">Không đọc được dòng nào từ: ${loi.map((n) => esc(n)).join(', ')}. Sếp chụp lại rõ hơn hoặc gõ tay.</div>`);
        if (kq.length) root.querySelector('#xem').insertAdjacentHTML('afterbegin', '<div class="note warn small" style="margin-top:10px">Máy đọc ảnh bằng bộ tiếng Việt nhưng <b>chữ viết tay hoặc ảnh mờ vẫn có thể sai dấu, sai chữ</b>. Sếp đối chiếu từng dòng với ảnh và sửa trước khi lưu.</div>');
        bao('');
      } catch (err) { bao(''); toast(err.message || 'Không đọc được ảnh', 'bad'); }
    };
    root.querySelector('#fa').addEventListener('change', async (e) => { const tep = [...e.target.files]; if (tep.length) await docAnh(tep); e.target.value = ''; });
  }
  veDs();
}
