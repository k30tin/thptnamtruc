// Dùng chung cho Hội thi và Lao động – vệ sinh: chọn ảnh, thu nhỏ, gửi đọc, xem ảnh, bật/tắt dịch vụ đọc ảnh.
import { get, post, put, del } from '../api.js';
import { S } from '../app.js';
import { esc, lam, toast, hopThoai, xacNhan, xemAnhTo } from '../ui.js';
import { taoMau } from '../mau-phieu.js';
import { docPhieu, rgbaSangXam } from '../omr.js';

/** Thu nhỏ ảnh (cạnh dài tối đa 1800px, JPEG) để tải nhanh mà chữ viết tay vẫn đọc được. */
export async function thuNhoAnh(file, canhMax = 1800) {
  const duoi = (file.name || '').toLowerCase().split('.').pop();
  if (file.type && !file.type.startsWith('image/')) throw new Error('Hãy chọn file ảnh (JPG, PNG)');
  if (!file.type && !['jpg', 'jpeg', 'png', 'webp', 'jfif', 'bmp', 'gif'].includes(duoi)) throw new Error('Hãy chọn file ảnh (JPG, PNG)');
  const docB64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
  let bmp = null;
  try { bmp = await createImageBitmap(file); } catch { /* thử đường khác bên dưới */ }
  if (!bmp) {
    try { // một số ảnh (EXIF lạ, tên/đuôi sai) mở được bằng thẻ <img> dù createImageBitmap từ chối
      const u = URL.createObjectURL(file);
      bmp = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('x')); im.src = u; });
      setTimeout(() => URL.revokeObjectURL(u), 60000);
    } catch { bmp = null; }
  }
  if (!bmp) {
    // Không giải mã được: nếu đã là JPG/PNG/WebP vừa cỡ thì vẫn gửi nguyên bản để web LƯU ẢNH, sếp nhập tay.
    if (file.size <= 7.5 * 1024 * 1024 && ['jpg', 'jpeg', 'png', 'webp', 'jfif'].includes(duoi)) return { b64: await docB64(file), kichThuoc: file.size, nguyenBan: true };
    throw new Error('Không mở được ảnh này. Nếu là ảnh HEIC của iPhone, hãy chụp lại ở chế độ "Tương thích nhất" hoặc gửi ảnh qua Zalo rồi tải về (Zalo tự đổi sang JPG).');
  }
  const w0 = bmp.width; const h0 = bmp.height;
  let canh = canhMax; let chat = 0.88; let blob = null;
  for (let lan = 0; lan < 4; lan++) { // ảnh quá nặng thì thu nhỏ dần cho lọt giới hạn 8 MB của máy chủ
    const k = Math.min(1, canh / Math.max(w0, h0));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', chat));
    if (blob && blob.size <= 6 * 1024 * 1024) break;
    canh = Math.round(canh * 0.7); chat = 0.8;
  }
  if (!blob) throw new Error('Không xử lý được ảnh này, hãy thử chụp lại.');
  return { b64: await docB64(blob), kichThuoc: blob.size };
}

export function xemAnh(id) {
  hopThoai(`<div style="overflow:auto;max-height:80vh"><img src="/api/anh/${id}" alt="Ảnh biên bản" style="max-width:none;width:1100px"></div><div class="row" style="justify-content:flex-end;margin-top:10px"><a class="btn sec sm" href="/api/anh/${id}" target="_blank" rel="noopener">Mở ảnh gốc ở tab mới</a><button class="btn ghost sm" data-dong="no">Đóng</button></div>`, { rong: true });
}

