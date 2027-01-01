// Kasa, yıl ve tip metinleri; site ve panel birlikte kullanır
export const span = (a, b) => (a && b ? (a === b ? `${a}` : `${a}–${b}`) : a ? `${a} ve sonrası` : b ? `${b} ve öncesi` : '');
export const years = (f, m) => [f?.y1 ?? m.y1, f?.y2 ?? m.y2];
export const covers = (f, m, y) => { const [a, b] = years(f, m); return (a == null || a <= y) && (b == null || y <= b); };
export const SURE = 'teyit gerekir';
// "1.250,50", "1250,5" ve "1250.50" yazımlarını kabul eder
export const parsePrice = (t) => { t = String(t).replace(/[\s₺]|TL/gi, ''); if (!t) return null; if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); if (!/^\d+(\.\d+)?$/.test(t)) throw new Error('Fiyatı yalnızca rakamla yazın. Örnek: 1.250,50'); return Number(t); };
