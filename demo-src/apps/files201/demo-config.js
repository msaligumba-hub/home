window.DEMO = {
  key: 'demo_files201',
  api: 'https://script.google.com/macros/s/DEMO_FILES201/exec',
  storageKeys: [],
  openFirst: true,
  hint: 'Log in as <code>admin</code> or <code>staff</code>, password <code>demo1234</code>. Try the public membership form from <b>Share membership form</b>. Emails are never sent.',
  seed() {
    const S = window.__server;
    S.setupSystem();
    S.setSetting_('ChurchName', 'Grace Community Church (Demo)');
    S.setSetting_('NotifyEmail', '');
    S.upsertUser_('admin', 'Demo Admin', 'Admin', 'demo1234', true);
    S.upsertUser_('staff', 'Demo Staff', 'Staff', 'demo1234', true);
    const sess = { u: 'admin', n: 'Demo Admin', r: 'Admin' };
    const now = new Date(), y = now.getFullYear();
    const iso = d => Utilities.formatDate(d, 'Asia/Manila', 'yyyy-MM-dd');
    const sameDay = (age, plusDays) => { const d = new Date(now); d.setDate(d.getDate() + (plusDays || 0)); d.setFullYear(d.getFullYear() - age); return iso(d); };
    const people = [
      { LastName: 'Santos', FirstName: 'Maria', Gender: 'Female', CivilStatus: 'Married', Birthdate: sameDay(38, 0), SpouseName: 'Jose Santos', WeddingDate: sameDay(12, 3), Ministries: 'Worship & Music; Prayer', Status: 'Member', SmallGroup: 'Women of Faith' },
      { LastName: 'Santos', FirstName: 'Jose', Gender: 'Male', CivilStatus: 'Married', Birthdate: '1984-03-14', SpouseName: 'Maria Santos', WeddingDate: sameDay(12, 3), Ministries: 'Ushering & Hospitality', Status: 'Member', SmallGroup: "Men's Fellowship" },
      { LastName: 'Reyes', FirstName: 'Daniel', Gender: 'Male', CivilStatus: 'Single', Birthdate: sameDay(24, 2), Ministries: 'Media & Tech; Youth', Status: 'Member', SmallGroup: 'Young Adults' },
      { LastName: 'Cruz', FirstName: 'Angela', Gender: 'Female', CivilStatus: 'Single', Birthdate: '2001-07-09', Ministries: "Children's Ministry", Status: 'Regular Attendee', SmallGroup: 'Young Adults' },
      { LastName: 'Garcia', FirstName: 'Ramon', Gender: 'Male', CivilStatus: 'Widowed', Birthdate: '1958-11-30', Ministries: 'Teaching / Bible Study', Status: 'Member', SmallGroup: 'Seniors' },
      { LastName: 'Lim', FirstName: 'Grace', Gender: 'Female', CivilStatus: 'Married', Birthdate: '1990-05-21', SpouseName: 'Kevin Lim', WeddingDate: '2015-02-14', Ministries: 'Administration & Finance', Status: 'Member', SmallGroup: 'Women of Faith' },
      { LastName: 'Torres', FirstName: 'Paolo', Gender: 'Male', CivilStatus: 'Single', Birthdate: '2006-01-17', Ministries: 'Worship & Music', Status: 'Visitor' },
      { LastName: 'Navarro', FirstName: 'Leah', Gender: 'Female', CivilStatus: 'Married', Birthdate: '1979-09-02', Ministries: 'Outreach & Missions', Status: 'Inactive' },
      { LastName: 'Dizon', FirstName: 'Carlos', Gender: 'Male', CivilStatus: 'Married', Birthdate: '1987-12-25', Ministries: 'Maintenance', Status: 'Member', SmallGroup: "Men's Fellowship" },
      { LastName: 'Flores', FirstName: 'Hannah', Gender: 'Female', CivilStatus: 'Single', Birthdate: sameDay(19, 5), Ministries: 'Youth; Worship & Music', Status: 'Pending review' }
    ];
    people.forEach((p, i) => {
      const m = Object.assign({
        Address: (20 + i) + ' Mabini St., Brgy. San Isidro', City: 'Quezon City',
        Mobile: '0917' + String(2000000 + i * 1111111).slice(0, 7), Email: p.FirstName.toLowerCase() + '@example.com',
        EmergencyName: p.SpouseName || 'Family member', EmergencyRelation: p.SpouseName ? 'Spouse' : 'Parent', EmergencyPhone: '0918' + String(3000000 + i * 777777).slice(0, 7),
        FirstAttended: (y - 3 + (i % 3)) + '-0' + (1 + i % 9) + '-15', Baptized: i % 4 ? 'Yes' : 'No',
        BaptismDate: i % 4 ? (y - 2) + '-04-20' : '', BaptismPlace: i % 4 ? 'Grace Community Church' : '',
        MembershipClass: p.Status === 'Member' ? 'Completed' : 'Not yet', MembershipDate: p.Status === 'Member' ? (y - 1) + '-06-01' : '',
        ConsentGiven: 'Yes'
      }, p);
      const rec = S.apiSaveMember_({ member: m }, sess);
      if (p.Status === 'Pending review') {
        const sh = S.sheet_(S.SHEET.members), cols = S.headers_(sh), row = S.findRow_(sh, cols, 'MemberID', rec.MemberID);
        const o = S.rowObj_(sh, cols, row); o.Source = 'Online form'; S.writeRow_(sh, cols, row, o);
      }
      if (i === 7) S.apiSaveCase_({ case: { MemberID: rec.MemberID, CaseDate: iso(new Date(now.getTime() - 40 * 864e5)), HandledBy: 'Pastor (demo)', Concern: 'Sample record to show how disciplinary notes look.', Action: 'Counseling', Status: 'Ongoing' } }, sess);
    });
  }
};
