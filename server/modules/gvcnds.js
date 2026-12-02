'use strict';
// MODULE DANH SÁCH GVCN: sửa / xoá / nhập hàng loạt tên giáo viên chủ nhiệm của từng lớp (nhập từ Excel hoặc ảnh ở giao diện, máy chủ chỉ nhận danh sách đã duyệt).
const db = require('../db');
const { HttpError } = require('../http');
const { ghiNhatKy, batLop, chuoi } = require('../tienich');

function register(r) {
  /** body.ds = [{ lop_id, ten, mon? }]; mon (môn GVCN dạy) bỏ trống/không gửi thì giữ nguyên. ten rỗng = xoá tên GVCN khỏi lớp (không xoá lớp, không xoá tài khoản). Đổi tên cũng cập nhật họ tên của tài khoản GVCN lớp đó. */
  r.post('/api/gvcn-ds/luu', { roles: ['bch'] }, ({ user, body }) => {
    const ds = Array.isArray(body.ds) ? body.ds : [];
    if (!ds.length || ds.length > 100) throw new HttpError(400, 'Danh sách cần từ 1 đến 100 lớp');
    const thay = new Set(); const kq = { sua: 0, xoa: 0, giu: 0 };
    db.tx(() => {
      for (const it of ds) {
        const lop = batLop(it.lop_id);
        if (thay.has(lop.id)) throw new HttpError(400, `Lớp ${lop.id} xuất hiện hai lần trong danh sách`);
        thay.add(lop.id);
        const ten = chuoi(it.ten, 80).normalize('NFC');
        const mon = it.mon === undefined || it.mon === null ? (lop.mon || '') : chuoi(it.mon, 40).normalize('NFC');
        if (ten === (lop.gvcn || '') && mon === (lop.mon || '')) { kq.giu++; continue; }
        db.run('UPDATE lop SET gvcn = ?, mon = ? WHERE id = ?', ten, ten ? mon : '', lop.id);
        if (ten) db.run("UPDATE nguoi_dung SET ho_ten = ? WHERE vai_tro = 'gvcn' AND lop_id = ?", ten, lop.id);
        ghiNhatKy(user, ten ? 'Đổi tên GVCN' : 'Xoá tên GVCN', lop.id, ten ? `${lop.gvcn || '(trống)'} → ${ten}${mon ? ' (' + mon + ')' : ''}` : `đã gỡ ${lop.gvcn}`);
        ten ? kq.sua++ : kq.xoa++;
      }
    });
    return kq;
  });
}
module.exports = { register };
