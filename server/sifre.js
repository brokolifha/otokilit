// Kullanım: npm run sifre -- "yeni şifre"
import { setPassword } from './db.js';
const pw = process.argv[2] ?? '';
if (pw.length < 8) { console.error('Şifre en az 8 karakter olmalı. Örnek: npm run sifre -- "yeni şifre"'); process.exit(1); }
setPassword(pw); console.log('Yönetim paneli şifresi değiştirildi.');
