/* Study Desk demo: sample study set, demo students, and a pretend AI.
   The real Code.gs runs in the browser (shared/gas-shim.js). Its calls to Claude and to
   Google's voice service are answered here with ready-made sample answers about the water
   cycle, so the demo never reaches a real server and costs nothing. */
(function () {
  const SOURCE = `### The Water Cycle
The water cycle (hydrologic cycle) is the continuous movement of water on, above and below the surface of the Earth. The Sun provides the energy that drives it, and gravity pulls water back down.

Evaporation: heat from the Sun turns liquid water from oceans, lakes and rivers into water vapour. About 86% of global evaporation comes from the oceans.
Transpiration: plants release water vapour through small pores in their leaves called stomata. Evaporation and transpiration together are called evapotranspiration.
Sublimation: ice and snow can turn straight into water vapour without melting first, especially on windy, sunny mountains.
Condensation: as warm, moist air rises it cools. Water vapour condenses on tiny particles of dust or salt (condensation nuclei) and forms the droplets that make clouds and fog.
Precipitation: when cloud droplets join and grow too heavy, they fall as rain, snow, sleet or hail.
Collection: water gathers in oceans, lakes and rivers. Some flows over land as surface runoff; some soaks into the soil (infiltration) and is stored underground as groundwater in aquifers.

Why it matters: the water cycle moves heat around the planet, shapes weather, refills fresh water supplies and carries nutrients. In the Philippines, the southwest monsoon (habagat) brings moist ocean air that condenses into heavy rain from June to September.`;

  const NOTES = `## What the water cycle is
- The **water cycle** (hydrologic cycle) is the continuous movement of water on, above and below the Earth's surface.
- The **Sun** supplies the energy; **gravity** brings water back down.

## The main processes
- **Evaporation**: the Sun's heat turns liquid water into water vapour. About **86%** of it comes from the oceans.
- **Transpiration**: plants release water vapour through **stomata** in their leaves.
- **Sublimation**: ice or snow turns straight into vapour without melting.
- **Condensation**: rising air cools and vapour forms droplets on **condensation nuclei** (dust, salt), making clouds and fog.
- **Precipitation**: droplets grow heavy and fall as rain, snow, sleet or hail.
- **Collection**: water gathers in oceans, lakes and rivers, runs off the land, or soaks in (**infiltration**) to become **groundwater** in aquifers.

## Why it matters
- Moves heat around the planet and shapes the weather.
- Refills fresh water and carries nutrients.
- Example: the **habagat** (southwest monsoon) brings moist ocean air that condenses into heavy rain from June to September.

## Key terms
- Evapotranspiration: evaporation and transpiration together
- Stomata: tiny pores in leaves that let water vapour out
- Condensation nuclei: dust or salt particles that vapour condenses on
- Infiltration: water soaking into the soil
- Aquifer: underground layer of rock or soil that stores groundwater

## Quick summary
- The Sun powers the cycle and gravity returns water to the surface.
- Water evaporates, condenses into clouds and falls as precipitation.
- It collects on the surface or underground and the cycle repeats.`;

  const AI = {
    lesson: { title: 'How water travels around the Earth', steps: [
      { title: 'What drives the cycle', teach: 'The **water cycle** is the nonstop movement of water between the oceans, the air and the land. It needs two things: the **Sun**, which gives water the energy to rise as vapour, and **gravity**, which pulls it back down. Example: a puddle on the road disappears on a sunny afternoon because the Sun turned its water into vapour.', check: { q: 'What supplies the energy that drives the water cycle?', choices: ['Gravity', 'The Sun', 'The wind', 'The Moon'], answer: 1, why: 'The Sun heats water so it can evaporate; gravity only brings it back down.' } },
      { title: 'Water rises: evaporation and transpiration', teach: '**Evaporation** turns liquid water into vapour, mostly from the oceans (about 86%). Plants add more through **transpiration**, releasing vapour from tiny leaf pores called **stomata**. Together they are **evapotranspiration**. Example: a rice field on a hot day loses water both from the paddy and from the rice leaves.', check: { q: 'Water vapour leaving a leaf through its stomata is called…', choices: ['Condensation', 'Infiltration', 'Transpiration', 'Precipitation'], answer: 2, why: 'Transpiration is water vapour released by plants through stomata.' } },
      { title: 'Clouds form: condensation', teach: 'As warm, moist air rises it **cools**. The vapour then **condenses** on tiny particles of dust or salt called **condensation nuclei**, forming droplets. Billions of droplets make a **cloud**, or fog near the ground. Example: a cold glass of water gets wet on the outside because vapour in the air condenses on it.', check: { q: 'Why does water vapour condense as air rises?', choices: ['The air gets warmer', 'The air cools', 'The air gets saltier', 'Gravity gets stronger'], answer: 1, why: 'Rising air cools, and cooler air cannot hold as much vapour.' } },
      { title: 'Water falls: precipitation', teach: 'Cloud droplets bump together and grow. When they are too heavy to stay up, they fall as **precipitation**: rain, snow, sleet or hail. Example: during the **habagat**, moist air from the ocean rises over the islands, condenses and falls as heavy rain.', check: { q: 'Which of these is NOT a form of precipitation?', choices: ['Hail', 'Sleet', 'Fog', 'Snow'], answer: 2, why: 'Fog is a cloud at ground level; it does not fall.' } },
      { title: 'Water collects and starts again', teach: 'Fallen water **collects** in oceans, lakes and rivers. Some runs over the land as **surface runoff**. Some soaks into the soil (**infiltration**) and is stored as **groundwater** in **aquifers**, which feed wells and springs. From there, the cycle starts again.', check: { q: 'Water stored underground in layers of rock or soil is held in…', choices: ['Aquifers', 'Stomata', 'Clouds', 'Condensation nuclei'], answer: 0, why: 'Aquifers are underground layers that store groundwater.' } }
    ] },
    cards: { cards: [
      ['What is the water cycle?', 'The continuous movement of water on, above and below the Earth\'s surface.'],
      ['What powers the water cycle?', 'The Sun\'s energy; gravity brings water back down.'],
      ['Evaporation', 'Liquid water turning into water vapour because of heat.'],
      ['Where does most evaporation happen?', 'The oceans, about 86% of it.'],
      ['Transpiration', 'Plants releasing water vapour through their stomata.'],
      ['Stomata', 'Tiny pores in leaves that let water vapour out.'],
      ['Evapotranspiration', 'Evaporation and transpiration together.'],
      ['Sublimation', 'Ice or snow turning straight into vapour without melting.'],
      ['Condensation', 'Water vapour cooling into liquid droplets.'],
      ['Condensation nuclei', 'Dust or salt particles that vapour condenses on.'],
      ['Precipitation', 'Water falling from clouds as rain, snow, sleet or hail.'],
      ['Surface runoff', 'Water flowing over the land into rivers, lakes and the sea.'],
      ['Infiltration', 'Water soaking into the soil.'],
      ['Aquifer', 'An underground layer of rock or soil that stores groundwater.'],
      ['Habagat', 'The southwest monsoon that brings heavy rain to the Philippines from June to September.']
    ].map(([q, a]) => ({ q, a })) },
    quiz: { questions: [
      { q: 'Which process returns water from the clouds to the ground?', choices: ['Evaporation', 'Precipitation', 'Transpiration', 'Infiltration'], answer: 1, why: 'Precipitation is water falling from clouds.' },
      { q: 'Roughly how much of the world\'s evaporation comes from the oceans?', choices: ['About 14%', 'About 50%', 'About 86%', 'All of it'], answer: 2, why: 'The material says about 86% of global evaporation comes from the oceans.' },
      { q: 'Snow on a windy mountain turning straight into vapour is…', choices: ['Sublimation', 'Condensation', 'Runoff', 'Transpiration'], answer: 0, why: 'Sublimation skips the liquid stage.' },
      { q: 'What do condensation nuclei do?', choices: ['Heat the air', 'Give vapour a surface to condense on', 'Store groundwater', 'Open leaf pores'], answer: 1, why: 'Vapour condenses on tiny dust or salt particles.' },
      { q: 'Water soaking into the soil is called…', choices: ['Runoff', 'Collection', 'Infiltration', 'Evaporation'], answer: 2, why: 'Infiltration is water entering the soil.' },
      { q: 'What brings water back down to the surface?', choices: ['Gravity', 'The Sun', 'Stomata', 'Aquifers'], answer: 0, why: 'Gravity pulls precipitation and runoff downward.' },
      { q: 'Which pair makes up evapotranspiration?', choices: ['Condensation and precipitation', 'Evaporation and transpiration', 'Runoff and infiltration', 'Sublimation and condensation'], answer: 1, why: 'Evapotranspiration is evaporation plus transpiration.' },
      { q: 'Why does rising air form clouds?', choices: ['It warms up', 'It cools down', 'It loses its dust', 'It gets heavier'], answer: 1, why: 'Rising air cools and its vapour condenses.' }
    ] },
    fill: { items: [
      { text: 'The ____ supplies the energy that drives the water cycle.', answer: 'Sun', hint: 'It is in the sky' },
      { text: 'Plants release water vapour through tiny leaf pores called ____.', answer: 'stomata', hint: 'Starts with s' },
      { text: 'Water vapour turning into droplets is called ____.', answer: 'condensation', hint: 'The opposite of evaporation' },
      { text: 'Rain, snow, sleet and hail are all forms of ____.', answer: 'precipitation', hint: 'Water falling from clouds' },
      { text: 'Water soaking into the soil is called ____.', answer: 'infiltration', hint: 'It goes in' },
      { text: 'Groundwater is stored in underground layers called ____.', answer: 'aquifers', hint: 'Wells draw from them' },
      { text: 'Ice turning straight into vapour without melting is ____.', answer: 'sublimation', hint: 'Happens on windy mountains' },
      { text: 'The southwest monsoon in the Philippines is called the ____.', answer: 'habagat', hint: 'June to September' }
    ] },
    test: { questions: [
      { q: 'Describe what happens to a drop of seawater from the time it evaporates until it falls as rain.', points: 5, guide: 'Sun heats it and it evaporates; vapour rises and cools; condenses on nuclei into cloud droplets; droplets grow heavy; fall as precipitation.' },
      { q: 'Explain the difference between transpiration and evaporation.', points: 4, guide: 'Evaporation is from water surfaces; transpiration is vapour released by plants through stomata; together evapotranspiration.' },
      { q: 'Why does the habagat bring heavy rain to the Philippines?', points: 4, guide: 'Moist ocean air; rises and cools; condenses into clouds; falls as rain; June to September.' },
      { q: 'What two things drive the water cycle, and what does each do?', points: 3, guide: 'Sun gives energy for evaporation; gravity pulls water down as precipitation and runoff.' },
      { q: 'Essay: How would cutting down a large forest change the water cycle in that area?', points: 8, guide: 'Less transpiration so less vapour and possibly less rain; more surface runoff and less infiltration; less groundwater; more flooding and erosion.' }
    ] },
    mnem: { items: [
      { topic: 'Order of the main processes', remember: 'Evaporation, Condensation, Precipitation, Collection', type: 'Acronym', mnemonic: 'Every Cloud Pours Comfort', key: ['E = Evaporation', 'C = Condensation', 'P = Precipitation', 'C = Collection'], tip: 'Picture one cloud pouring warm rain on you as you say it.' },
      { topic: 'Forms of precipitation', remember: 'Rain, snow, sleet, hail', type: 'Acrostic sentence', mnemonic: 'Rizal Sings Sweet Hymns', key: ['R = Rain', 'S = Snow', 'S = Sleet', 'H = Hail'], tip: 'Say it in a singing voice.' },
      { topic: 'Transpiration', remember: 'Plants breathe out water through stomata', type: 'Sounds-like link', mnemonic: 'Trans-PIRATE-ion: pirate plants smuggle water out through tiny stoma-doors', key: ['Pirate plants = transpiration', 'Stoma-doors = stomata'], tip: 'Imagine a mango tree with an eye patch.' },
      { topic: 'Where evaporation comes from', remember: 'About 86% from the oceans', type: 'Chunking', mnemonic: '8-6: eight out of ten and then some, the sea wins', key: ['86% = share of evaporation from oceans'], tip: 'Link 86 to the sea: both are big.' },
      { topic: 'Sublimation', remember: 'Solid straight to gas', type: 'Rhyme', mnemonic: 'Ice in the sky, skips water, says bye', key: ['Ice = solid', 'Skips water = no liquid stage', 'Bye = becomes vapour'], tip: 'Clap on each beat.' },
      { topic: 'Habagat', remember: 'Southwest monsoon, June to September, heavy rain', type: 'Mini story', mnemonic: 'Habagat comes back from school vacation in June and stays until September, soaking everyone from the southwest', key: ['June to September = habagat season', 'Southwest = where the wind comes from'], tip: 'Tie it to the school year starting.' }
    ] },
    sit: { title: 'The water cycle in real life', items: [
      { scenario: 'Your family hangs wet laundry outside on a sunny, windy morning. By noon it is dry.', q: 'Which process dried the clothes, and what helped it go faster?', choices: ['Condensation, helped by cool air', 'Evaporation, helped by heat and wind', 'Infiltration, helped by the soil', 'Precipitation, helped by clouds'], answer: 1, why: 'Heat gives water energy to evaporate and wind carries the vapour away. Condensation is the opposite process.', concept: 'Evaporation' },
      { scenario: 'You take a cold bottle of water out of the fridge. A few minutes later the outside of the bottle is wet, though the bottle is sealed.', q: 'Where did the water on the outside come from?', choices: ['It leaked through the plastic', 'Vapour in the air condensed on the cold bottle', 'The bottle sweated out its water', 'It rained indoors'], answer: 1, why: 'Air cools when it touches the bottle and its vapour condenses, the same way clouds form.', concept: 'Condensation' },
      { scenario: 'A town cuts down the forest on the hill above it to build houses. The next rainy season, the town floods more often.', q: 'What is the best explanation?', choices: ['More transpiration made more rain', 'Less infiltration and more surface runoff', 'More groundwater rose to the surface', 'Less evaporation from the sea'], answer: 1, why: 'Without trees and roots, less water soaks in and more runs off. More rain from transpiration is tempting but cutting trees reduces transpiration.', concept: 'Runoff and infiltration' },
      { scenario: 'A farmer in Nueva Ecija plans planting so the fields get the most rain without irrigation.', q: 'Which months should the farmer count on for heavy rain?', choices: ['December to February', 'March to May', 'June to September', 'October only'], answer: 2, why: 'The habagat brings heavy rain from June to September.', concept: 'Habagat' },
      { scenario: 'A well in a barangay starts running dry after years of heavy pumping, even though it rains every week.', q: 'What is most likely happening?', choices: ['Water is taken from the aquifer faster than infiltration refills it', 'The rain is evaporating before it falls', 'Condensation is too slow', 'Transpiration is filling the well'], answer: 0, why: 'Aquifers refill slowly through infiltration; pumping faster empties them.', concept: 'Groundwater and aquifers' }
    ] },
    pod: { title: 'Episode 1: The never-ending trip of a water drop', lines: [
      ['Maya', 'Hi everyone, welcome to Study Desk review! I\'m Maya.'],
      ['Leo', 'And I\'m Leo. Today we follow one drop of water around the whole planet.'],
      ['Maya', 'That trip is the water cycle: water moving on, above and below the Earth\'s surface, forever.'],
      ['Leo', 'Forever? What keeps it going?'],
      ['Maya', 'Two things. The Sun gives water the energy to rise as vapour, and gravity pulls it back down.'],
      ['Leo', 'So step one: our drop is in the ocean, the Sun heats it, and it evaporates.'],
      ['Maya', 'Right, and the oceans give about 86 percent of all evaporation. Plants add more through transpiration, out of tiny leaf pores called stomata.'],
      ['Leo', 'Memory trick: trans-PIRATE-ion. Pirate plants smuggle water out through stoma-doors.'],
      ['Maya', 'I love that. Next the vapour rises, cools, and condenses on tiny bits of dust or salt. That makes cloud droplets.'],
      ['Leo', 'Like the cold bottle from the fridge getting wet on the outside.'],
      ['Maya', 'Exactly. When droplets join and get too heavy, they fall as precipitation: rain, snow, sleet or hail.'],
      ['Leo', 'Then the drop collects in a river, runs off the land, or soaks into the ground as groundwater in an aquifer.'],
      ['Maya', 'And here in the Philippines, the habagat brings that moist ocean air from June to September. Lots of rain!'],
      ['Leo', 'Quick recap. One: the Sun and gravity drive the cycle. Two: Every Cloud Pours Comfort, evaporation, condensation, precipitation, collection.'],
      ['Maya', 'Three: water collects as runoff or groundwater, and the trip starts again. See you next episode!']
    ].map(([host, text]) => ({ host, text })) }
  };

  const ONE_MNEM = { topic: 'Your topic', remember: 'What you asked to remember', type: 'Acronym', mnemonic: 'Every Cloud Pours Comfort', key: ['E = Evaporation', 'C = Condensation', 'P = Precipitation', 'C = Collection'], tip: 'In the real app, this mnemonic is made for exactly what you typed.' };

  function planDays(prompt) {
    const m = /Today is (\d{4}-\d{2}-\d{2})[^.]*\. The exam is on (\d{4}-\d{2}-\d{2})/.exec(prompt);
    const start = m ? new Date(m[1] + 'T00:00:00') : new Date(), end = m ? new Date(m[2] + 'T00:00:00') : new Date(Date.now() + 6 * 864e5);
    const focus = [['Evaporation and transpiration', ['Read the Notes', 'Do the Lesson steps 1–2', 'Flashcards: first round']],
      ['Condensation and precipitation', ['Lesson steps 3–4', 'Mnemonics: Every Cloud Pours Comfort', 'Quiz']],
      ['Collection and groundwater', ['Lesson step 5', 'Fill-in', 'Ask the Tutor about aquifers']],
      ['Review everything', ['Flashcards: missed cards only', 'Situational exam', 'Listen to the podcast']],
      ['Mock exam', ['Written test, timed', 'Review your mistakes']]];
    const days = []; const n = Math.max(1, Math.min(21, Math.round((end - start) / 864e5)));
    for (let i = 0; i < n; i++) { const d = new Date(start.getTime() + i * 864e5); const f = i === n - 1 ? focus[4] : focus[Math.min(3, Math.floor(i * 4 / Math.max(1, n - 1)))];
      days.push({ date: d.toISOString().slice(0, 10), focus: f[0], tasks: f[1] }); }
    return { days };
  }

  function answer(prompt, msgs) {
    const has = s => prompt.indexOf(s) >= 0;
    if (Array.isArray(msgs) && msgs.length > 2 && has('patient one-on-one tutor')) {
      return 'Good question! In this demo the tutor gives a sample answer. Think of the water cycle as a loop: the **Sun** lifts water up as vapour (evaporation and transpiration), the vapour **cools and condenses** into clouds, **gravity** brings it down as precipitation, and it **collects** in rivers, the sea or underground before rising again.\n\nQuick check: what makes rising air form clouds?';
    }
    if (has('Transcribe all the text')) return SOURCE.replace(/^### .*\n/, '');
    if (has('Write complete, well-organised study notes')) return NOTES;
    if (has('Explain this lesson step again')) return 'Think of a pot of rice cooking. Steam (water **vapour**) rises from the pot, hits the cool lid and turns back into drops (**condensation**). The drops fall back into the pot (**precipitation**). The water cycle does the same thing, with the Sun as the stove and the sky as the lid.';
    if (has('Make ONE strong, catchy mnemonic')) { const q = /remember: "([^"]*)"/.exec(prompt); return JSON.stringify(Object.assign({}, ONE_MNEM, { topic: q ? q[1].slice(0, 60) : ONE_MNEM.topic, remember: q ? q[1] : ONE_MNEM.remember })); }
    if (has('Grade this')) { const max = +((/Maximum points: (\d+)/.exec(prompt) || [])[1] || 5); const a = ((/<<<\n([\s\S]*)\n>>>/.exec(prompt) || [])[1] || '').trim();
      const sc = Math.max(0, Math.min(max, Math.round(max * Math.min(1, a.split(/\s+/).length / 60))));
      return JSON.stringify({ score: sc, feedback: 'This is a sample grade from the demo, based only on how long your answer is. The real app reads your answer against the marking guide and tells you exactly what to add.', missing: ['Name each process in order', 'Give one real-life example'] }); }
    if (has('day-by-day study plan')) return JSON.stringify(planDays(prompt));
    if (has('"steps":[')) return JSON.stringify(AI.lesson);
    if (has('"cards":[')) return JSON.stringify(AI.cards);
    if (has('Create memory aids')) return JSON.stringify(AI.mnem);
    if (has('situational exam')) return JSON.stringify(AI.sit);
    if (has('two-host audio review')) return JSON.stringify(AI.pod);
    if (has('fill-in-the-blank')) return JSON.stringify(AI.fill);
    if (has('written-response')) return JSON.stringify(AI.test);
    if (has('multiple-choice exam questions')) return JSON.stringify(AI.quiz);
    return 'This is the Study Desk demo, so the AI is pretend and only knows the sample lesson on the water cycle.';
  }

  // Stands in for UrlFetchApp: answers the Claude calls with the samples above, refuses everything else.
  function reply(code, obj) { const t = JSON.stringify(obj); return { getResponseCode: () => code, getContentText: () => t, getBlob: () => ({ getDataAsString: () => t }) }; }
  const urlFetch = {
    fetch(url, opt) {
      if (String(url).indexOf('https://api.anthropic.com/') === 0) {
        const body = JSON.parse((opt && opt.payload) || '{}'), msgs = body.messages || [];
        const last = msgs.length ? msgs[msgs.length - 1].content : '';
        const text = (Array.isArray(last) ? last.filter(b => b.type === 'text').map(b => b.text).join('\n') : String(last));
        const first = msgs.length ? String(typeof msgs[0].content === 'string' ? msgs[0].content : '') : '';
        return reply(200, { content: [{ type: 'text', text: answer(msgs.length > 2 ? first : text, msgs) }], stop_reason: 'end_turn', usage: { input_tokens: 0, output_tokens: 0 } });
      }
      throw new Error('The demo does not connect to other websites.');
    },
    fetchAll() { throw new Error('The demo does not make voices; it uses your device’s voice instead.'); }
  };

  function setPart() {
    const p = { notes: NOTES, lesson: AI.lesson, lessonPos: 0, lessonRes: [], cards: AI.cards.cards.map(c => ({ q: c.q, a: c.a, m: 0 })),
      quiz: AI.quiz.questions, mnem: AI.mnem.items, sit: AI.sit, pod: AI.pod };
    return JSON.parse(JSON.stringify(p));
  }

  window.DEMO = {
    key: 'demo_studydesk',
    api: 'https://script.google.com/macros/s/DEMO_STUDYDESK/exec',
    storageKeys: ['sd.', 'studydesk'],
    idb: ['studydesk', 'studydesk-student', 'studydesk-newstudent'],
    openFirst: true,
    hint: 'Sign in as <code>student</code>, password <code>demo1234</code>. To see a first sign-in, use <code>newstudent</code> with start password <code>start123</code>. The AI here is pretend: it always answers about the sample lesson on the water cycle, and podcasts use your device’s voice.',
    urlFetch,
    seed() {
      const S = window.__server, P = PropertiesService.getScriptProperties();
      P.setProperty('CLAUDE_KEY', 'demo');
      // The students list lives in the demo's own pretend Sheet (the real one is made by setUpStudents).
      const SS = SpreadsheetApp.getActive();
      const sh = SS.getSheets()[0] || SS.insertSheet('Students');
      sh.setName('Students');
      sh.getRange(1, 1, 3, 6).setValues([S.HEAD,
        ['Demo Student', 'student', 'start-demo', 'yes', 'no', ''],
        ['New Student', 'newstudent', 'start123', 'yes', 'no', '']]);
      P.setProperty('STUDENTS_SHEET', SS.getId());
      const who = S.sd_signin('student', 'start-demo', 'demo1234');
      const set = { id: 'sdemo1water', title: 'Earth Science: The Water Cycle', level: 'Senior high school (Grade 11–12)', lang: 'en', created: Date.now() - 2 * 864e5, v: 2,
        secs: [{ t: 'Whole set', n: SOURCE.length }], sec: 0, parts: [setPart()], cut: false, chars: SOURCE.length, source: SOURCE };
      S.sd_put(who.token, 'sets', set.id, JSON.stringify(set));
      S.sd_signout(who.token);
    }
  };
})();
