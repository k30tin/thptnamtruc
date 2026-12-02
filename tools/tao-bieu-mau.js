'use strict';
// Xuất phiếu in ra file SVG trong thư mục bieu-mau/ (từ đó đổi sang PDF bằng tools/svg-sang-pdf.py hoặc in từ trình duyệt).
// Chạy: node tools/tao-bieu-mau.js
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const { taoMau, veSvg, LOAI_PHIEU } = await import('../public/js/mau-phieu.js');
  const ra = path.join(__dirname, '..', 'bieu-mau');
  fs.mkdirSync(ra, { recursive: true });
  const ten = { hoi_thi: 'phieu-hoi-thi', ve_sinh: 'phieu-ve-sinh' };
  for (const loai of Object.keys(LOAI_PHIEU)) {
    const mau = taoMau(loai);
    fs.writeFileSync(path.join(ra, ten[loai] + '.svg'), veSvg(mau, { truong: 'TRƯỜNG THPT NAM TRỰC' }), 'utf8');
    console.log('Đã tạo', ten[loai] + '.svg');
  }
})();
