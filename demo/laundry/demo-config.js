window.DEMO = {
  key: 'demo_laundry',
  api: 'https://script.google.com/macros/s/DEMO_LAUNDRY/exec',
  storageKeys: ['lc_'],
  openFirst: true,
  hint: 'Log in with admin code <code>111111</code> or staff code <code>222222</code>. Customer names and numbers are made up; no texts or emails are sent.',
  seed() {
    const S = window.__server;
    PropertiesService.getScriptProperties().setProperties({ ADMIN_CODE: '111111', STAFF_CODE: '222222', CODE_VERSION: '1' });
    S.setup();
    const admin = { role: 'admin', branch: '', who: 'Admin' };
    const staff = { role: 'staff', branch: 'B1', who: 'Staff' };
    const people = [
      ['Ana Reyes', '09171230001', 'Manotok St.'], ['Ben Cruz', '09181230002', ''], ['Carla Santos', '09191230003', 'Blk 4 Lot 2'],
      ['Dino Garcia', '09201230004', ''], ['Ella Mendoza', '09211230005', 'Unit 3B'], ['Franco Lim', '09221230006', ''],
      ['Gina Torres', '09231230007', 'Purok 5'], ['Hector Ramos', '09241230008', ''], ['Iris Navarro', '09251230009', ''],
      ['Jun Bautista', '09261230010', 'Corner Rizal Ave.'], ['Kat Villanueva', '09271230011', ''], ['Leo Aquino', '', 'Walk-in']
    ];
    let seedN = 11;
    const rnd = () => { seedN = (seedN * 9301 + 49297) % 233280; return seedN / 233280; };
    const pick = a => a[Math.floor(rnd() * a.length)];
    const FULL = ['Full Service - Giant (max 8kg)', 'Full Service - Titan (max 13kg)'];
    const now = new Date();
    const dayAt = (daysAgo, h) => { const d = new Date(now); d.setDate(d.getDate() - daysAgo); d.setHours(h, Math.floor(rnd() * 60), 0, 0); return d; };
    const orders = [];
    for (let back = 75; back >= 0; back--) {
      const n = back === 0 ? 6 : 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const p = pick(people);
        const kind = rnd();
        const o = { branch: 'B1', customer: p[0], phone: p[1], address: p[2], bags: 1 + Math.floor(rnd() * 2) };
        if (kind < 0.6) { o.service = pick(FULL); o.qty = 1 + Math.floor(rnd() * 2); }
        else if (kind < 0.8) { o.service = 'MIX'; o.fullItems = [{ item: FULL[0], qty: 1 }, { item: FULL[1], qty: 1 }]; }
        else { o.service = 'SELF'; o.selfItems = [{ size: 'Giant (max 8kg)', step: 'Wash', qty: 1 }, { size: 'Giant (max 8kg)', step: 'Dry', qty: 1 }]; }
        if (rnd() < 0.5) o.addons = [{ name: 'Detergent', qty: 1 }, { name: 'Fabcon', qty: rnd() < 0.3 ? 2 : 1 }];
        if (rnd() < 0.2) o.discount = 'Walk-in / within Manotok';
        const payNow = back > 2 ? rnd() < 0.7 : rnd() < 0.4;
        if (payNow) { o.paid = 9999; o.method = pick(['Cash', 'Cash', 'GCash', 'Maya']); }
        const when = dayAt(back, 8 + Math.floor(rnd() * 10));
        const promised = new Date(when); promised.setDate(promised.getDate() + 1);
        o.promised = Utilities.formatDate(promised, 'Asia/Manila', 'yyyy-MM-dd');
        const ticket = S.addOrder_(back === 0 ? staff : admin, o, { when });
        orders.push({ ticket, back, when, paid: payNow });
      }
    }
    // Move orders along: old ones are claimed (a few left unclaimed), recent ones in progress
    orders.forEach(x => {
      const at = h => new Date(x.when.getTime() + h * 3600e3);
      let path;
      if (x.back >= 10) path = rnd() < 0.08 ? ['Washing', 'Drying', 'Folding', 'Ready'] : ['Washing', 'Drying', 'Folding', 'Ready', 'Claimed'];
      else if (x.back >= 2) path = rnd() < 0.3 ? ['Washing', 'Drying', 'Folding', 'Ready'] : ['Washing', 'Drying', 'Folding', 'Ready', 'Claimed'];
      else if (x.back === 1) path = pick([['Washing', 'Drying', 'Folding', 'Ready'], ['Washing', 'Drying'], ['Washing', 'Drying', 'Folding', 'Ready', 'Claimed']]);
      else path = pick([[], ['Washing'], ['Washing', 'Drying'], ['Washing', 'Drying', 'Folding']]);
      path.forEach((st, i) => {
        if (st === 'Claimed' && !x.paid) S.recordPayment_(admin, x.ticket, 9999, 'Cash');
        S.updateStatus_(admin, x.ticket, st, at(2 + i * 2 + (st === 'Claimed' ? 20 : 0)));
        if (st === 'Ready' && path.length === 4 && rnd() < 0.7) S.markTexted_(admin, x.ticket, at(9));
      });
    });
    // Payments were stamped "now" while seeding: put each on its order's day (a later payment on pickup day)
    const whenOf = {}; orders.forEach(x => { whenOf[x.ticket] = x.when; });
    const pay = SpreadsheetApp.getActive().getSheetByName('Payments'), seen = {};
    const pn = pay.getLastRow() - 1;
    if (pn > 0) {
      const rows = pay.getRange(2, 1, pn, 6).getValues();
      rows.forEach(r => {
        const w = whenOf[String(r[1])]; if (!w) return;
        const later = seen[r[1]]; seen[r[1]] = true;
        const d = new Date(w.getTime() + (later ? 26 : 0.2) * 3600e3);
        r[0] = d > now ? new Date(now.getTime() - 60e3) : d;
      });
      pay.getRange(2, 1, pn, 6).setValues(rows);
    }
    // Expenses
    const ex = SpreadsheetApp.getActive().getSheetByName('Expenses');
    for (let back = 73; back >= 3; back -= 7) ex.appendRow([dayAt(back, 10), 'Detergent', 'Restock (demo)', 600, 'B1']);
    [66, 36, 6].forEach(back => {
      ex.appendRow([dayAt(back, 11), 'Electricity', 'Monthly bill (demo)', 3200, 'B1']);
      ex.appendRow([dayAt(back, 11), 'Water', 'Monthly bill (demo)', 850, 'B1']);
      ex.appendRow([dayAt(back - 1, 12), 'Rent', 'Monthly rent (demo)', 5000, 'B1']);
    });
    // Supplies
    const inv = S.invSheet_();
    [['Detergent sachets', 'B1', 46, 'pcs', 20, 'Detergent'], ['Fabcon sachets', 'B1', 12, 'pcs', 20, 'Fabcon'],
     ['Color safe bleach', 'B1', 30, 'pcs', 10, 'Color Safe Bleach'], ['Laundry bags', 'B1', 80, 'pcs', 25, '']].forEach(r => inv.appendRow(r));
    PropertiesService.getScriptProperties().setProperty('LAST_BACKUP', new Date(now.getTime() - 4 * 864e5).toISOString());
    CacheService.getScriptCache().removeAll(['loginFails']);
  }
};
