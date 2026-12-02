// BIỂU MẪU IN: phiếu A4 có ô tròn để tô; sau khi tô, chụp ảnh và tải lên, máy đọc tự động (không cần AI, không cần Internet).
import { S } from '../app.js';
import { esc, toast } from '../ui.js';
import { luuChuoi } from '../api.js';
import { taoMau, veSvg, LOAI_PHIEU } from '../mau-phieu.js';

const MO_TA = {
  hoi_thi: { ten: 'Phiếu kết quả hội thi', dung: 'Ban giám khảo tô giải của từng lớp (nhất, nhì, ba, khuyến khích, trên TB khối, xung phong, không tham gia). Dùng ở trang Kết quả hội thi.', file: 'phieu-hoi-thi' },
  ve_sinh: { ten: 'Biên bản kiểm tra vệ sinh, bảo vệ CSVC', dung: 'Người kiểm tra tô các lỗi của từng lớp (không vệ sinh lớp, không đổ rác, vệ sinh bẩn, không tắt điện/khoá cửa, khác). Lớp không lỗi để trống. Dùng ở trang Lao động – vệ sinh.', file: 'phieu-ve-sinh' },
};

export function render(root) {
  const truong = S.cfg.truong ? S.cfg.truong.toUpperCase() : '';
  root.innerHTML = `<h1>Biểu mẫu in</h1>
    <div class="note small"><b>Cách dùng:</b> (1) bấm <b>In / Lưu PDF</b> → trong hộp thoại in chọn <i>Lưu thành PDF</i> hoặc máy in, <b>Lề = Không có</b>, <b>Tỉ lệ = 100%</b>, khổ A4; (2) tô <b>kín</b> ô tròn bằng bút mực đen hoặc xanh đậm (không tick, không gạch); (3) chụp ảnh phiếu thẳng góc, đủ sáng, thấy rõ cả <b>4 ô vuông đen</b> ở góc; (4) tải ảnh lên ở trang Kết quả hội thi hoặc Lao động – vệ sinh. Máy đọc xong sếp vẫn đối chiếu rồi mới bấm Lưu.</div>
    <div class="grid g2">${Object.keys(LOAI_PHIEU).map((loai) => `<div class="card"><h2>${esc(MO_TA[loai].ten)}</h2><p class="small muted">${esc(MO_TA[loai].dung)}</p>
      <div style="max-width:260px;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#fff;margin-bottom:12px" data-xem="${loai}"></div>
      <div class="row"><button class="btn" data-in="${loai}">🖨 In / Lưu PDF</button><button class="btn sec" data-svg="${loai}">Tải file SVG</button></div></div>`).join('')}</div>
    <p class="small muted">Các file PDF dựng sẵn cũng nằm trong thư mục <span class="code">bieu-mau</span> của chương trình (phieu-hoi-thi.pdf, phieu-ve-sinh.pdf) để in trực tiếp hoặc gửi cho các thầy cô. Phiếu ghi sẵn 33 lớp theo thứ tự 10A1 → 12A11. Tên hội thi, học kỳ, ngày điền tay cho người xem; hệ thống không đọc các dòng này (sếp nhập ở bước duyệt).</p>
    <div id="khuIn"></div>`;
  root.querySelectorAll('[data-xem]').forEach((el) => { el.innerHTML = veSvg(taoMau(el.dataset.xem), { truong }).replace(/width="210mm" height="297mm"/, 'width="100%"'); });
  root.querySelectorAll('[data-svg]').forEach((b) => b.addEventListener('click', () => luuChuoi(veSvg(taoMau(b.dataset.svg), { truong }), `${MO_TA[b.dataset.svg].file}.svg`, 'image/svg+xml')));
  root.querySelectorAll('[data-in]').forEach((b) => b.addEventListener('click', () => {
    root.querySelector('#khuIn').innerHTML = veSvg(taoMau(b.dataset.in), { truong });
    const st = document.createElement('style');
    st.textContent = '@page{size:A4;margin:0}@media print{body.in-phieu>header,body.in-phieu>footer,body.in-phieu #app>*:not(#khuIn){display:none!important}body.in-phieu #khuIn{display:block!important}body.in-phieu #khuIn svg{width:210mm;height:297mm;display:block}body.in-phieu main{padding:0;max-width:none}}';
    document.head.appendChild(st); document.body.classList.add('in-phieu');
    const xong = () => { document.body.classList.remove('in-phieu'); st.remove(); window.removeEventListener('afterprint', xong); };
    window.addEventListener('afterprint', xong);
    window.print();
    if (!('onafterprint' in window)) setTimeout(xong, 4000);
    toast('Chọn "Lưu thành PDF" hoặc máy in, lề Không có, tỉ lệ 100%', 'ok');
  }));
}
