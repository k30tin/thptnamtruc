// PHIẾU IN CHO MÁY ĐỌC: mô tả vị trí từng ô tròn (đơn vị mm trên khổ A4) và vẽ phiếu bằng SVG.
// Cùng một bản mô tả được dùng để IN phiếu và để ĐỌC ảnh chụp phiếu, nên hai bên luôn khớp nhau.
// Dùng được cả ở trình duyệt lẫn Node (kiểm thử).

export const A4 = { w: 210, h: 297 };
const FID = 9; // cạnh ô vuông đen định vị ở 4 góc (mm)
const FID_TAM = [{ x: 15, y: 15 }, { x: 195, y: 15 }, { x: 195, y: 282 }, { x: 15, y: 282 }]; // TL, TR, BR, BL
export const BAN_KINH_O = 1.9; // bán kính ô tròn (mm)
export const BAN_KINH_TRONG = 1.2; // vùng bên trong ô dùng để đo mức tô (mm)
const Y0 = 68; const BUOC = 6.0; // hàng đầu tiên và khoảng cách hàng

const DS_LOP = [];
for (const k of [10, 11, 12]) for (let i = 1; i <= 11; i++) DS_LOP.push(`${k}A${i}`);

export const LOAI_PHIEU = {
  hoi_thi: {
    ma: 'HT-01', tieuDe: 'PHIẾU KẾT QUẢ HỘI THI', phu: 'Mỗi lớp tô MỘT ô. Lớp không có kết quả thì để trống.',
    nhieuLuaChon: false, x0: 76, buoc: 18,
    cot: [{ id: 'nhat', nhan: ['Giải', 'nhất'] }, { id: 'nhi', nhan: ['Giải', 'nhì'] }, { id: 'ba', nhan: ['Giải', 'ba'] }, { id: 'kk', nhan: ['Khuyến', 'khích'] },
      { id: 'tren_tb', nhan: ['Trên', 'TB khối'] }, { id: 'xung_phong', nhan: ['Xung', 'phong'] }, { id: 'khong_tham_gia', nhan: ['Không', 'tham gia'] }],
    truong: ['Tên hội thi / hoạt động', 'Học kỳ', 'Ngày'],
  },
  ve_sinh: {
    ma: 'VS-01', tieuDe: 'BIÊN BẢN KIỂM TRA VỆ SINH, BẢO VỆ CSVC', phu: 'Lớp có vi phạm thì tô ô tương ứng (được tô nhiều ô). Lớp không vi phạm để trống.',
    nhieuLuaChon: true, x0: 92, buoc: 21,
    cot: [{ id: 'khong_ve_sinh', nhan: ['Không vệ', 'sinh lớp'], noi_dung: 'Không vệ sinh lớp', tru_nenep: true },
      { id: 'khong_do_rac', nhan: ['Không đổ', 'rác'], noi_dung: 'Không đổ rác', tru_nenep: true },
      { id: 've_sinh_ban', nhan: ['Vệ sinh', 'bẩn'], noi_dung: 'Vệ sinh bẩn', tru_nenep: true },
      { id: 'khong_tat_dien', nhan: ['Không tắt', 'điện, khoá'], noi_dung: 'Không tắt điện, đóng khoá cửa', tru_nenep: false },
      { id: 'khac', nhan: ['Vi phạm', 'khác'], noi_dung: 'Vi phạm khác (xem biên bản giấy)', tru_nenep: false }],
    truong: ['Ngày kiểm tra', 'Thời gian', 'Người kiểm tra'],
  },
};