/** Khung "Đọc ảnh tự động": cho mọi người thấy đang bật hay chưa; quản trị viên bật/tắt được. */
export async function khungDocAnh(el) {
  const t = await get('/trich-xuat/trang-thai');
  const admin = S.user.vai_tro === 'admin';
  el.innerHTML = `<div class="note ok small"><b>Đọc phiếu in: luôn sẵn sàng</b> (miễn phí, không cần Internet). In phiếu ở <a href="#/bieu-mau">Biểu mẫu in</a>, tô ô tròn, chụp ảnh rồi tải lên.
    <br><span class="muted">Đọc ảnh biên bản <b>viết tay</b> bằng AI: ${t.bat ? `đang bật (${esc(t.mo_hinh)})` : 'chưa bật (không bắt buộc, cần mã khoá API có phí)'}.</span>
    ${admin ? '<button class="btn sm sec" id="cauHinhAnh" style="margin-left:8px">Cài đặt AI</button>' : ''}</div>`;
  el.querySelector('#cauHinhAnh')?.addEventListener('click', () => {
    hopThoai(`<h3 style="margin-top:0">Đọc ảnh tự động</h3>
      <p class="small">Hệ thống gửi ảnh biên bản tới dịch vụ đọc ảnh của Claude (Anthropic) qua Internet, cần mã khoá API do nhà trường đăng ký và <b>có tính phí theo số ảnh</b>. Mã khoá lưu ở máy chủ (<span class="code">du-lieu\\bi-mat.json</span>), không nằm trong CSDL và không vào bản sao lưu.</p>
      <div class="note warn small">Ảnh biên bản, bảng kết quả theo lớp, kế hoạch lao động: chỉ tải ảnh <b>không có tên học sinh</b>. <b>Riêng ảnh sổ đầu bài</b> (nút <i>Đọc ảnh sổ đầu bài → tự tích theo ngày</i>, từ bản 1.26.0) có <b>tên gọi học sinh và điểm kiểm tra</b>: ảnh chỉ được gửi đi khi cán sự / BCH bấm đọc, máy chủ không lưu tên vào nhật ký. Tick đồng ý dưới đây nghĩa là nhà trường chấp nhận việc gửi này. Tên giáo viên ghi trên giấy cũng sẽ được gửi đi nếu có trong ảnh.</div>
      <div class="fgrid"><div class="full"><label for="ak">Mã khoá API ${t.bat ? '(để trống nếu giữ nguyên)' : ''}</label><input id="ak" type="password" autocomplete="off" placeholder="sk-ant-…"></div>
        <div class="full"><label for="mh">Mô hình</label><select id="mh">${t.mo_hinh_hop_le.map((m) => `<option ${m === t.mo_hinh ? 'selected' : ''}>${m}</option>`).join('')}</select><div class="hint">Mô hình lớn đọc chữ viết tay tốt hơn nhưng tốn phí hơn.</div></div>
        <div class="full"><label class="chk"><input type="checkbox" id="dy"> Nhà trường đồng ý gửi ảnh tới dịch vụ đọc ảnh</label></div></div>
      <div class="row" style="justify-content:space-between;margin-top:12px"><div>${t.bat && t.nguon === 'tep' ? '<button class="btn bad sm" id="tat">Tắt và xoá khoá</button>' : ''}</div><div class="row"><button class="btn ghost" data-dong="no">Đóng</button><button class="btn" id="luu">Lưu</button></div></div>`, {
      onMo: (m, dong) => {
        m.querySelector('#luu').addEventListener('click', async (e) => {
          const k = m.querySelector('#ak').value.trim();
          const r = await lam(e.target, () => put('/trich-xuat/cau-hinh', { api_key: k || undefined, mo_hinh: m.querySelector('#mh').value, dong_y: m.querySelector('#dy').checked }), 'Đã lưu cài đặt');
          if (r) { dong(null); khungDocAnh(el); }
        });
        m.querySelector('#tat')?.addEventListener('click', async (e) => {
          if (!(await xacNhan('Tắt đọc ảnh tự động và xoá mã khoá?', 'Tắt'))) return;
          await lam(e.target, () => del('/trich-xuat/cau-hinh'), 'Đã tắt'); dong(null); khungDocAnh(el);
        });
      },
    });
  });
  return t;
}

/** Đọc ô đã tô trên ảnh chụp PHIẾU IN của hệ thống (chạy ngay trong trình duyệt, không cần Internet hay AI). */
async function docPhieuTuFile(file, loai) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('Không mở được ảnh này. Hãy chụp lại, lưu dạng JPG.'); }
  const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0, c.width, c.height);
  const mau = taoMau(loai);
  const kq = docPhieu(rgbaSangXam(cx.getImageData(0, 0, c.width, c.height).data, c.width, c.height), c.width, c.height, mau);
  return { kq, mau };
}

/** Chuyển kết quả đọc ô thành bản nháp đúng khuôn mà máy chủ kiểm tra. */
function banNhapTuPhieu(loai, kq, mau) {
  const co = kq.hang.filter((r) => r.chon.length);
  if (loai === 'hoi_thi') return { ds: co.map((r) => ({ lop: r.id, giai: r.chon[0], chac_chan: !r.khongChac })) };
  const noiDung = Object.fromEntries(mau.cot.map((c) => [c.id, c.noi_dung]));
  return { ds: co.map((r) => ({ lop: r.id, noi_dung: r.chon.map((id) => noiDung[id]).join(' + '), chac_chan: !r.khongChac })) };
}

