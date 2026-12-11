window.DEMO = {
  key: 'demo_enroll',
  api: 'https://script.google.com/macros/s/DEMO_ENROLL/exec',
  storageKeys: [],
  idb: ['enrollment'],
  openFirst: true,
  hint: 'Log in with admin code <code>111111</code> or staff code <code>222222</code>.',
  seed() {
    const S = window.__server;
    PropertiesService.getScriptProperties().setProperties({ ADMIN_CODE: '111111', STAFF_CODE: '222222', CODE_VERSION: '1' });
    S.setup();
    const y = new Date().getFullYear(), m = new Date().getMonth();
    const sy = m >= 5 ? y + '-' + (y + 1) : (y - 1) + '-' + y;
    S.saveSettings_(Object.assign(S.settings_(), {
      schoolName: 'Sunshine Kiddie School (Demo)', schoolAddress: '123 Sampaguita St., Quezon City', schoolContact: '0917 000 0000',
      cashier: 'Ms. Reyes', receiptNote: 'Thank you! This is a demo receipt.', currentSY: sy,
      fees: { 'Nursery': 12000, 'Pre-Kinder': 14000, 'Kinder': 16000 }
    }));
    const a = { role: 'admin', who: 'Admin', device: 'Demo' };
    const kids = [
      ['Santos', 'Mia', 'Nursery', 'Female', 'Ana Santos', 'Mother', 'Mimi'],
      ['Dela Cruz', 'Juan Miguel', 'Kinder', 'Male', 'Pedro Dela Cruz', 'Father', 'Migs'],
      ['Reyes', 'Sofia', 'Pre-Kinder', 'Female', 'Liza Reyes', 'Mother', 'Sof'],
      ['Garcia', 'Lucas', 'Kinder', 'Male', 'Maria Garcia', 'Mother', 'Luke'],
      ['Mendoza', 'Ella', 'Nursery', 'Female', 'Carlo Mendoza', 'Father', ''],
      ['Bautista', 'Noah', 'Pre-Kinder', 'Male', 'Grace Bautista', 'Mother', ''],
      ['Villanueva', 'Chloe', 'Kinder', 'Female', 'Rosa Villanueva', 'Grandmother', 'Coco'],
      ['Ramos', 'Ethan', 'Nursery', 'Male', 'Joy Ramos', 'Mother', ''],
      ['Aquino', 'Zoe', 'Pre-Kinder', 'Female', 'Mark Aquino', 'Father', ''],
      ['Castillo', 'Gabriel', 'Kinder', 'Male', 'Nina Castillo', 'Mother', 'Gab']
    ];
    const fee = { 'Nursery': 12000, 'Pre-Kinder': 14000, 'Kinder': 16000 };
    const paid = [1, 0.5, 0, 1, 0.25, 0.5, 1, 0, 0.75, 0.5];
    const ageBy = { 'Nursery': 3, 'Pre-Kinder': 4, 'Kinder': 5 };
    kids.forEach((k, i) => {
      const [last, first, level, sex, guardian, rel, nick] = k;
      const bd = new Date(y - ageBy[level], (i * 3) % 12, 5 + i * 2);
      const birthdate = bd.getFullYear() + '-' + String(bd.getMonth() + 1).padStart(2, '0') + '-' + String(bd.getDate()).padStart(2, '0');
      const id = S.createStudent_(a, 'seed' + i, {
        lastName: last, firstName: first, nickname: nick, level, sex, birthdate, schoolYear: sy,
        guardianName: guardian, relationship: rel, contact: '0917' + String(1000000 + i * 1234567).slice(0, 7),
        address: (10 + i) + ' Sample St., Quezon City', totalFee: fee[level]
      });
      const total = fee[level] * paid[i];
      if (total > 0) {
        const parts = paid[i] === 1 && i % 2 ? [total / 2, total / 2] : [total];
        parts.forEach((amt, j) => S.addPay_(a, id, { id: 'seedpay' + i + '_' + j, amount: amt, type: j ? 'Payment' : 'Downpayment', receivedBy: 'Ms. Reyes', note: j ? '' : 'Cash' }));
      }
    });
  }
};
