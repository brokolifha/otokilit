// İlk açılış için başlangıç verisi. Fiyatlar ÖRNEKTİR, gerçek piyasa fiyatı değildir.
const CARS = {
  Fiat: [['Egea', '2015 ve sonrası'], ['Linea', '2007–2016']], Renault: [['Clio', '2019 ve sonrası'], ['Megane', '2016 ve sonrası'], ['Symbol', '2013–2020']],
  Volkswagen: [['Golf', '2020 ve sonrası'], ['Passat', '2015–2022'], ['Polo', '2018 ve sonrası']], Ford: [['Focus', '2018 ve sonrası'], ['Fiesta', '2017–2023'], ['Courier', '2014–2023']],
  Toyota: [['Corolla', '2019 ve sonrası']], Hyundai: [['i20', '2020 ve sonrası']], Opel: [['Astra', '2015–2021'], ['Corsa', '2019 ve sonrası']],
  Peugeot: [['3008', '2016–2023'], ['208', '2019 ve sonrası']], Honda: [['Civic', '2016–2021']], Dacia: [['Duster', '2018–2023']],
};
const PRICES = { on_kapi_kilidi: ['Ön kapı kilidi', 2500], arka_kapi_kilidi: ['Arka kapı kilidi', 2300], bagaj_kilidi: ['Bagaj kilidi', 2000], kaput_kilidi: ['Kaput kilidi', 1500] };
const TYPES = { 3008: 'suv', Duster: 'suv', Courier: 'ticari' };
export const HATCH = { Renault: ['Clio'], Volkswagen: ['Golf', 'Polo'], Ford: ['Focus', 'Fiesta'], Hyundai: ['i20'], Opel: ['Astra', 'Corsa'], Peugeot: ['208'] };
export const NOTE = 'Örnek kayıt. Gerçek bilgi ve fiyatı yönetim panelinden girin.';
export function seed(db, setSetting) {
  const b = db.prepare('INSERT INTO brands (name) VALUES (?)'), m = db.prepare('INSERT INTO models (brand_id, name, years, body) VALUES (?, ?, ?, ?)');
  const p = db.prepare('INSERT INTO products (part, name, price) VALUES (?, ?, ?)'), link = db.prepare('INSERT INTO product_models VALUES (?, ?)');
  for (const [brand, models] of Object.entries(CARS)) {
    const id = b.run(brand).lastInsertRowid;
    for (const [name, years] of models) { const mid = m.run(id, name, years, TYPES[name] ?? 'otomobil').lastInsertRowid; for (const [part, [title, price]] of Object.entries(PRICES)) link.run(p.run(part, title, price).lastInsertRowid, mid); }
  }
  for (const [k, v] of Object.entries({ business: 'Kilinet Oto Kilit', phone: '+90 533 637 01 60', whatsapp: '+90 533 637 01 60', address: '', hours: '', price_note: 'Fiyatlar örnektir.', _seeded: '1' })) setSetting(k, v);
}
