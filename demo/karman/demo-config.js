/* Karman Detailing demo: the app keeps bookings on the device (Google sync is off),
   so the demo just starts with sample bookings the first time it opens. */
window.DEMO = {
  key: 'demo_karman',
  storageKeys: ['kd_', 'demo_karman_seeded'],
  openFirst: true,
  hint: 'Book a slot like a customer, then open the <a href="admin.html" style="color:#c4b5fd">Studio page</a> with access code <code>123456</code> to see every booking. Names and numbers are made up.'
};
(function () {
  try { if (localStorage.getItem('demo_karman_seeded')) return; } catch (e) { return; }
  const S = { bw: ['Basic Car Wash', 500], pw: ['Premium Car Wash', 700], bd: ['Basic Dry Cleaning', 1200], pd: ['Premium Dry Cleaning', 2000], cc: ['Ceramic Coating', 18000, 1], ppf: ['PPF', 50000, 1], pj: ['Dent Paint + Full Car Paint Job', 50000, 1] };
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
  const list = [
    [-6, '10:00', 'Rahul Sharma', 'Hyundai Creta', 'SUV', 'MH12AB1234', ['pw', 'bd'], 'Completed'],
    [-5, '12:00', 'Priya Nair', 'Maruti Swift', 'Hatchback', 'KA05MN4321', ['bw'], 'Completed'],
    [-4, '15:00', 'Arjun Mehta', 'Honda City', 'Sedan', 'DL3CAF7788', ['cc'], 'Completed'],
    [-3, '11:00', 'Sneha Iyer', 'Tata Nexon', 'SUV', 'TN09BX5566', ['pw'], 'Cancelled'],
    [-2, '09:00', 'Vikram Singh', 'Mahindra XUV700', 'MUV / 7-seater', 'RJ14CD9090', ['pd', 'pw'], 'Completed'],
    [-1, '14:00', 'Ananya Reddy', 'Kia Seltos', 'SUV', 'TS08EF2211', ['ppf'], 'In progress'],
    [0, '10:00', 'Karan Patel', 'Toyota Innova', 'MUV / 7-seater', 'GJ01GH3344', ['bd'], 'In progress'],
    [0, '13:00', 'Meera Joshi', 'Hyundai i20', 'Hatchback', 'MH14JK6677', ['bw'], 'Confirmed'],
    [0, '16:00', 'Rohit Verma', 'Skoda Slavia', 'Sedan', 'UP16LM8899', ['pw', 'pd'], 'Confirmed'],
    [1, '11:00', 'Divya Kapoor', 'BMW 3 Series', 'Luxury', 'HR26NP1122', ['cc'], 'Confirmed'],
    [2, '10:00', 'Aditya Rao', 'Maruti Baleno', 'Hatchback', 'KA03QR4455', ['bw', 'bd'], 'Confirmed'],
    [3, '15:00', 'Neha Gupta', 'Honda Amaze', 'Sedan', 'DL8CST6600', ['pj'], 'Confirmed'],
    [5, '12:00', 'Sanjay Kumar', 'Tata Harrier', 'SUV', 'MP09UV7711', ['pw'], 'Confirmed']
  ];
  const books = list.map(([d, time, name, car, type, reg, ids, status], i) => {
    const svcs = ids.map(id => ({ id, n: S[id][0], p: S[id][1], from: !!S[id][2] }));
    const sub = svcs.reduce((t, s) => t + s.p, 0), gstAmt = Math.round(sub * 0.18);
    return { id: 'KD-D' + String(i + 1).padStart(3, '0'), created: new Date(Date.now() - (10 - i) * 864e5).toISOString(), date: day(d), time,
      svcs, sub, gst: 18, gstAmt, tot: sub + gstAmt, from: svcs.some(s => s.from), name, phone: '98' + String(10000000 + i * 1234567).slice(0, 8),
      car, reg, type, notes: i === 9 ? 'Customer wants a quote for PPF too (demo)' : '', status, src: i % 3 ? 'App' : 'Walk-in', len: 60, bays: 2, upd: Date.now() - (10 - i) * 864e5 };
  });
  try {
    localStorage.setItem('kd_books', JSON.stringify(books));
    localStorage.setItem('kd_mine', JSON.stringify(books.filter(b => b.src === 'App' && b.date >= day(0)).map(b => b.id)));
    localStorage.setItem('demo_karman_seeded', '1');
  } catch (e) {}
})();
