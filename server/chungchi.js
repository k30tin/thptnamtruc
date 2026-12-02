'use strict';
// HTTPS cho mạng trường: dùng chứng chỉ tự ký (tạo bằng OpenSSL), lưu ở du-lieu/chung-chi/.
// Chứng chỉ ghi sẵn tên localhost + các địa chỉ IP của máy chủ; đổi IP thì tự tạo lại khi khởi động.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const THU_MUC = path.join(path.dirname(require('./db').file), 'chung-chi');
const KEY = path.join(THU_MUC, 'khoa-rieng.pem');
const CRT = path.join(THU_MUC, 'chung-chi.pem');
const DS_IP = path.join(THU_MUC, 'danh-sach-ip.txt');

const layIp = () => Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address).sort();

function timOpenssl() {
  const ung = ['openssl', ...['C:/Program Files/Git/usr/bin/openssl.exe', 'C:/Program Files/Git/mingw64/bin/openssl.exe', 'C:/Program Files (x86)/Git/usr/bin/openssl.exe', 'C:/msys64/ucrt64/bin/openssl.exe']];
  return ung.find((p) => { try { return spawnSync(p, ['version'], { stdio: 'ignore' }).status === 0; } catch { return false; } });
}

function taoMoi(ips) {
  const ossl = timOpenssl();
  if (!ossl) return false;
  fs.mkdirSync(THU_MUC, { recursive: true });
  const san = ['DNS:localhost', 'IP:127.0.0.1', ...ips.map((i) => `IP:${i}`)].join(',');
  const r = spawnSync(ossl, ['req', '-x509', '-newkey', 'rsa:2048', '-sha256', '-nodes', '-days', '820', '-keyout', KEY, '-out', CRT,
    '-subj', '/O=THPT Nam Truc/CN=Thi dua ne nep', '-addext', `subjectAltName=${san}`, '-addext', 'basicConstraints=critical,CA:FALSE', '-addext', 'keyUsage=critical,digitalSignature,keyEncipherment', '-addext', 'extendedKeyUsage=serverAuth'],
  { encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  if (r.status !== 0) { console.error('Không tạo được chứng chỉ HTTPS:', (r.stderr || '').slice(0, 300)); return false; }
  fs.writeFileSync(DS_IP, ips.join('\n'));
  try { fs.copyFileSync(CRT, path.join(THU_MUC, 'cai-vao-may-tin-cay.crt')); } catch { /* bỏ qua */ }
  return true;
}

/** Trả {key, cert} nếu dùng được HTTPS, ngược lại null (khi đó chạy HTTP và báo rõ). */
function layChungChi() {
  if (process.env.KHONG_HTTPS) return null;
  const ips = layIp();
  const cu = fs.existsSync(KEY) && fs.existsSync(CRT);
  const khop = cu && fs.existsSync(DS_IP) && fs.readFileSync(DS_IP, 'utf8') === ips.join('\n');
  if (!khop && !taoMoi(ips) && !cu) return null;
  return { key: fs.readFileSync(KEY), cert: fs.readFileSync(CRT) };
}

module.exports = { layChungChi, THU_MUC };