/**
 * Ô chọn ảnh. Chế độ mặc định: PHIẾU IN từ hệ thống (hội thi, vệ sinh) → máy đọc ô đã tô.
 * Nếu quản trị viên đã bật AI thì có thêm lựa chọn "ảnh biên bản viết tay".
 */
export async function khungChonAnh(el, { tieuDe, goiY, loai, truocKhiGui, onXong, onNhapTay, coPhieu = true, coBang = false }) {
  const t = await get('/trich-xuat/trang-thai');
  const cheDo = coBang ? 'bang' : coPhieu ? 'phieu' : 'ai';
  const soCheDo = (coBang ? 1 : 0) + (coPhieu ? 1 : 0) + (t.bat ? 1 : 0);
  el.innerHTML = `<h2>${tieuDe}</h2><p class="small muted">${goiY}</p>
    ${soCheDo > 1 ? `<div class="row" style="margin-bottom:8px">${coBang ? `<label class="chk"><input type="radio" name="cd" value="bang" ${cheDo === 'bang' ? 'checked' : ''}> ${loai === 've_sinh' ? 'Ảnh chụp biên bản mẫu của trường' : 'Ảnh chụp bảng kết quả (Lớp – Xếp thứ)'}</label>` : ''}${coPhieu ? `<label class="chk"><input type="radio" name="cd" value="phieu" ${cheDo === 'phieu' ? 'checked' : ''}> Phiếu in từ hệ thống (tô ô tròn)</label>` : ''}${t.bat ? '<label class="chk"><input type="radio" name="cd" value="ai"> Ảnh viết tay (đọc bằng AI)</label>' : ''}</div>` : ''}
    ${coBang ? `<div class="note small" id="ghiChuBang">${loai === 've_sinh' ? 'Chụp cả trang biên bản (thấy đủ khung bảng 33 lớp và cột Lớp), thẳng, đủ sáng. Máy tự tìm dòng có ghi tay, khoảng 20–60 giây, không cần Internet.' : 'Chụp hoặc chụp màn hình bảng thông báo kết quả có cột <b>Lớp</b> và <b>Xếp thứ</b> (bảng có kẻ ô). Máy đọc chữ ngay trên trình duyệt, không cần Internet, khoảng 10–20 giây. Chụp thẳng, rõ nét, thấy đủ bảng.'}</div>` : ''}
    ${coPhieu ? `<div class="note small" id="ghiChuPhieu" style="${cheDo === 'phieu' ? '' : 'display:none'}">Dùng phiếu in sẵn ở mục <a href="#/bieu-mau">Biểu mẫu in</a>: tô kín ô tròn bằng bút đậm, chụp thẳng góc thấy đủ 4 ô vuông đen ở góc. Máy đọc ngay trên trình duyệt, không cần Internet, không tốn phí.</div>` : ''}
    <div class="fgrid"><div class="full"><label for="fa">Chọn ảnh (chọn được nhiều ảnh; chụp bằng điện thoại cũng được)</label><input id="fa" type="file" accept="image/*" multiple><div class="hint">Nhiều tờ / nhiều đợt thì giữ Ctrl để chọn cùng lúc. Máy đọc lần lượt rồi cho sếp duyệt từng ảnh. Tải lên xong thì <b>có thể xoá ảnh gốc trên điện thoại / máy tính</b>: web đã lưu bản ảnh để chấm, không cần giữ lại nguồn.</div></div>
    <div id="xemTruoc" class="row" style="gap:8px;flex-wrap:wrap"></div><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" id="doc" type="button" disabled>Tải ảnh lên & đọc</button>${onNhapTay ? '<button class="btn sec" id="nhapTay" type="button">✏️ Nhập tay (không cần ảnh)</button>' : ''}</div></div><div class="note small tt-doc" id="ttA" role="status" aria-live="polite"></div><div id="hangCho"></div>`;
  const f = el.querySelector('#fa'); const b = el.querySelector('#doc');
  const cd = () => (el.querySelector('input[name=cd]:checked')?.value || cheDo);
  const capNhatGhiChu = () => { const a = el.querySelector('#ghiChuPhieu'); if (a) a.style.display = cd() === 'phieu' ? '' : 'none'; const b_ = el.querySelector('#ghiChuBang'); if (b_) b_.style.display = cd() === 'bang' ? '' : 'none'; };
  el.querySelectorAll('input[name=cd]').forEach((r) => r.addEventListener('change', capNhatGhiChu));
  const veTruoc = () => {
    const xt = el.querySelector('#xemTruoc'); xt.querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src));
    xt.innerHTML = [...f.files].map((x, i) => `<img data-i="${i}" src="${URL.createObjectURL(x)}" title="Bấm để xem to: ${esc(x.name)}" alt="Ảnh chọn ${i + 1}" style="width:96px;height:96px;object-fit:cover;border:1px solid #ccc;border-radius:6px;cursor:zoom-in">`).join('');
    xt.querySelectorAll('img').forEach((im) => im.addEventListener('click', () => xemAnhTo(im.src, `Ảnh chọn ${Number(im.dataset.i) + 1}: ${f.files[Number(im.dataset.i)]?.name || ''}`)));
  };
  f.addEventListener('change', () => {
    b.disabled = !f.files.length; b.textContent = f.files.length > 1 ? `Tải ${f.files.length} ảnh lên & đọc` : 'Tải ảnh lên & đọc'; veTruoc();
    el.querySelector('#ttA').textContent = f.files.length ? `Đã chọn ${f.files.length} ảnh. Bấm vào ảnh nhỏ để xem to, rồi bấm "Tải ảnh lên & đọc".` : '';
  });
  el.querySelector('#nhapTay')?.addEventListener('click', () => onNhapTay());
  const hang = el.querySelector('#hangCho');
  // Nhiều ảnh: đọc hết, rồi đưa ra duyệt LẦN LƯỢT (mỗi ảnh một bản nháp gắn với ảnh của nó)
  const veHangCho = (kq, i, loi) => {
    const con = kq.length - i - 1;
    hang.innerHTML = kq.length > 1 || loi.length ? `<div class="note ${loi.length ? 'warn' : 'ok'} small" style="margin-top:8px">Đã đọc ${kq.length} ảnh${loi.length ? `, lỗi ${loi.length} ảnh (${loi.map(esc).join('; ')})` : ''}. ${kq.length ? `Đang duyệt <b>ảnh ${i + 1}/${kq.length}</b> (${esc(kq[i].ten)}).` : ''}
      ${con > 0 ? `<button class="btn sm" id="tiepAnh" style="margin-left:8px">Duyệt ảnh tiếp theo (còn ${con})</button><div class="hint">Lưu hoặc bỏ bản đang duyệt bên dưới trước, rồi bấm nút này.</div>` : ''}</div>` : '';
    hang.querySelector('#tiepAnh')?.addEventListener('click', () => { veHangCho(kq, i + 1, loi); onXong(kq[i + 1].dl, kq[i + 1].phu); });
  };
  b.addEventListener('click', async () => {
    const tep = [...f.files]; if (!tep.length) { toast('Hãy bấm "Chọn tệp" để chọn ảnh trước', 'warn'); return; }
    if (truocKhiGui && !truocKhiGui()) return;
    const tt = el.querySelector('#ttA'); hang.innerHTML = ''; tt.className = 'note small tt-doc'; tt.textContent = 'Đang bắt đầu…';
    b.disabled = true; const nhan = b.textContent; b.textContent = 'Đang đọc, xin đợi…';
    const kq = []; const loi = [];
    try {
      for (const [i, file] of tep.entries()) {
        const dau = tep.length > 1 ? `Ảnh ${i + 1}/${tep.length}: ` : '';
        const ttGoc = tt; const tt_ = { set textContent(v) { ttGoc.textContent = v ? dau + v : ''; } };
        try { const r = await docMotAnh(file, tt_); kq.push({ ...r, ten: file.name }); } catch (e) { loi.push(`${file.name}: ${e.message}`); }
      }
    } catch (e) { loi.push(e.message || 'lỗi không rõ'); }
    if (!kq.length) { // không tải được ảnh nào: giữ nguyên tệp đã chọn để sếp bấm thử lại, báo lỗi ngay tại chỗ
      tt.className = 'note bad small tt-doc'; tt.textContent = `Chưa tải được ảnh: ${loi[0] || 'lỗi không rõ'}. Sếp bấm lại "Tải ảnh lên & đọc" để thử lại hoặc chọn ảnh khác.`;
      toast(loi[0] || 'Không tải được ảnh nào', 'bad'); b.disabled = false; b.textContent = nhan; veHangCho(kq, 0, loi); return;
    }
    f.value = ''; veTruoc(); b.textContent = 'Tải ảnh lên & đọc'; b.disabled = true;
    tt.className = 'note ok small tt-doc'; tt.textContent = `✓ Đã tải lên ${kq.length} ảnh${loi.length ? `, lỗi ${loi.length} ảnh` : ''}. Kéo xuống phần duyệt bên dưới để xem và sửa.`;
    veHangCho(kq, 0, loi); onXong(kq[0].dl, kq[0].phu);
    setTimeout(() => (document.getElementById('duyet') || tt).scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
  });
  const LOI_NHAP_TAY = 'Ảnh mờ hoặc nghiêng quá nên máy không đọc được. Ảnh đã được lưu, sếp xem ảnh rồi nhập tay vào bảng bên dưới.';
  const gioiHan = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('quá thời gian đọc')), ms))]);
  async function docMotAnh(file, tt) {
    {
      let thamSo = { loai };
      let phu = null; // phần chỉ dùng ở trình duyệt (hình cắt từng ô, dòng nghi ngờ), không gửi lên máy chủ
      try {
      if (cd() === 'bang' && loai === 've_sinh') {
        tt.textContent = 'Đang chuẩn bị bộ đọc… (lần đầu mất vài giây)';
        const { docBienBanVeSinh } = await import('../doc-bien-ban.js');
        const kq = await gioiHan(docBienBanVeSinh(file, (p) => { tt.textContent = `Đang tìm các dòng có ghi vi phạm… ${p}%`; }), 120000);
        if (kq.ok) {
          const co = kq.dong.filter((x) => x.coGhi);
          thamSo = { loai, ban_nhap: { ds: co.map((x) => ({ lop: x.lop, noi_dung: 'Vi phạm vệ sinh, bảo vệ CSVC (ghi tay trong biên bản)', chac_chan: !x.nghiNgo })) }, canh_bao: kq.canhBao.join(' · ') };
          phu = { anhO: Object.fromEntries(kq.dong.filter((x) => x.anhO).map((x) => [x.lop, x.anhO])), nghi: kq.dong.filter((x) => x.nghiNgo && !x.coGhi).map((x) => x.lop) };
        } else thamSo = { loai, loi_doc: kq.loi };
      } else if (cd() === 'bang') {
        tt.textContent = 'Đang chuẩn bị bộ đọc chữ… (lần đầu mất vài giây)';
        const { docBangLopXepThu } = await import('../ocr-bang.js');
        const kq = await gioiHan(docBangLopXepThu(file, (p) => { tt.textContent = `Đang đọc từng ô của bảng… ${p}%`; }), 120000);
        thamSo = { loai, bang_chu: kq.text, canh_bao: kq.canhBao.join(' · ') };
      } else if (cd() === 'phieu') {
        tt.textContent = 'Đang đọc các ô đã tô…';
        const { kq, mau } = await docPhieuTuFile(file, loai);
        if (kq.ok) thamSo = { loai, ban_nhap: banNhapTuPhieu(loai, kq, mau), canh_bao: kq.canh_bao.join('; ') };
        else thamSo = { loai, loi_doc: kq.loi };
      } else thamSo = { loai, dung_ai: true };
      } catch (e) { // máy đọc hỏng giữa chừng (ảnh mờ, thiếu bộ đọc, quá lâu…) → KHÔNG bỏ ảnh, chuyển sang nhập tay
        console.warn('Đọc ảnh lỗi:', e); thamSo = { loai, loi_doc: LOI_NHAP_TAY }; phu = null;
      }
      if (thamSo.loi_doc && !/nhập tay/.test(thamSo.loi_doc)) thamSo.loi_doc += ' Ảnh đã được lưu, sếp xem ảnh và nhập tay vào bảng bên dưới.';
      tt.textContent = 'Đang tải ảnh lên…' + (thamSo.dung_ai ? ' đọc bằng AI có thể mất 10–40 giây.' : '');
      const a = await thuNhoAnh(file);
      let dl; // mạng chập chờn thì thử lại tối đa 3 lần, không bỏ ảnh
      for (let lan = 1; ; lan++) { try { dl = await post('/anh/trich-xuat', { ...thamSo, anh: a.b64 }); break; } catch (e) { if (lan >= 3 || /\d{3}|Ảnh|ảnh|không hợp lệ/.test(e.message || '')) throw e; tt.textContent = `Mạng chập chờn, đang thử gửi lại ảnh (${lan}/3)…`; await new Promise((ok) => setTimeout(ok, 1500 * lan)); } }
      return { dl, phu };
    }
  }
}
