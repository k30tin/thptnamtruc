/** Cán sự LỚP TRỰC TUẦN (không có tài khoản) đang dùng trang Nhập nề nếp / Kiểm tra học tập: gửi kèm mã phiên cán sự (1.23.0). */
export function maCanSuTruc() {
  try { if (sessionStorage.getItem('canSuTruc') !== '1') return ''; return JSON.parse(sessionStorage.getItem('canSuPhien') || 'null')?.t || ''; } catch { return ''; }
}
// Gọi máy chủ. Mọi lỗi trả về là Error có thông báo tiếng Việt từ máy chủ.
export async function api(path, { method = 'GET', body } = {}) {
  const t = maCanSuTruc();
  const res = await fetch('/api' + path, {
    method, credentials: 'same-origin',
    headers: body || t ? { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(t ? { 'X-Can-Su': t } : {}) } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json().catch(() => ({})) : await res.blob();
  if (res.status === 401 && path !== '/dang-nhap') window.dispatchEvent(new CustomEvent('phien-het-han')); // hết phiên đăng nhập: app tự đưa về màn hình đăng nhập
  if (!res.ok) { const e = new Error(data.loi || 'Có lỗi xảy ra, vui lòng thử lại'); e.status = res.status; throw e; }
  return data;
}
export const get = (p) => api(p);
export const post = (p, b = {}) => api(p, { method: 'POST', body: b });
export const put = (p, b = {}) => api(p, { method: 'PUT', body: b });
export const del = (p) => api(p, { method: 'DELETE', body: {} });

/** Tải một tệp (CSV…) từ máy chủ hoặc từ chuỗi có sẵn. */
export async function taiVe(path, tenFile) {
  const res = await fetch('/api' + path, { credentials: 'same-origin' });
  if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.loi || 'Không tải được tệp'); }
  luuBlob(await res.blob(), tenFile);
}
export function luuBlob(blob, tenFile) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = tenFile; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export const luuChuoi = (text, tenFile, type = 'text/csv;charset=utf-8') => luuBlob(new Blob([text], { type }), tenFile);