/** Bản mô tả đầy đủ vị trí các ô của một loại phiếu. */
export function taoMau(loai, dsLop = DS_LOP) {
  const lp = LOAI_PHIEU[loai];
  if (!lp) throw new Error('Loại phiếu không có: ' + loai);
  const hang = dsLop.map((id, i) => ({ id, y: Y0 + i * BUOC + BUOC / 2 }));
  const cot = lp.cot.map((c, j) => ({ ...c, x: lp.x0 + j * lp.buoc }));
  const o = [];
  hang.forEach((h, i) => cot.forEach((c, j) => o.push({ hang: i, cot: j, hangId: h.id, cotId: c.id, x: c.x, y: h.y })));
  return { loai, ma: lp.ma, w: A4.w, h: A4.h, fid: FID_TAM.map((p) => ({ ...p, canh: FID })), r: BAN_KINH_O, rTrong: BAN_KINH_TRONG, hang, cot, o, nhieuLuaChon: lp.nhieuLuaChon, lp };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Vẽ phiếu thành SVG đúng khổ A4 (in ra giấy hoặc lưu PDF). */
export function veSvg(mau, { truong = '' } = {}) {
  const lp = mau.lp;
  const p = [];
  p.push(`<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" font-family="Arial, 'Segoe UI', Helvetica, sans-serif">`);
  p.push('<rect width="210" height="297" fill="#fff"/>');
  for (const f of mau.fid) p.push(`<rect x="${f.x - f.canh / 2}" y="${f.y - f.canh / 2}" width="${f.canh}" height="${f.canh}" fill="#000"/>`);
  p.push(`<text x="105" y="26" text-anchor="middle" font-size="3.6">${esc(truong)}</text>`);
  p.push(`<text x="105" y="33" text-anchor="middle" font-size="5.2" font-weight="700">${esc(lp.tieuDe)}</text>`);
  p.push(`<text x="105" y="38.5" text-anchor="middle" font-size="3.1" fill="#333">Năm học 2026 – 2027</text>`);
  lp.truong.forEach((t, i) => {
    const x = i === 0 ? 24 : i === 1 ? 118 : 156; const w = i === 0 ? 90 : i === 1 ? 34 : 38;
    p.push(`<text x="${x}" y="46" font-size="3.1">${esc(t)}:</text><line x1="${x + t.length * 1.55 + 3}" y1="46.4" x2="${x + w}" y2="46.4" stroke="#555" stroke-width=".25" stroke-dasharray=".8 .8"/>`);
  });
  p.push(`<text x="24" y="52.5" font-size="2.9" fill="#222">${esc(lp.phu)}</text>`);
  p.push(`<text x="24" y="57" font-size="2.7" fill="#222" font-weight="700">Cách tô: dùng bút mực đen hoặc xanh đậm, tô KÍN ô tròn. Không gạch, không tick.</text>`);
  // tiêu đề cột
  p.push('<text x="24" y="65" font-size="3" font-weight="700">Lớp</text>');
  for (const c of mau.cot) c.nhan.forEach((t, i) => p.push(`<text x="${c.x}" y="${61.6 + i * 3.1}" text-anchor="middle" font-size="2.7" font-weight="700">${esc(t)}</text>`));
  p.push(`<line x1="22" y1="66.6" x2="188" y2="66.6" stroke="#000" stroke-width=".35"/>`);
  // hàng
  mau.hang.forEach((h, i) => {
    const y = h.y;
    if (i > 0 && i % 11 === 0) p.push(`<line x1="22" y1="${y - 3}" x2="188" y2="${y - 3}" stroke="#000" stroke-width=".35"/>`);
    else if (i > 0) p.push(`<line x1="22" y1="${y - 3}" x2="188" y2="${y - 3}" stroke="#bbb" stroke-width=".15"/>`);
    p.push(`<text x="24" y="${y + 1.25}" font-size="3.6" font-weight="700">${esc(h.id)}</text>`);
  });
  for (const o of mau.o) p.push(`<circle cx="${o.x}" cy="${o.y}" r="${mau.r}" fill="#fff" stroke="#000" stroke-width=".3"/>`);
  const yCuoi = mau.hang.at(-1).y + 3;
  p.push(`<line x1="22" y1="${yCuoi}" x2="188" y2="${yCuoi}" stroke="#000" stroke-width=".35"/>`);
  p.push(`<text x="105" y="${yCuoi + 6}" text-anchor="middle" font-size="2.6" fill="#333">Chụp ảnh phiếu thẳng góc, đủ sáng, thấy rõ cả 4 ô vuông đen ở bốn góc rồi tải lên hệ thống. · Mẫu ${esc(mau.ma)}</text>`);
  p.push('</svg>');
  return p.join('');
}
