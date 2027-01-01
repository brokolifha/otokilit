import { networkInterfaces } from 'node:os';
import { app } from './app.js';
import { setting, setPassword } from './db.js';
// Yayında ilk şifre ortam değişkeninden gelir; kayıtlı şifre varsa değişmez
const first = process.env.PANEL_SIFRE; if (first && !setting('_password')) { if (first.length >= 8) setPassword(first); else console.error('PANEL_SIFRE en az 8 karakter olmalı. Şifre belirlenmedi.'); }
const port = Number(process.env.PORT) || 3000;
app.listen(port, (err) => {
  if (err) { console.error(err.code === 'EADDRINUSE' ? `${port} portu dolu. Site zaten açık olabilir.` : err); process.exit(1); }
  console.log(`Site:           http://localhost:${port}\nYönetim paneli: http://localhost:${port}/yonetim`);
  const lan = Object.values(networkInterfaces()).flat().filter((n) => n.family === 'IPv4' && !n.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(n.address)).map((n) => `http://${n.address}:${port}`);
  if (lan.length) console.log(`Aynı Wi-Fi'daki telefondan: ${lan.join('  veya  ')}`);
});
