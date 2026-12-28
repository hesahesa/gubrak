/* Gubrak! shared settings. Every script hangs its parts on the global G. */
(function () {
  const G = (globalThis.G = globalThis.G || {});

  // World units: the table top is y = 0, +z points at the player, +x to the right. Angles are
  // measured from the player's side of the table: 0 = straight in front, + = to the right.
  G.T = {
    dt: 1 / 120, grip: 0.5,            // grip = how hard the table holds a roll that is pushed over it
    tableR: 2.45, hubR: 0.42,          // hub = the lamp post in the middle
    wall: 2.47,                        // inner face of the solid wall round the table
    hole: 0.29, post: 0.05,            // half width of the target hole in that wall, and how round its corners are
    chuteX: 0.32                       // half width of the chute behind the hole
  };

  /* THE ARM: one arm on a hinge at the wall, left of the player. It rests on top of the wall with its paw parked in a
     slot outside the table. The paw stays down on the table the whole way: in from the left side, round past the
     middle, out to the hole, and back the same way, pushing whatever it meets in both directions.
     hinge < 0 = from the left, > 0 = from the right. Move `end` to let it stop short of the hole or go past it. */
  G.ARM = {
    hinge: -0.85, hingeR: 2.6,         // where the hinge stands: angle from the player's middle line, distance from the centre
    end: 2.14,                           // where the paw stops in front of the hole, from the centre of the table
    sweep: 2.04,                       // how far it swings, in radians: from its slot to the hole
    time: 0.85,                        // seconds for the swing, at a steady speed
    slowAfterWin: 1.35,                // the next swing after a win takes this much longer
    hold: 0.1, back: 1.0,
    late: 0.02,                        // the best moment to press is this much after the plain sum says (found by simulation)
    half: 0.035, wide: 0.24,            // half width of the paw, normal and with the power-up
    stick: 0.16,                       // how well the paw holds a roll it pushes: less = rolls slip off to the side sooner
    cup: 0                             // how far its ends bend forward
  };

  G.TABLE = { speed: -1.65, slow: 0.55 }; // rad/s; minus = clockwise seen from above

  // What lies on the table: maker's mix of rolls, plus our extras. rad and hy = radius and half height,
  // far = the big ones are put down no further from the middle than this, so they have to be worked outwards;
  // near = power-up drums are put down no nearer to the middle than this
  G.PIECES = {
    150:  { n: 19, rad: 0.225, hy: 0.10, mass: 1 },
    300:  { n: 2,  rad: 0.245, hy: 0.11, mass: 1.2, far: 1.75 },
    500:  { n: 1,  rad: 0.26,  hy: 0.12, mass: 1.4, far: 1.2 },
    hadiah: { n: 3, rad: 0.225, hy: 0.16, mass: 0.9, near: 1.7 },
    kaktus: { n: 1, rad: 0.2,  hy: 0.16, mass: 0.9 }
  };
  G.GAP = 0.16;                        // clear space left between rolls when they are put down
  // Wins in a row: what the next win is multiplied by after 0, 1, 2 or more winning presses
  G.STREAK = [1, 1.5, 2];

  /* The tables. The first is the plain machine. The others change speed or direction after every `every` presses, always
     while the arm rests and after a warning. speeds in rad/s, minus = clockwise from above.
     A faster table comes with an equally faster arm and more grip, so only the timing gets tighter. n = other numbers of drums and cacti.
     goal = tickets in one sitting on the table before it. grow = what each press adds to that table's own jackpot. */
  G.LEVELS = [
    { name: 'Meja biasa',       best: 'mesin', speeds: [G.TABLE.speed],              every: 0, goal: 0,    grow: 50,  info: 'putaran ajek, 1 kaktus.' },
    { name: 'Meja gas-rem',     best: 'meja2', speeds: [-1.65, -2.5, -1.4, -2.8],   every: 4, goal: 6000, grow: 75,  n: { hadiah: 2, kaktus: 2 }, info: 'cepat lambat berganti tiap 4 ayunan, 2 kaktus.' },
    { name: 'Meja bolak-balik', best: 'meja3', speeds: [-1.9, 1.9],                  every: 4, goal: 7000, grow: 100, n: { hadiah: 2, kaktus: 2 }, info: 'balik arah tiap 4 ayunan, 2 kaktus.' },
    { name: 'Meja ngamuk',      best: 'meja4', speeds: [2.2, -2.6, 3, -2.2, 2.6, -3], every: 3, goal: 8000, grow: 150, n: { hadiah: 1, kaktus: 3 }, info: 'arah dan kecepatan berganti tiap 3 ayunan, 3 kaktus.' }
  ];
  G.JACKPOT = 1000;                    // what the crowned roll is worth when the crown is put on it afresh
  /* Surprises, only between presses and never two at once, nor together with a change of the table. every = somewhere in this many
     presses after the last one, drawn afresh each time. slap: the cat slaps the table at x, z and pushes what lies within `reach`: about half of it.
     crown: the jackpot's crown sits on a roll that lies no further from the middle than `far`, and hops to another one. */
  G.SURPRISE = {
    slap:  { every: [5, 8], wind: 0.8, rest: 0.8, x: 0.55, z: -1.5, push: 2.8, spin: 1.7, reach: 2.9 },
    crown: { every: [4, 7], time: 0.9, far: 1.5 }
  };
  G.CREDITS = 20;                      // free, and refilled free as often as you like

  /* Duel: two phones, a table each, most tickets wins. url = the address of the Firebase Realtime Database that carries the scores, and the
     one place to set it; empty = no duels. secs = how long one lasts, lead = countdown, gone = how long a phone may be cut off before it
     has lost (both in ms; duel/rules.json knows the 15 seconds too), stuck = seconds the arm is stuck after a cactus, as there are no credits to lose. */
  G.DUEL = { url: 'https://gubrak-game-7k3x-default-rtdb.asia-southeast1.firebasedatabase.app', secs: 120, lead: 5000, gone: 15000, stuck: 3,
    /* Attacks, always of a random kind: `wins` wins in a row load one, so do `drop` or more rolls in one swing, and so does the lightning drum. There is
       one of those on the table; it comes back `bolt` seconds after it was won. All of it may count in the same swing, but at most `store` wait. An attack lands `warn` ms after it shows up on the other phone,
       unless a stored one is spent to block it. The jackpot of a duel grows by `raise` for every `every` swings of either player. */
    wins: 2, store: 2, warn: 1000, every: 3, raise: 100,
    drop: 2, bolt: 30,
    slaps: 3, golds: 5, jam: 5, swings: 3, rush: 2, away: 7, blind: 7, taunt: 5 };   // slaps in a row; swings a golden cactus stays, and seconds it jams the arm; swings the fast table lasts, and how much faster; seconds without the crown, and with everything black
  G.ATTACKS = {                        // the letter is what goes over the line
    t: { name: 'Tepukan Oyen', tint: '#ff7a1a' }, k: { name: 'Kaktus emas', tint: '#1f7d5b' }, n: { name: 'Meja super ngebut', tint: '#1473e6' }, m: { name: 'Curi mahkota', tint: '#8a2be2' }, g: { name: 'Gulungan buta', tint: '#d6246e' }
  };

  G.TAUNTS = { a: { name: 'Tertawa', icon: 'tawa' }, b: { name: 'Menguap', icon: 'kuap' }, c: { name: 'Menangis', icon: 'tangis' }, d: { name: 'Kaget', icon: 'kaget' } };   // for show only. The letter goes over the line; `taunt` seconds between two

  // Power-up drums. turns = how many presses it lasts
  G.POWERS = {
    raksasa: { name: 'Sapuan lebar', turns: 2 },
    pelan:   { name: 'Meja pelan', turns: 3 },
    dobel:   { name: 'Tiket dobel', turns: 3 },
    ayunan:  { name: 'Tambah 2 kredit', turns: 0 },
    petasan: { name: 'Petasan', turns: 0 }
  };

  // kind: topi (hat), bulu (coat), cakar (paw tool), suasana (room), boneka (shelf toy)
  G.PRIZES = [
    { id: 't-pesta',   kind: 'topi',    name: 'Topi pesta',      cost: 600 },
    { id: 't-caping',  kind: 'topi',    name: 'Caping',          cost: 1500 },
    { id: 't-koki',    kind: 'topi',    name: 'Topi koki',       cost: 2400 },
    { id: 't-blangkon',kind: 'topi',    name: 'Blangkon',        cost: 4000 },
    { id: 't-astro',   kind: 'topi',    name: 'Helm astronot',   cost: 6500 },
    { id: 't-mahkota', kind: 'topi',    name: 'Mahkota',         cost: 12000 },
    { id: 'b-oren',    kind: 'bulu',    name: 'Oren',            cost: 0 },
    { id: 'b-abu',     kind: 'bulu',    name: 'Abu belang',      cost: 1000 },
    { id: 'b-hitam',   kind: 'bulu',    name: 'Hitam manis',     cost: 2000 },
    { id: 'b-telon',   kind: 'bulu',    name: 'Telon',           cost: 3500 },
    { id: 'b-emas',    kind: 'bulu',    name: 'Emas',            cost: 15000 },
    { id: 'c-cakar',   kind: 'cakar',   name: 'Cakar asli',      cost: 0 },
    { id: 'c-sandal',  kind: 'cakar',   name: 'Sandal jepit',    cost: 1200 },
    { id: 'c-tinju',   kind: 'cakar',   name: 'Sarung tinju',    cost: 2800 },
    { id: 'c-raket',   kind: 'cakar',   name: 'Raket nyamuk',    cost: 4500 },
    { id: 'c-wajan',   kind: 'cakar',   name: 'Wajan',           cost: 6000 },
    { id: 's-neon',    kind: 'suasana', name: 'Neon',            cost: 0 },
    { id: 's-pasar',   kind: 'suasana', name: 'Pasar malam',     cost: 2500 },
    { id: 's-laut',    kind: 'suasana', name: 'Bawah laut',      cost: 5000 },
    { id: 's-angkasa', kind: 'suasana', name: 'Luar angkasa',    cost: 8000 },
    { id: 'n-bebek',   kind: 'boneka',  name: 'Bebek',           cost: 400 },
    { id: 'n-panda',   kind: 'boneka',  name: 'Panda',           cost: 1200 },
    { id: 'n-gurita',  kind: 'boneka',  name: 'Gurita',          cost: 2200 },
    { id: 'n-dino',    kind: 'boneka',  name: 'Dino',            cost: 3200 },
    { id: 'n-robot',   kind: 'boneka',  name: 'Robot',           cost: 5000 },
    { id: 'n-komodo',  kind: 'boneka',  name: 'Naga komodo',     cost: 9000 }
  ];
  G.KINDS = [
    { id: 'boneka', name: 'Boneka' }, { id: 'topi', name: 'Topi' }, { id: 'cakar', name: 'Cakar' },
    { id: 'bulu', name: 'Bulu' }, { id: 'suasana', name: 'Suasana' }
  ];

  G.rng = function (seed) {           // small seeded random, so tests repeat
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  G.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  G.fmt = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
})();

;
/* What tickets are for besides the 26 prizes: upgrades, stars, gold editions, the weekly shelf and the arcade room.
   Rules and prices only; no drawing, no saving. Everything works on the save object S that main.js keeps. */
(function () {
  const G = globalThis.G, int = (v, hi) => Math.max(0, Math.min(hi || 1e6, Math.floor(+v) || 0));
  const F = (G.meta = {});
  const nice = v => { const p = Math.pow(10, Math.max(2, Math.floor(Math.log10(v)) - 1)); return Math.round(v / p) * p; };   // two figures, at least whole hundreds

  F.dec = v => String(Math.round(v * 100) / 100).replace('.', ',');

  /* ---------- upgrades: they raise what a win pays, never the arm, the hole or the table ---------- */
  F.UPS = [
    { id: 'nilai',  name: 'Gulungan padat',  base: 4000, by: 1.5, what: n => 'Semua tiket +' + n * 10 + '%' },
    { id: 'modal',  name: 'Modal jackpot',   base: 3000, by: 1.45, what: n => 'Jackpot mulai dari ' + G.fmt(G.JACKPOT + n * 250) },
    { id: 'tumbuh', name: 'Jackpot ngebut',  base: 3000, by: 1.45, what: n => 'Jackpot naik ' + (n ? n * 50 + '% lebih banyak' : 'seperti biasa') + ' tiap ayunan' },
    { id: 'runtun', name: 'Runtun sakti',    base: 5000, by: 1.6, max: 8, what: n => 'Menang beruntun ×' + F.dec(1.5 + n * 0.25) + ', lalu ×' + F.dec(2 + n * 0.5) }
  ];
  F.upCost = (u, n) => nice(u.base * Math.pow(u.by, n));
  F.full = (S, u) => !!u.max && S.up[u.id] >= u.max;

  /* ---------- stars ---------- */
  F.STAR = 0.5;                                      // each star: 50% more tickets, for good
  F.DEAR = 0.3;                                      // and each star: ordinary prizes cost 30% more, so the next one stays a real goal
  F.cost = (S, p) => (p.gold || p.week || !p.cost || F.item(p.id) ? p.cost : Math.round(p.cost * (1 + S.stars * F.DEAR) / 100) * 100);
  F.plain = G.PRIZES.filter(p => p.cost > 0);        // what a star asks for
  F.missing = S => F.plain.filter(p => !S.own.includes(p.id));
  F.canStar = S => !F.missing(S).length;
  F.perks = S => {
    const steps = G.STREAK.map((v, i) => v + i * 0.25 * S.up.runtun);
    return { boost: (1 + S.up.nilai * 0.1) * (1 + S.stars * F.STAR), jack: G.JACKPOT + S.up.modal * 250, grow: 1 + S.up.tumbuh * 0.5, streak: steps };
  };
  F.star = S => { // gives up the tickets, the ordinary prizes and the upgrades; all else stays
    if (!F.canStar(S)) return false;
    const gone = new Set(F.plain.map(p => p.id)); S.own = S.own.filter(k => !gone.has(k)); S.tickets = 0; S.stars++; for (const u of F.UPS) S.up[u.id] = 0;
    F.tidy(S); return true;
  };

  /* ---------- gold editions: the key is the prize's id with a plus ---------- */
  const FREE = { 'b-oren': 10000, 'c-cakar': 10000, 's-neon': 20000 };
  F.gold = G.PRIZES.map(p => ({ id: p.id + '+', of: p.id, kind: p.kind, name: p.name + ' emas', cost: FREE[p.id] || p.cost * 10, gold: true }));
  F.gold.find(p => p.of === 'b-emas').name = 'Emas berkilau';

  /* ---------- the weekly shelf: three prizes, new every Monday, back again after six weeks ---------- */
  const w = (id, kind, name, cost) => ({ id, kind, name, cost, week: true });
  F.WEEKLY = [
    [w('w-koboi', 'topi', 'Topi koboi', 9000),       w('w-pinguin', 'boneka', 'Pinguin', 7000),       w('w-sapu', 'cakar', 'Sapu lidi', 8000)],
    [w('w-bunga', 'topi', 'Mahkota bunga', 10000),   w('w-kelinci', 'boneka', 'Kelinci', 8000),       w('w-bantal', 'cakar', 'Bantal', 9000)],
    [w('w-peci', 'topi', 'Peci', 8000),              w('w-badak', 'boneka', 'Badak', 12000),          w('w-ikan', 'cakar', 'Ikan asin', 10000)],
    [w('w-bajak', 'topi', 'Topi bajak laut', 14000), w('w-orangutan', 'boneka', 'Orangutan', 12000),  w('w-centong', 'cakar', 'Centong', 8000)],
    [w('w-proyek', 'topi', 'Helm proyek', 9000),     w('w-kura', 'boneka', 'Kura-kura', 9000),        w('w-semangka', 'cakar', 'Semangka', 11000)],
    [w('w-sihir', 'topi', 'Topi penyihir', 15000),   w('w-kodok', 'boneka', 'Kodok', 8000),           w('w-sikat', 'cakar', 'Sikat gosok', 9000)]
  ];
  // whole weeks since a Monday, by the calendar of the device; only the date decides, so a wrong clock shows another week's shelf and nothing else
  F.week = (d) => { d = d || new Date(); const days = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); return Math.floor((days + 3) / 7); };
  F.shelf = d => { const n = F.week(d), k = F.WEEKLY.length; return F.WEEKLY[((n % k) + k) % k]; };

  F.all = new Map([...G.PRIZES, ...F.gold, ...F.WEEKLY.flat()].map(p => [p.id, p]));
  F.prize = id => F.all.get(id);

  /* ---------- the arcade room: 4 by 5 places on the floor, 4 by 2 on the wall ---------- */
  const r = (id, kind, name, cost, wall) => ({ id, kind, name, cost, wall: !!wall });
  F.ROOM = [
    r('r-capit', 'mesin', 'Mesin capit', 12000), r('r-balap', 'mesin', 'Balap malam', 18000), r('r-tari', 'mesin', 'Panggung tari', 24000), r('r-hoki', 'mesin', 'Hoki meja', 30000),
    r('r-bola', 'mesin', 'Lempar bola', 36000), r('r-pinbal', 'mesin', 'Pinbal', 42000), r('r-palu', 'mesin', 'Palu jamur', 50000), r('r-gubrak', 'mesin', 'Gubrak mini', 75000),
    r('l-lantai', 'lampu', 'Lampu lantai', 6000), r('l-bohlam', 'lampu', 'Untai bohlam', 8000, 1), r('l-bintang', 'lampu', 'Neon bintang', 9000, 1), r('l-lava', 'lampu', 'Lampu lava', 10000),
    r('l-lampion', 'lampu', 'Lampion', 11000, 1), r('l-kucing', 'lampu', 'Neon Oyen', 14000, 1), r('l-disko', 'lampu', 'Bola disko', 15000),
    r('d-poster', 'hiasan', 'Poster ombak', 4000, 1), r('d-tanaman', 'hiasan', 'Tanaman', 5000), r('d-jam', 'hiasan', 'Jam dinding', 7000, 1), r('d-sofa', 'hiasan', 'Sofa', 9000),
    r('d-kulkas', 'hiasan', 'Kulkas es teh', 13000), r('d-kado', 'hiasan', 'Tumpukan kado', 16000), r('d-akuarium', 'hiasan', 'Akuarium', 20000), r('d-patung', 'hiasan', 'Patung Oyen', 60000)
  ];
  F.ROOMKINDS = [{ id: 'mesin', name: 'Mesin' }, { id: 'lampu', name: 'Lampu' }, { id: 'hiasan', name: 'Hiasan' }];
  F.item = id => F.ROOM.find(q => q.id === id);
  F.spots = wall => Array.from({ length: wall ? 8 : 20 }, (_, i) => (wall ? 100 + i : i));
  // new things go to the first free place, from the back row to the front, the middle first
  const ORDER = [1, 2, 0, 3].flatMap((c, i, a) => (i ? [] : [0, 1, 2, 3, 4].flatMap(row => a.map(q => row * 4 + q))));
  F.freeSpots = (S, wall) => { const used = new Set(Object.values(S.arcade.put).map(q => q[0])); return (wall ? [101, 102, 100, 103, 105, 106, 104, 107] : ORDER).filter(n => !used.has(n)); };
  F.place = (S, id, spot) => { const it = F.item(id), old = S.arcade.put[id], free = F.freeSpots(S, it.wall); if (spot === undefined) spot = free[0]; if (!free.includes(spot)) return false; S.arcade.put[id] = [spot, old ? old[1] : 0]; return true; };
  F.nudge = (S, id) => { const it = F.item(id), at = S.arcade.put[id][0], free = F.freeSpots(S, it.wall).sort((a, b) => a - b); if (!free.length) return false; return F.place(S, id, free.find(n => n > at) || free[0]); };
  F.turn = (S, id) => { const q = S.arcade.put[id]; q[1] = (q[1] + 1) % 4; };

  /* ---------- a save from any version, made whole ---------- */
  F.fresh = { up: { nilai: 0, modal: 0, tumbuh: 0, runtun: 0 }, stars: 0, show: null, arcade: { own: [], put: {} } };
  const WEAR = { topi: 'hat', bulu: 'coat', cakar: 'paw', suasana: 'room' };
  const BASE = { hat: null, coat: 'b-oren', paw: 'c-cakar', room: 's-neon' };
  F.WEAR = WEAR; F.TOYS = 6;                         // toys that fit beside the cat
  F.owns = (S, id) => S.own.includes(id) || (F.prize(id) || {}).cost === 0;
  F.toys = S => { const mine = S.own.filter(k => (F.prize(k) || {}).kind === 'boneka'); return (Array.isArray(S.show) ? S.show.filter(k => mine.includes(k)) : mine).slice(0, F.TOYS); };
  F.toggleToy = (S, id) => { let now = F.toys(S); if (now.includes(id)) now = now.filter(k => k !== id); else now = [...now, id].slice(-F.TOYS); S.show = now; return now.includes(id); };
  F.tidy = S => {
    const up = S.up && typeof S.up === 'object' ? S.up : {}; S.up = {}; for (const u of F.UPS) S.up[u.id] = int(up[u.id], u.max || 500);
    S.stars = int(S.stars, 1000); S.own = [...new Set(S.own)];
    for (const k in WEAR) { const slot = WEAR[k], p = S[slot] && F.prize(S[slot]); if (!p || p.kind !== k || !F.owns(S, p.id)) S[slot] = BASE[slot]; }
    const A = S.arcade && typeof S.arcade === 'object' ? S.arcade : {}, own = [...new Set(Array.isArray(A.own) ? A.own : [])].filter(F.item), put = {}, used = new Set();
    for (const id of own) { const q = A.put && A.put[id]; if (Array.isArray(q) && F.spots(F.item(id).wall).includes(q[0]) && !used.has(q[0])) { used.add(q[0]); put[id] = [q[0], int(q[1]) % 4]; } }
    S.arcade = { own, put }; return S;
  };
  /* ---------- moving a save to another place where the game runs: one line of text ---------- */
  const MOVES = ['tickets', 'own', 'hat', 'coat', 'paw', 'room', 'best', 'level', 'jack', 'up', 'stars', 'show', 'arcade', 'rounds'];   // not the sound settings, nor the mark a wipe leaves
  const sum = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return ('000000' + (h >>> 0).toString(36)).slice(-6); };
  F.pack = S => { const d = {}; for (const k of MOVES) d[k] = S[k]; const t = btoa(JSON.stringify(d)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return 'GUBRAK1.' + t + '.' + sum(t); };
  F.unpack = text => { // the save in the code, or null; spaces, line breaks and words around it do no harm
    const m = /GUBRAK1\.([\w-]+)\.([0-9a-z]{6})/.exec(String(text).replace(/\s+/g, '')); if (!m || sum(m[1]) !== m[2]) return null;
    try { const d = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))), o = {}; if (!d || typeof d !== 'object') return null; for (const k of MOVES) if (k in d) o[k] = d[k]; return o; } catch (e) { return null; }
  };
  F.sum = l => l.reduce((a, p) => a + p.cost, 0);
})();

;
/* The table, the ticket rolls and the arm as real rigid bodies. No drawing here, so the same file
   runs in the tests. Results come only from the press and the physics.

   cannon-es integrates the bodies and solves the contacts. The contacts themselves are worked out here,
   because every shape is simple: round rolls, a round table, a wall with one hole in it, and one paddle.
   Containment: fence() has the last word every tick. A roll can cross the edge only between the hole's posts.
   While a roll's middle is over the table it slides and spins flat; past the lip it is a free 3D body
   that tips and falls. Rolls that nothing pushes are "frozen": they ride the table exactly and cost nothing. */
(function () {
  const G = globalThis.G, T = G.T, ARM = G.ARM, C = globalThis.CANNON;
  const V = C.Vec3, TAU = Math.PI * 2, wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;

  class Sim {
    constructor(opts) {
      this.rand = (opts && opts.rand) || Math.random;
      this.on = () => {};
      this.ramp = 1.2; this.time = 0; this.angle = 0; this.omega = 0; this.omegaTarget = 0;
      this.pieces = []; this.nextId = 1; this.busy = 0; this.falling = 0;
      const w = (this.world = new C.World({ gravity: new V(0, -11.5, 0) }));
      w.broadphase = new C.NaiveBroadphase(); w.broadphase.collisionPairs = (_, a, b) => { a.length = b.length = 0; };
      w.solver.iterations = 12; w.solver.tolerance = 0.0005; w.allowSleep = false;
      const shell = type => { const b = new C.Body({ mass: 0, type }); b.addShape(new C.Sphere(0.01)); w.addBody(b); return b; };
      this.table = shell(C.Body.KINEMATIC); this.shell = shell(C.Body.STATIC); this.foot = shell(C.Body.KINEMATIC);
      const mat = (friction, restitution) => ({ friction, restitution, contactEquationStiffness: 5e7, contactEquationRelaxation: 4, frictionEquationStiffness: 5e7, frictionEquationRelaxation: 4 });
      // friction is shared out over the points a roll stands on, see stand()
      this.cm = { stand: mat(T.grip, 0.02), rolls: mat(0.12, 0.08), guard: mat(0.03, 0.1), foot: mat(ARM.stick, 0), slide: mat(0.04, 0.12), tray: mat(0.25, 0.08) };
      const np = w.narrowphase; np.getContacts = (p1, p2, world, result, old, fr, frPool) => {
        np.contactPointPool = old; np.frictionEquationPool = frPool; np.result = result; np.frictionResult = fr; this.loud = 0; this.contacts(np);
      };
      this.buildArm();
      this.pt = Array.from({ length: 12 }, () => new V()); this.v = new V(); this.up = new V();
      this.arm = { state: 'rest', t: 0, th: 0, half: ARM.half, slow: 1, quick: 1, lift: 0, touched: 0 };
      this.placeFoot(0, 0);
    }

    /* ---------- the arm ---------- */
    buildArm() {
      this.hx = Math.sin(ARM.hinge) * ARM.hingeR; this.hz = Math.cos(ARM.hinge) * ARM.hingeR; this.thMax = ARM.sweep; this.side = ARM.hinge < 0 ? 1 : -1;
      this.len = Math.hypot(this.hx, ARM.end - this.hz); this.d1 = Math.atan2(-this.hx, ARM.end - this.hz);
      const c = T.hole + T.post; this.px = c; this.pz = Math.sqrt((T.wall + T.post) ** 2 - c * c); this.pa = Math.atan2(this.px, this.pz); // the hole's two posts
    }
    dir(th) { return this.d1 + this.side * (this.thMax - th); }                      // which way the arm points
    footXZ(th) { const d = this.dir(th); return [this.hx + Math.sin(d) * this.len, this.hz + Math.cos(d) * this.len]; }
    share(t) { const T0 = ARM.time * this.arm.slow, e = 0.12; const u = G.clamp(t / T0, 0, 1); return u < e ? u * u / (2 * e) / (1 - e / 2) : (u - e / 2) / (1 - e / 2); }
    timeOf(s) { const T0 = ARM.time * (this.arm ? this.arm.slow : 1), e = 0.12, k = s * (1 - e / 2); return T0 * (k < e / 2 ? Math.sqrt(2 * e * k) : k + e / 2); }
    // when and where the paw, on its way out to the hole, meets a roll whose middle is at radius r
    meet(r, rad) {
      const N = 200, gap = (rad || 0.22) + 0.05; let best = null;
      for (let i = N; i >= N * 0.6; i--) {
        const th = this.thMax * i / N, q = this.footXZ(th), d = this.dir(th), x = q[0] - this.side * Math.cos(d) * gap, z = q[1] + this.side * Math.sin(d) * gap, R = Math.hypot(x, z);
        if (best && R > best.R) break; best = { t: this.timeOf(i / N), a: Math.atan2(x, z), R }; if (R <= r) break;
      }
      return best;
    }
    // how early (+) or late (-) a press right now is for piece p, in seconds
    early(p) {
      const r = Math.hypot(p.body.position.x, p.body.position.z), m = this.meet(r, p.rad), w = this.omega || -0.001;
      return wrap(m.a - (Math.atan2(p.body.position.x, p.body.position.z) + w * m.t)) / w + ARM.late;
    }
    // seconds until the best moment to press for piece p
    wait(p) { const w = Math.abs(this.omega) || 0.001, e = this.early(p); return e < -0.03 ? e + TAU / w : e; }

    setArm(wide, slow, quick) { this.arm.half = wide ? ARM.wide : ARM.half; this.arm.quick = quick || 1; this.arm.slow = (slow ? ARM.slowAfterWin : 1) * this.arm.quick; this.cm.stand.friction = T.grip / (this.arm.quick * this.arm.quick); }   // a faster table is a rougher one, or rolls would slide to the hole by themselves
    placeFoot(th, w, lift) {
      const f = this.foot, a = this.arm, q = this.footXZ(th), d = this.dir(th); a.th = th; a.lift = lift || 0;
      f.position.set(q[0], 0.17, q[1]); a.lx = Math.sin(d); a.lz = Math.cos(d); a.nx = -this.side * a.lz; a.nz = this.side * a.lx;   // l = along the arm, n = the way it swings
      f.angularVelocity.set(0, -this.side * w, 0); f.velocity.set(a.nx * w * this.len, 0, a.nz * w * this.len); a.live = a.state === 'back' ? Math.hypot(q[0], q[1]) < T.wall - 0.12 : a.state !== 'rest';   // in its slot it touches nothing
    }
    swing() {
      if (this.arm.state !== 'rest') return false; if (this.stale) this.settlePoses();
      const a = this.arm; a.state = 'out'; a.t = 0; a.touched = 0;
      a.aim = this.pieces.filter(p => p.frozen && (p.value >= 300 || p.crown)).map(p => ({ p, dt: this.early(p) }));
      this.on('swing'); return true;
    }
    stepArm(dt) {
      const a = this.arm; if (a.state === 'rest') return; a.t += dt;
      if (a.state === 'out') {
        const th = this.thMax * this.share(a.t); this.placeFoot(a.th, (th - a.th) / dt); a.next = th;
        if (a.t >= ARM.time * a.slow) { a.state = 'hold'; a.t = 0; this.on('stretched'); }
      } else if (a.state === 'hold') { this.placeFoot(this.thMax, 0); a.next = this.thMax; if (a.t > ARM.hold) { a.state = 'back'; a.t = 0; } }
      else {
        const u = G.clamp(a.t / (ARM.back * a.quick), 0, 1), th = this.thMax * (1 - u * u * (3 - 2 * u)); this.placeFoot(a.th, (th - a.th) / dt); a.next = th;
        if (u >= 1) { a.state = 'rest'; this.placeFoot(0, 0); a.next = 0; this.on('ready'); }
      }
    }

    /* ---------- pieces ---------- */
    add(kind, r, a, extra) { // a = angle on the turning table
      const K = G.PIECES[kind], rad = K.rad, hy = K.hy;
      const b = new C.Body({ mass: K.mass, linearDamping: 0.02, angularDamping: 0.08 }); b.addShape(new C.Sphere(0.01));
      b.updateMassProperties = function () { // a solid drum, not the stand-in ball
        const m = this.type === C.Body.DYNAMIC ? this.mass : 0; this.invMass = m ? 1 / m : 0;
        const ix = m * (3 * rad * rad + 4 * hy * hy) / 12, iy = m * rad * rad / 2;
        this.inertia.set(ix, iy, ix); this.invInertia.set(ix ? 1 / ix : 0, iy ? 1 / iy : 0, ix ? 1 / ix : 0); this.updateInertiaWorld(true);
      };
      const p = Object.assign({ id: this.nextId++, kind: String(kind), value: +kind || 0, power: null, rad, hy, mass: K.mass, body: b, frozen: true, won: false, gone: 0, quiet: 0, lp: new V(Math.sin(a) * r, hy, Math.cos(a) * r), lq: new C.Quaternion() }, extra);
      p.lq.setFromAxisAngle(V.UNIT_Y, this.rand() * TAU); b.piece = p;
      this.pieces.push(p); this.world.addBody(b); this.setFrozen(p, true); this.ride(p); return p;
    }
    remove(p) { this.world.removeBody(p.body); const i = this.pieces.indexOf(p); if (i >= 0) this.pieces.splice(i, 1); this.on('remove', p); }
    clear() { while (this.pieces.length) this.remove(this.pieces[this.pieces.length - 1]); }
    // is there room for a piece of radius rad at (r, a) on the table?
    room(r, a, rad, gap) {
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      for (const p of this.pieces) { if (p.won) continue; let px = p.lp.x, pz = p.lp.z; if (!p.frozen) { const c = Math.cos(-this.angle), s = Math.sin(-this.angle), q = p.body.position; px = q.x * c + q.z * s; pz = -q.x * s + q.z * c; } if (Math.hypot(px - x, pz - z) < p.rad + rad + gap) return false; }
      return true;
    }
    setFrozen(p, on) {
      const b = p.body; p.frozen = on; b.type = on ? C.Body.KINEMATIC : C.Body.DYNAMIC; b.mass = on ? 0 : p.mass; b.updateMassProperties();
      if (!on) { b.velocity.set(this.omega * b.position.z, 0, -this.omega * b.position.x); b.angularVelocity.set(0, this.omega, 0); p.quiet = 0; this.busy++; this.setFlat(p, true); }
    }
    setFlat(p, on) { const b = p.body, k = on ? 0 : 1; p.flat = on; b.linearFactor.set(1, k, 1); b.angularFactor.set(k, 1, k); if (on) { b.position.y = p.hy; b.velocity.y = 0; b.angularVelocity.x = b.angularVelocity.z = 0; const e = 2 * Math.atan2(b.quaternion.y, b.quaternion.w); b.quaternion.setFromAxisAngle(V.UNIT_Y, e); } }
    // rubbing of a flat roll on the turning table: exact dry friction
    rub(p, dt) {
      const b = p.body, vx = b.velocity.x - this.omega * b.position.z, vz = b.velocity.z + this.omega * b.position.x, v = Math.hypot(vx, vz), dv = this.cm.stand.friction * 11.5 * dt, f = v > dv ? dv / v : 1;
      b.velocity.x -= vx * f; b.velocity.z -= vz * f;
      const w = b.angularVelocity.y - this.omega, dw = dv * 1.3 / p.rad; b.angularVelocity.y -= Math.abs(w) > dw ? Math.sign(w) * dw : w;
    }
    ride(p) {
      const b = p.body, c = Math.cos(this.angle), s = Math.sin(this.angle);
      b.position.set(p.lp.x * c + p.lp.z * s, p.lp.y, -p.lp.x * s + p.lp.z * c);
      this._q = this._q || new C.Quaternion(); this._q.setFromAxisAngle(V.UNIT_Y, this.angle); this._q.mult(p.lq, b.quaternion);
      b.velocity.set(this.omega * b.position.z, 0, -this.omega * b.position.x); b.angularVelocity.set(0, this.omega, 0);
    }
    freeze(p) {
      const b = p.body, c = Math.cos(-this.angle), s = Math.sin(-this.angle);
      p.lp.set(b.position.x * c + b.position.z * s, p.hy, -b.position.x * s + b.position.z * c);
      const e = 2 * Math.atan2(b.quaternion.y, b.quaternion.w); p.lq.setFromAxisAngle(V.UNIT_Y, e - this.angle); this.setFrozen(p, true);
    }
    settlePoses() { for (const p of this.pieces) if (p.frozen) this.ride(p); this.stale = false; }

    /* ---------- contacts ---------- */
    // c = point, n = outward normal of the thing that is hit, d = how deep
    touch(np, a, on, cm, cx, cy, cz, nx, ny, nz, d) {
      np.currentContactMaterial = cm; const e = np.createContactEquation(a, on, a.shapes[0], on.shapes[0]);
      e.ni.set(-nx, -ny, -nz); e.ri.set(cx - a.position.x, cy - a.position.y, cz - a.position.z);
      e.rj.set(cx + nx * d - on.position.x, cy + ny * d - on.position.y, cz + nz * d - on.position.z);
      np.result.push(e); np.createFrictionEquationsFromContact(e, np.frictionResult);
      const v = Math.abs(e.getImpactVelocityAlongNormal()); if (v > this.loud) { this.loud = v; this.at = a.position; } return v;
    }
    // the wall nearest to a roll: how deep it is in, and the way back (n)
    wall(x, z, rad) {
      const r = Math.hypot(x, z) || 1e-6, w = this.hit = this.hit || { d: 0, nx: 0, nz: 0 };
      if (Math.abs(Math.atan2(x, z)) >= this.pa) { w.d = r + rad - T.wall; w.nx = -x / r; w.nz = -z / r; return w; }
      if (z < this.pz) { const s = x < 0 ? -1 : 1, dx = x - s * this.px, dz = z - this.pz, L = Math.hypot(dx, dz) || 1e-6; w.d = rad + T.post - L; w.nx = dx / L; w.nz = dz / L; return w; }
      w.d = Math.abs(x) + rad - T.hole; w.nx = x < 0 ? 1 : -1; w.nz = 0; return w;     // between the posts
    }
    // the last word on where a roll may be
    fence(p) {
      const b = p.body, o = b.position, v = b.velocity;
      const out = (nx, nz, d) => { o.x += nx * d; o.z += nz * d; const s = v.x * nx + v.z * nz; if (s < 0) { v.x -= nx * s; v.z -= nz * s; } };
      if (p.flat) { for (let k = 0; k < 2; k++) { const w = this.wall(o.x, o.z, p.rad); if (w.d > 0.004) out(w.nx, w.nz, w.d - 0.004); } return; }
      const side = p.won ? T.chuteX - p.rad * 0.95 : T.hole - p.rad; if (Math.abs(o.x) > side) { const s = Math.sign(o.x); o.x = s * Math.max(0, side); if (v.x * s > 0) v.x *= -0.1; }
      if (!p.won) { const r = Math.hypot(o.x, o.z), k = T.tableR - 0.02; if (r < k) out(o.x / r, o.z / r, k - r); }   // once over the lip it is on its way in
      if (o.y > p.hy) { o.y = p.hy; if (v.y > 0) v.y = 0; } if (o.z > 4.5) { o.z = 4.5; if (v.z > 0) v.z = 0; }
      if (p.won && o.z < T.tableR + 0.05 && o.y < -0.1) { o.z = T.tableR + 0.05; if (v.z < 0) v.z = 0; } if (o.y < -2.2) { o.y = -1.7; v.y = 0; }
    }
    contacts(np) {
      const R = T.tableR, H = T.hubR, a = this.arm, cm = this.cm, list = this.pieces, n = list.length;
      const cosT = Math.cos(0.62), sinT = Math.sin(0.62);
      for (let i = 0; i < n; i++) {
        const p = list[i]; if (p.frozen) continue; const b = p.body, o = b.position, r = Math.hypot(o.x, o.z);
        b.quaternion.vmult(V.UNIT_Y, this.up); const upright = p.flat || (this.up.y > 0.9 && !p.won && o.y > p.hy - 0.12);
        // against other rolls
        for (let j = 0; j < n; j++) {
          const q = list[j]; if (q === p || (!q.frozen && j < i)) continue; const s = q.body.position, dx = o.x - s.x, dz = o.z - s.z, dy = o.y - s.y, sum = p.rad + q.rad;
          if (Math.abs(dx) > sum || Math.abs(dz) > sum || Math.abs(dy) > 0.5) continue;
          const flat = upright && !q.won && Math.abs(dy) < p.hy + q.hy;
          const L = flat ? Math.hypot(dx, dz) : Math.sqrt(dx * dx + dy * dy + dz * dz), min = flat ? sum : (p.rad + p.hy + q.rad + q.hy) / 2; if (L >= min || L < 1e-5) continue;
          const nx = dx / L, ny = flat ? 0 : dy / L, nz = dz / L;
          if (q.frozen) { this.toWake.push(q); }
          this.touch(np, b, q.body, cm.rolls, s.x + nx * q.rad - nx * (min - L), flat ? Math.min(o.y, s.y) : o.y, s.z + nz * q.rad - nz * (min - L), nx, ny, nz, min - L);
        }
        // standing on the table, or hanging over its lip
        if (!p.flat && o.y < 0.45 && o.y > -0.4 && r < R + p.rad + 0.05) {
          const edge = r > R - p.rad - 0.06, k = edge ? 12 : 4; let on = 0;
          for (let i2 = 0; i2 < k; i2++) { const w = i2 / k * TAU; this.v.set(Math.cos(w) * p.rad * (edge ? 1 : 0.8), -p.hy, Math.sin(w) * p.rad * (edge ? 1 : 0.8)); b.quaternion.vmult(this.v, this.pt[i2]); this.pt[i2].vadd(o, this.pt[i2]); const c = this.pt[i2]; c.in = Math.hypot(c.x, c.z) < R; if (c.in && c.y < 0.006 && c.y > -0.2) on++; }
          const mat = this.share_ = this.share_ || Object.assign({}, cm.stand); mat.friction = cm.stand.friction / Math.max(1, on);
          for (let i2 = 0; i2 < k; i2++) {
            const c = this.pt[i2]; if (c.in && c.y < 0.006 && c.y > -0.2) this.touch(np, b, this.table, mat, c.x, c.y, c.z, 0, 1, 0, -c.y);
            else if (edge) { // where the bottom edge crosses the lip
              const e = this.pt[(i2 + 1) % k]; if (e.in === undefined || c.in === (Math.hypot(e.x, e.z) < R)) continue; const rc = Math.hypot(c.x, c.z), re = Math.hypot(e.x, e.z), f = (R - rc) / (re - rc), y = c.y + (e.y - c.y) * f;
              if (y < 0.004 && y > -0.15) this.touch(np, b, this.table, mat, c.x + (e.x - c.x) * f, y, c.z + (e.z - c.z) * f, 0, 1, 0, -y);
            }
          }
        }
        if (o.y > -0.1) {
          // middle post
          if (r < H + p.rad) this.touch(np, b, this.shell, cm.guard, o.x / r * H, o.y, o.z / r * H, o.x / r, 0, o.z / r, H + p.rad - r);
          // the wall and the hole's posts
if (p.flat) { const w = this.wall(o.x, o.z, p.rad); if (w.d > 0) this.touch(np, b, this.shell, cm.guard, o.x - w.nx * p.rad, o.y, o.z - w.nz * p.rad, w.nx, 0, w.nz, Math.min(0.08, w.d)); }
          // paddle: two short bars meeting in a shallow cup
          if (a.live && o.y < 0.6) { const h = this.paddle(p); if (h) this.touch(np, b, this.foot, cm.foot, h.x, Math.min(0.13, o.y), h.z, h.nx, 0, h.nz, h.d); }
        } else {
          // down the chute: treat the drum as eight corners
          for (let k = 0; k < 8; k++) {
            this.v.set((k & 1 ? 1 : -1) * p.rad * 0.75, (k & 4 ? 1 : -1) * p.hy, (k & 2 ? 1 : -1) * p.rad * 0.75); b.quaternion.vmult(this.v, this.v); const x = this.v.x + o.x, y = this.v.y + o.y, z = this.v.z + o.z;
            if (z > 2.1 && z < 3.85) { const d = -((y + 1.25) * cosT + (z - 3) * sinT); if (d > 0 && d < 0.6) this.touch(np, b, this.shell, cm.slide, x, y, z, 0, cosT, sinT, d); }
            if (z > 3.5 && y < -1.86 && y > -2.7) this.touch(np, b, this.shell, cm.tray, x, y, z, 0, 1, 0, -1.86 - y);
            if (z > 4.72 && z < 5.7) this.touch(np, b, this.shell, cm.slide, x, y, z, 0, 0, -1, z - 4.72);
            if (Math.abs(x) > T.chuteX && Math.abs(x) < T.chuteX + 1) this.touch(np, b, this.shell, cm.slide, x, y, z, -Math.sign(x), 0, 0, Math.min(0.1, Math.abs(x) - T.chuteX));
            if (z < R && Math.hypot(x, z) < R - 0.02 && y < -0.3) { const q = Math.hypot(x, z) || 1; this.touch(np, b, this.shell, cm.slide, x, y, z, x / q, 0, z / q, Math.min(0.08, R - q)); }
          }
        }
      }
    }
    // nearest point of the paddle to a roll
    paddle(p) {
      const a = this.arm, f = this.foot.position, o = p.body.position, th = 0.05, dx = o.x - f.x, dz = o.z - f.z;
      const u = dx * a.lx + dz * a.lz, v = dx * a.nx + dz * a.nz, h = a.half, cup = ARM.cup * (h / ARM.half);
      if (Math.abs(u) > h + p.rad + th || Math.abs(v) > p.rad + th + cup) return null;
      const s = u < 0 ? -1 : 1, L2 = h * h + cup * cup, k = G.clamp((u * s * h + v * cup) / L2, 0, 1), pu = s * h * k, pv = cup * k;
      let eu = u - pu, ev = v - pv; const L = Math.hypot(eu, ev), d = p.rad + th - L; if (d <= 0 || L < 1e-6) return null; eu /= L; ev /= L;
      const nx = a.lx * eu + a.nx * ev, nz = a.lz * eu + a.nz * ev;
      return { x: o.x - nx * p.rad, z: o.z - nz * p.rad, nx, nz, d: Math.min(d, 0.05) };
    }

    /* ---------- petasan ---------- */
    blast(x, z, power, radius) {
      if (this.stale) this.settlePoses();
      for (const p of this.pieces) {
        if (p.won) continue; const dx = p.body.position.x - x, dz = p.body.position.z - z, L = Math.hypot(dx, dz) || 0.01; if (L > radius) continue;
        if (p.frozen) this.setFrozen(p, false); const f = power * (1 - L / radius); p.body.velocity.x += dx / L * f; p.body.velocity.z += dz / L * f;
      }
    }

    /* ---------- one tick ---------- */
    step() {
      const dt = T.dt; this.time += dt;
      this.omega += G.clamp(this.omegaTarget - this.omega, -this.ramp * dt, this.ramp * dt); this.table.angularVelocity.set(0, this.omega, 0);
      if (this.arm.state === 'rest' && !this.busy && !this.falling) { this.angle += this.omega * dt; this.stale = true; this.watchRim(); return; }
      if (this.stale) this.settlePoses();
      this.stepArm(dt); this.toWake = [];
      if (this.arm.live) for (const p of this.pieces) if (p.frozen && this.paddle(p)) { this.setFrozen(p, false); if (!this.arm.touched++) this.on('hit', p); }
      for (const p of this.pieces) if (!p.frozen && p.flat) this.rub(p, dt);
      this.world.step(dt);
      for (const p of this.toWake) if (p.frozen) this.setFrozen(p, false);
      if (this.arm.next !== undefined && this.arm.state !== 'rest') { this.arm.th = this.arm.next; const q = this.footXZ(this.arm.th); this.foot.position.set(q[0], 0.17, q[1]); }
      this.angle += this.omega * dt; this.table.position.set(0, 0, 0); this.shell.position.set(0, 0, 0);
      for (const p of this.pieces) if (p.frozen) this.ride(p);
      if (this.loud > 0.45) this.on('knock', { speed: this.loud, x: this.at.x, y: this.at.y, z: this.at.z });
      this.watchRim(); this.sweep(dt);
    }
    // a riding roll that pokes into the hole must meet its posts for real
    watchRim() {
      const c = Math.cos(this.angle), s = Math.sin(this.angle);
      for (const p of this.pieces) { if (!p.frozen) continue; const r = Math.hypot(p.lp.x, p.lp.z); if (r + p.rad < T.wall) continue; const x = p.lp.x * c + p.lp.z * s, z = -p.lp.x * s + p.lp.z * c; if (this.wall(x, z, p.rad).d > 0.004) { if (this.stale) this.settlePoses(); this.setFrozen(p, false); } }
    }
    sweep(dt) {
      let busy = 0, falling = 0;
      for (let i = this.pieces.length - 1; i >= 0; i--) {
        const p = this.pieces[i]; if (p.frozen) continue; this.fence(p); const b = p.body, r = Math.hypot(b.position.x, b.position.z);
        if (!p.won && !p.flat && (b.position.y < -0.3 || b.position.z > T.tableR + 0.4)) { /* through the hole */ p.won = true; p.gone = 0; this.on('won', p); }
        if (!p.won && (r > 4.5 || b.position.y > 3)) { this.on('lost', p); this.remove(p); continue; }
        if (p.won) { p.gone += dt; falling++; if (p.gone > 1.9 || b.position.y < -4) this.remove(p); continue; }
        b.quaternion.vmult(V.UNIT_Y, this.up);
        if (p.flat && r > T.tableR - 0.01) { this.setFlat(p, false); p.exit = b.position.x; this.on('drop', p); }
        else if (!p.flat) { // past the lip there is no way back: keep it leaning outward until it drops
          const v = b.velocity, out = (v.x * b.position.x + v.z * b.position.z) / r, add = 0.45 - out; if (add > 0) { v.x += b.position.x / r * add; v.z += b.position.z / r * add; }
        }
        const vx = b.velocity.x - this.omega * b.position.z, vz = b.velocity.z + this.omega * b.position.x, w = b.angularVelocity;
        if (vx * vx + vz * vz + b.velocity.y * b.velocity.y < 0.006 && p.flat && !(r + p.rad > T.wall + 0.004) && r < T.tableR - 0.01) p.quiet += dt; else p.quiet = 0;
        if (p.quiet > 0.1) this.freeze(p); else busy++;
      }
      this.busy = busy; this.falling = falling;
    }
  }
  Sim.wrap = wrap;
  G.Sim = Sim;
})();

;
/* One sitting at the machine: a table of rolls, some free credits, one sweep per credit. No drawing here. */
(function () {
  const G = globalThis.G, T = G.T, TAU = Math.PI * 2;

  class Round {
    constructor(sim, opts) {
      opts = opts || {}; this.sim = sim; this.rand = opts.rand || Math.random; this.on = opts.on || (() => {}); this.demo = !!opts.demo; this.duel = !!opts.duel; this.hold = this.duel;   // a duel: no credits, the clock ends it; hold = the countdown still runs
      this.level = opts.level || 1; this.perks = opts.perks || { boost: 1, jack: G.JACKPOT, grow: 1, streak: G.STREAK }; this.jack = Math.max(this.perks.jack, +opts.jack || 0);   // perks: what the player's upgrades and stars add to a win
      sim.on = (e, d) => this.hear(e, d);
      this.owed = []; this.fuses = []; this.bag = []; this.reset();
      if (opts.fresh !== false) { this.clearing = true; sim.clear(); this.clearing = false; this.lay(); if (this.duel) this.addBolt(); }
      sim.omega = sim.omegaTarget = this.rules.speeds[0]; this.wearCrown();
    }
    reset() { // a new set of credits; the table stays as it lies
      this.left = this.duel ? Infinity : G.CREDITS; this.stuck = 0; this.used = 0; this.won = 0; this.rolls = 0; this.best = 0; this.big = 0; this.cactus = 0;
      this.power = { raksasa: 0, pelan: 0, dobel: 0 }; this.slowNext = false; this.open = null; this.over = false;
      this.streak = 0; this.changing = ''; this.phase = 0; this.next = 0; this.warn = 0; this.turning = true; this.sim.ramp = 4; // back to the table's first speed
      this.prank = null; this.loose = false; this.store = []; this.slaps = 0; this.guests = []; this.rush = null; this.fast = false; this.away = this.looted = this.blind = 0; this.wore = null; this.foeSwings = this.from = 0; this.boltT = 0; this.plan('slap'); this.plan('crown');
    }
    resume(from) { // go on where an updated page left off
      this.left = from.left; this.used = from.used; this.won = from.won; this.streak = from.streak || 0;
      const L = this.rules; if (L.every) { this.phase = Math.floor(this.used / L.every) % L.speeds.length; this.sim.omega = L.speeds[this.phase]; } this.plan('slap'); this.plan('crown'); this.ready();
    }
    get rules() { return G.LEVELS[this.level - 1]; }
    get mult() { const q = this.perks.streak; return q[Math.min(this.streak, q.length - 1)]; }            // what the next win pays
    get ready4tap() { return !this.over && !this.demo && !this.hold && !this.stuck && this.left > 0 && !this.warn && !this.turning && !this.prank && this.sim.arm.state === 'rest' && !((this.loose || this.open && this.open.t < 5) && this.tipping); }
    get pace() { return this.rules.speeds[this.phase] * (this.fast ? G.DUEL.rush : 1); }
    get quick() { return G.clamp(G.TABLE.speed / Math.abs(this.pace) * -1, 0.5, 1); }      // a faster table comes with an equally faster arm
    get tipping() { return this.sim.pieces.some(p => !p.frozen && !p.flat && !p.won); }                    // a roll going over the edge right now
    get toChange() { // presses until the table changes, 0 = after this one or right now, -1 = never
      const e = this.rules.every, n = this.used % e; if (!e || this.left <= 0) return -1; return !n && this.used && (this.warn || this.changing || this.open && !this.open.settled) ? 0 : e - n;
    }
    get coming() { const L = this.rules, a = L.speeds[this.phase], b = L.speeds[(this.phase + 1) % L.speeds.length]; return a * b < 0 ? 'balik' : Math.abs(b) > Math.abs(a) ? 'cepat' : 'lambat'; }

    /* ---------- the table ---------- */
    nextPower() {
      if (!this.bag.length) { this.bag = Object.keys(G.POWERS).filter(k => !this.duel || k !== 'ayunan'); for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } }
      return this.bag.pop();
    }
    put(kind, back, extra) { const tries = 400; // on a free spot; back = only on the far side of the table
      const K = G.PIECES[kind], lo = K.near || T.hubR + K.rad + 0.05, hi = K.far || T.tableR - K.rad - 0.06, s = this.sim;
      for (let n = 0; n < tries; n++) {
        const r = Math.sqrt(lo * lo + this.rand() * (hi * hi - lo * lo)), w = back ? Math.PI + (this.rand() - 0.5) * 2.4 : this.rand() * TAU, a = w - s.angle;
        if (s.room(r, a, K.rad, n < tries * 0.6 ? G.GAP : n < tries * 0.9 ? 0.05 : 0.006)) return s.add(kind, r, a, extra ? extra : kind === 'hadiah' ? { power: this.nextPower() } : { look: Math.floor(this.rand() * 3) });
      }
      return null;
    }
    lay() { // a full table: scatter everything, then nudge overlapping drums apart until all fit
      const all = [], s = this.sim;
      for (const k of [500, 300, 'hadiah', 'kaktus', 150]) for (let i = 0; i < ((this.rules.n || {})[k] || G.PIECES[k].n); i++) {
        const rad = G.PIECES[k].rad, lo = G.PIECES[k].near || T.hubR + rad + 0.05, hi = G.PIECES[k].far || T.tableR - rad - 0.05, r = Math.sqrt(lo * lo + this.rand() * (hi * hi - lo * lo)), a = this.rand() * TAU;
        all.push({ k, rad, lo, hi, x: Math.sin(a) * r, z: Math.cos(a) * r });
      }
      for (let n = 0, clash = true; n < 600 && clash; n++) {
        clash = false;
        for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) {
          const p = all[i], q = all[j], dx = p.x - q.x, dz = p.z - q.z, L = Math.hypot(dx, dz) || 0.001, d = p.rad + q.rad + G.GAP - L; if (d <= 0) continue;
          if (d > 0.01) clash = true; const k = d * 0.52 / L; p.x += dx * k; p.z += dz * k; q.x -= dx * k; q.z -= dz * k;
        }
        for (const p of all) { const r = Math.hypot(p.x, p.z) || 0.001, w = G.clamp(r, p.lo, p.hi) / r; p.x *= w; p.z *= w; }
      }
      for (const p of all) { const r = Math.hypot(p.x, p.z), a = Math.atan2(p.x, p.z) - s.angle; if (s.room(r, a, p.rad, -0.001)) s.add(p.k, r, a, p.k === 'hadiah' ? { power: this.nextPower() } : { look: Math.floor(this.rand() * 3) }); else this.owed.push({ kind: p.k, t: 1 }); }
    }

    /* ---------- the crown: whoever wears it is worth the jackpot, whatever its own number says ---------- */
    get crowned() { return this.sim.pieces.find(p => p.crown); }
    heads() { return this.sim.pieces.filter(p => p.value && p.frozen && !p.won && !p.crown && !p.loot && Math.hypot(p.lp.x, p.lp.z) <= G.SURPRISE.crown.far); }   // rolls that may wear it: any number, not near the rim
    wearCrown() { const on = this.heads(); if (this.crowned || !on.length) return; const to = on[Math.floor(this.rand() * on.length)]; to.crown = true; this.on('crown', { to }); }

    /* ---------- surprises ---------- */
    plan(kind) { const [a, b] = G.SURPRISE[kind].every; this.due = this.due || {}; this.due[kind] = this.used + a + Math.floor(this.rand() * (b - a + 1)); }
    surprise() { // after a press, before the next one can start
      for (const kind of ['crown', 'slap']) {
        if (this.used < this.due[kind]) continue;
        if (kind === 'crown') {
          const from = this.crowned, on = this.heads(); if (!from || !from.frozen || !on.length) continue;   // its roll is in the chute or still sliding: after the next press, then
          const to = on[Math.floor(this.rand() * on.length)]; from.crown = false; to.crown = true; this.on('crown', { from, to });
        }
        this.plan(kind); this.prank = { kind, t: 0, hit: false }; this.on('prank', kind); return;
      }
    }
    stepPrank() {
      const k = this.prank, s = this.sim, Q = G.SURPRISE[k.kind], wind = k.wind || Q.wind; k.t += T.dt;
      if (k.kind === 'crown') { if (k.t >= Q.time) this.prank = null; }
      else if (!k.hit) { if (k.t >= wind) { k.hit = true; if (this.open) this.close(); this.loose = true; const x = k.x === undefined ? Q.x : k.x; s.blast(x, Q.z, Q.push / Math.pow(this.quick, Q.spin), Q.reach); this.on('slap', { x, y: 0.1, z: Q.z }); } }
      else if (k.t >= wind + (this.slaps ? 0.13 : Q.rest)) { this.prank = null; if (this.slaps) this.slapAgain(); }
      if (!this.prank) this.on('calm');
    }

    /* ---------- a duel: what the other player's attacks do here ---------- */
    get idle() { return this.sim.arm.state === 'rest' && !(this.open && !this.open.settled) && !this.prank && !this.warn && !this.turning; }   // nothing on its way: only now may the table itself change
    charge(why) { // one more attack, if there is room for it. why: 'run' wins in a row, 'drop' several rolls in one swing, 'bolt' the lightning drum
      if (!this.duel) return; if (this.store.length >= G.DUEL.store) { this.on('full', why); return; }
      const all = Object.keys(G.ATTACKS), k = all[Math.floor(this.rand() * all.length)]; this.store.push(k); this.on('charge', { k, why });
    }
    struck(k) { // each starts over when it is already running, but two cacti may stand at once
      const D = G.DUEL; if (this.over || this.left <= 0) return;
      if (k === 't') this.slaps = D.slaps; else if (k === 'k') { if (this.guests.length > 1) { const g = this.guests.shift(); g.to = this.used + D.golds; this.guests.push(g); } else this.guests.push({ p: null, to: 0 }); } else if (k === 'n') this.rush = { to: this.fast ? this.used + D.swings : 0 };
      else if (k === 'm') { const c = this.crowned; if (c && !c.won) { c.crown = false; this.wore = c; } this.away = D.away; } else if (k === 'g') this.blind = D.blind;
    }
    slapAgain() { const n = G.DUEL.slaps - this.slaps--; this.prank = { kind: 'slap', t: 0, hit: false, wind: 0.42, x: [0.55, -0.55, 0][n % 3], foe: true }; }
    loot(amount) { // the crown we stole: a second one here for a few seconds, worth what it was worth over there
      this.unloot(); const on = this.heads(); if (!on.length || this.over || this.left <= 0) return false; const to = on[Math.floor(this.rand() * on.length)]; to.loot = amount; this.looted = G.DUEL.away; this.on('loot', to); return true;
    }
    unloot() { for (const p of this.sim.pieces) if (p.loot) p.loot = 0; this.looted = 0; }
    pot() { const D = G.DUEL, n = Math.floor(this.used / D.every) + Math.floor(this.foeSwings / D.every), v = G.JACKPOT + D.raise * (n - this.from); this.steps = n; if (v !== this.jack) { this.jack = v; this.on('jack', v); } }
    stepFoe() {
      const D = G.DUEL, s = this.sim, dt = T.dt;
      if (this.blind > 0) this.blind = Math.max(0, this.blind - dt);
      if (this.away > 0 && (this.away -= dt) <= 0) { this.away = 0; const w = this.wore; this.wore = null; if (!this.crowned && w && s.pieces.includes(w) && !w.won && !w.loot) { w.crown = true; this.on('crown', { to: w }); } else this.wearCrown(); this.on('back'); }
      if (this.looted > 0) this.looted = Math.max(0, this.looted - dt); else { const p = s.pieces.find(q => q.loot); if (p && !p.won && (p.frozen || p.flat)) { p.loot = 0; this.on('unloot'); } }   // one that is already going over the edge still counts
      if (this.boltT > 0) this.boltT -= dt;
      if (!this.idle) return;
      for (const g of this.guests) {
        if (g.wait > 0) g.wait -= dt; else if (!g.p && this.left > 0) { g.p = this.put('kaktus', true, { guest: true, gold: true }); if (g.p) { g.to = this.used + D.golds; this.on('guest', g.p); } else g.wait = 0.5; }
        else if (g.p && (g.p.won || !s.pieces.includes(g.p))) g.done = true; else if (g.p && this.used >= g.to && g.p.frozen) { g.done = true; this.on('unguest', g.p); s.remove(g.p); }
      }
      this.guests = this.guests.filter(g => !g.done);
      if (this.boltT <= 0 && this.left > 0 && !s.pieces.some(p => p.bolt) && !this.addBolt(true)) this.boltT = 0.5;
      if (this.rush && !this.fast) { this.fast = true; this.rush.to = this.used + D.swings; this.shift(); }
      else if (this.fast && (!this.rush || this.used >= this.rush.to)) { this.fast = false; this.rush = null; this.shift(); }
      else if (this.slaps && !this.tipping) this.slapAgain();
    }
    addBolt(back) { const p = this.put('hadiah', back, { power: 'petir', bolt: true }); if (p) this.on('newbolt', p); return p; }
    shift() { this.turning = true; this.sim.ramp = 4; this.ready(); }

    /* ---------- playing ---------- */
    ready() { this.sim.setArm(this.power.raksasa > 0, this.slowNext, this.quick); }  // the arm the next press will get
    tap() {
      if (!this.ready4tap) return false;
      if (this.open) this.close(); if (!this.ready4tap) return false; this.ready();
      this.left--; this.used++; if (this.duel) this.pot(); else { this.jack += Math.round(this.rules.grow * this.perks.grow); this.on('jack', this.jack); }
      this.open = { n: this.used, won: 0, rolls: 0, t: 0, touched: false, slow: this.slowNext, dobel: this.power.dobel > 0, mult: this.mult, had: this.streak }; this.slowNext = false;
      this.loose = false; this.sim.swing(); this.open.aim = this.sim.arm.aim; this.on('swing', this.open); return true;
    }
    hear(e, d) {
      const o = this.open;
      if (e === 'hit' && o) o.touched = true;
      if (e === 'won') this.score(d);
      if (e === 'remove' && !this.clearing && d.bolt) this.boltT = G.DUEL.bolt; else if (e === 'remove' && !this.clearing && !d.guest) this.owed.push({ kind: d.kind, t: 0.25 });   // every roll goes back on the table
      this.on('sim:' + e, d);
    }
    score(p) {
      if (this.demo) return; const o = this.open;
      if (p.kind === 'hadiah') { if (o) { if (o.settled && !o.rolls) this.streak = o.had; o.extra = true; } this.takePower(p); return; }
      if (p.kind === 'kaktus' && !o && !p.gold) return;   // the cat's doing: costs nothing
      if (p.kind === 'kaktus') { this.cactus++; if (this.duel) this.stuck = Math.max(this.stuck, p.gold ? G.DUEL.jam : G.DUEL.stuck); else if (this.left > 0) this.left--; this.on('ouch', p); return; }
      // a roll that the cat's slap knocks in (no press open) pays its number, doubled if that drum is on; it neither helps nor ends a streak, and the arm keeps its speed
      const amount = Math.round((p.loot || (p.crown ? this.jack : p.value)) * (o ? o.mult : 1) * ((o ? o.dobel : this.power.dobel > 0) ? 2 : 1) * this.perks.boost); this.won += amount; this.rolls++; if (o) this.slowNext = true;
      if (o) { o.won += amount; if (!o.rolls++) { this.streak = o.had + 1; if (this.streak % G.DUEL.wins === 0) this.charge('run'); } else if (o.rolls === G.DUEL.drop) this.charge('drop'); this.best = Math.max(this.best, o.won); }
      const top = p.crown || p.loot; if (p.value >= 500 || top) this.big++;
      this.on('gain', { piece: p, amount, free: !o }); if (top) { this.on('jackpot', { piece: p, amount, loot: !!p.loot }); if (this.duel) { this.from = this.steps || 0; this.pot(); } else { this.jack = this.perks.jack; this.on('jack', this.jack); } }
    }
    takePower(p) {
      const k = p.power, P = G.POWERS[k]; if (p.bolt) { this.on('bolt', p); this.charge('bolt'); return; }
      if (k === 'petasan') { this.fuses.push({ t: 0.3 }); this.on('fuse', p); }
      else if (k === 'ayunan') this.left += 2; else this.power[k] = P.turns + (this.open && !this.open.settled ? 1 : 0);  // this press's own end takes one off
      this.on('power', { kind: k, piece: p });
    }
    settle() { // the arm is home and nothing is tipping: what did this press do?
      const o = this.open; o.settled = true;
      for (const k in this.power) if (this.power[k] > 0) this.power[k]--;
      if (!o.won) { // tell the player how far off the big ones were
        let best = null; for (const q of o.aim) if (!q.p.won && Math.abs(q.dt) < 0.75 && (!best || Math.abs(q.dt) < Math.abs(best.dt))) best = q; o.near = best ? { value: best.p.value, crown: !!best.p.crown, dt: best.dt } : null;
      }
      // a win made the streak longer, a power-up alone leaves it, anything else ends it (a late roll of this press still brings it back)
      if (!o.rolls && !o.extra) { o.broke = this.streak; this.streak = 0; }
      this.ready(); this.on('settled', o);
      const L = this.rules; if (L.every && this.left > 0 && this.used % L.every === 0) { this.next = (this.phase + 1) % L.speeds.length; this.warn = 1.4; this.changing = this.coming; this.on('warn', this.changing); }
      else if (this.left > 0) this.surprise();
    }
    close() {
      const o = this.open; if (!o) return; if (!o.settled) this.settle(); this.open = null;
      this.ready(); this.on('closed', o); if (this.left <= 0) { this.over = true; this.on('end', this.result()); }
    }
    stop() { this.left = 0; this.slaps = this.blind = 0; this.rush = null; this.guests = this.guests.filter(g => g.p); for (const g of this.guests) g.to = 0; if (!this.open && !this.over) { this.over = true; this.on('end', this.result()); } }   // the whistle: a swing on its way still counts
    result() { return { won: this.won, rolls: this.rolls, best: this.best, big: this.big, cactus: this.cactus }; }

    step() {
      const s = this.sim, sp = this.rules.speeds;
      // a change of speed or direction: told first, then done; no press can start until the table runs evenly again
      if (this.warn > 0 && (this.warn -= T.dt) <= 0) { this.warn = 0; this.phase = this.next; this.turning = true; s.ramp = 4; this.ready(); }
      s.omegaTarget = (this.duel ? this.pace : sp[this.phase]) * (this.power.pelan > 0 ? G.TABLE.slow : 1);
      if (this.turning && Math.abs(s.omega - s.omegaTarget) < 0.01) { this.turning = false; this.changing = ''; s.ramp = 1.2; this.on('steady'); }
      if (this.stuck > 0 && (this.stuck -= T.dt) <= 0) { this.stuck = 0; this.on('steady'); }
      if (this.duel && !this.hold) this.stepFoe();
      if (this.prank) this.stepPrank();
      s.step();
      for (let i = this.fuses.length - 1; i >= 0; i--) if ((this.fuses[i].t -= T.dt) <= 0) { this.fuses.splice(i, 1); s.blast(0, 0.35, 3.4, 2.3); this.on('boom', { x: 0, y: 0.2, z: 1.6 }); }
      if (s.arm.state === 'rest' && !(this.open && !this.open.settled) && !this.crowned && !this.away) this.wearCrown();   // after a jackpot: on another roll, as soon as the won one is gone
      if (this.owed.length && s.arm.state === 'rest') { const w = this.owed[0]; if ((w.t -= T.dt) <= 0) { const p = this.put(w.kind, true); if (p) { this.owed.shift(); this.on('reload', p); } else { this.owed.push(this.owed.shift()); w.t = 0.6; } } }
      if (this.open) { this.open.t += T.dt; if (!this.open.settled && this.open.t > 1 && s.arm.state === 'rest' && !this.fuses.length && (!this.tipping || this.open.t > 5)) this.settle();
        if (s.arm.state === 'rest' && !this.fuses.length && (this.open.t > 1.4 && !s.falling && !s.busy || this.open.t > 7 && !s.pieces.some(p => !p.frozen && !p.flat && !p.won))) this.close(); /* never while a roll is still tipping into the hole */ }
    }
  }
  G.Round = Round;
})();

;
/* Everything you can see, built from simple shapes and small painted textures. */
(function () {
  const G = globalThis.G, T = G.T, X = globalThis.THREE;
  const M = (G.models = {});

  /* ---------- helpers ---------- */
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const tex = (c, rep) => {
    const t = new X.CanvasTexture(c); t.colorSpace = X.SRGBColorSpace; t.anisotropy = 4;
    if (rep) { t.wrapS = t.wrapT = X.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    return t;
  };
  const phong = (color, o) => new X.MeshPhongMaterial(Object.assign({ color, shininess: 40, specular: 0x333333 }, o));
  const lam = (color, o) => new X.MeshLambertMaterial(Object.assign({ color }, o));
  const glow = (color, o) => new X.MeshBasicMaterial(Object.assign({ color }, o));
  const geo = {};                                 // shared unit shapes
  const ball = () => geo.ball || (geo.ball = new X.SphereGeometry(1, 22, 16));
  const lowBall = () => geo.low || (geo.low = new X.SphereGeometry(1, 10, 8));
  const cyl = () => geo.cyl || (geo.cyl = new X.CylinderGeometry(1, 1, 1, 20));
  const cone = () => geo.cone || (geo.cone = new X.ConeGeometry(1, 1, 18));
  const box = () => geo.box || (geo.box = new X.BoxGeometry(1, 1, 1));
  function part(parent, g, mat, sx, sy, sz, x, y, z, rx, ry, rz) {
    const m = new X.Mesh(g, mat);
    m.scale.set(sx, sy, sz); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.castShadow = true; parent.add(m); return m;
  }
  /* Joins every still mesh in a group into a few big ones, so a phone draws each toy in 1 to 3 calls.
     Plain colours become vertex colours; painted or see-through materials keep their own mesh. */
  M.bake = function (group) {
    group.updateMatrixWorld(true);
    const inv = group.matrixWorld.clone().invert(), sets = new Map(), gone = [], m4 = new X.Matrix4(), nm = new X.Matrix3(), v = new X.Vector3();
    group.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.userData.moves || !o.visible) return;
      for (let q = o.parent; q && q !== group; q = q.parent) if (q.userData.moves) return;
      const m = o.material, plain = !m.map && !m.transparent && m.side === X.FrontSide;
      const key = (plain ? m.type + (m.shininess > 30 ? 'b' : 'a') : m.uuid) + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0);
      if (!sets.has(key)) sets.set(key, { plain, m, cast: o.castShadow, get: o.receiveShadow, list: [] });
      sets.get(key).list.push(o); gone.push(o);
    });
    for (const s of sets.values()) {
      const pos = [], nor = [], uv = [], col = [], idx = [];
      for (const o of s.list) {
        const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, base = pos.length / 3, c = o.material.color, e = o.material.emissive, vc = o.material.vertexColors && g.attributes.color;
        m4.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m4);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(m4); pos.push(v.x, v.y, v.z);
          v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
          if (t) uv.push(t.getX(i), t.getY(i)); else uv.push(0, 0);
          if (s.plain) { if (vc) col.push(vc.getX(i), vc.getY(i), vc.getZ(i)); else col.push(c.r + (e ? e.r : 0), c.g + (e ? e.g : 0), c.b + (e ? e.b : 0)); }
        }
        if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) idx.push(base + i);
      }
      const g = new X.BufferGeometry();
      g.setAttribute('position', new X.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new X.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new X.Float32BufferAttribute(uv, 2));
      let mat = s.m; if (s.plain) { g.setAttribute('color', new X.Float32BufferAttribute(col, 3)); mat = s.m.clone(); mat.color.set(0xffffff); if (mat.emissive) mat.emissive.set(0); mat.vertexColors = true; }
      g.setIndex(idx); const one = new X.Mesh(g, mat); one.castShadow = s.cast; one.receiveShadow = s.get; group.add(one);
    }
    for (const o of gone) o.parent.remove(o);
    return group;
  };
  const moves = o => { o.userData.moves = true; return o; };
  M.canvas = canvas; M.tex = tex; M.part = part;
  M.kit = { ball, lowBall, cyl, cone, box, phong, lam, glow, circle, moves };
  M.font = (px, w) => `${w || 400} ${px}px "Bowlby One", "Arial Black", Impact, sans-serif`;

  /* ---------- rooms ---------- */
  M.ROOMS = {
    's-neon':    { sky: '#5b12c9', wall: ['#ff2f92', '#ff5a5f'], ray: '#ffd23f', floor: '#3a0a86', body: '#19c8f0', bodyDark: '#0b6fc4', trim: '#ffe14a', table: ['#fff6e0', '#ff7ac0'], slide: '#ffc51f', hemi: ['#ffe6f5', '#7a3cff'], extra: 'neon' },
    's-pasar':   { sky: '#123a5a', wall: ['#e8412f', '#fff1d6'], ray: '#e8412f', floor: '#1d4d4f', body: '#f7a823', bodyDark: '#c4541a', trim: '#fff0b8', table: ['#fff3d8', '#58c2b0'], slide: '#e8412f', hemi: ['#fff0d0', '#2a6a78'], extra: 'lampu' },
    's-laut':    { sky: '#04628f', wall: ['#1fb6d9', '#0b84b8'], ray: '#8fe9f2', floor: '#0a4a6e', body: '#ff8a5c', bodyDark: '#d1495b', trim: '#fff2c9', table: ['#fdf3d0', '#7bdcd0'], slide: '#ffd166', hemi: ['#d8fbff', '#0a6c93'], extra: 'gelembung' },
    's-angkasa': { sky: '#1a1147', wall: ['#3b2a9e', '#6a3ad1'], ray: '#b9a4ff', floor: '#140b38', body: '#f25fa8', bodyDark: '#8a2b8f', trim: '#a9fff0', table: ['#eee9ff', '#8f7bf5'], slide: '#57e0d0', hemi: ['#eee6ff', '#3a2a9a'], extra: 'bintang' }
  };

  /* ---------- ticket rolls: a coil with a paper cone pulled up in the middle ---------- */
  M.LOOKS = { // cone, dark, label ground, label ink
    '150a': ['#22b455', '#0f7a37', '#fff6dc', '#14612f'], '150b': ['#f0384a', '#a5152a', '#fff6dc', '#9c1026'], '150c': ['#ffd02e', '#c48a00', '#fff6dc', '#7a4a00'],
    300: ['#22c3f0', '#0b7fb0', '#0b4f8f', '#ffffff'], 500: ['#b45cff', '#6a1fc2', '#5a14b0', '#ffffff']
  };
  M.lookOf = p => (p.value === 150 ? '150' + 'abc'[p.look || 0] : p.value);
  function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  function rollTexture(label, [cone, dark, ground, ink]) {
    const k = canvas(1024, 512), g = k.getContext('2d');
    // bottom 1/6 of the picture is the label round the side, above it the shoulder and the cone
    g.fillStyle = cone; g.fillRect(0, 0, 1024, 427);
    g.strokeStyle = dark; g.globalAlpha = 0.5; g.lineWidth = 5; for (let i = -4; i < 14; i++) { g.beginPath(); g.moveTo(0, i * 34 + 34); g.lineTo(1024, i * 34); g.stroke(); } g.globalAlpha = 1; // the wound strip
    g.fillStyle = ground; g.fillRect(0, 427, 1024, 85); g.fillStyle = dark; g.fillRect(0, 427, 1024, 6); g.fillRect(0, 505, 1024, 7);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = label.length > 5 ? 3 : label.length > 3 ? 4 : 5; g.font = M.font(66);
    for (let i = 0; i < n; i++) g.fillText(label, (i + 0.5) * 1024 / n, 471);
    return tex(k);
  }
  function rollGeometry(K, big) {
    const r = K.rad, h = K.hy, c = big ? 0.3 : 0.2, P = [[r, -h], [r, h], [r * 0.9, h + 0.02], [r * 0.45, h + 0.05], [r * 0.24, h + c * 0.62], [r * 0.07, h + c], [0.001, h + c]];
    return new X.LatheGeometry(P.map(q => new X.Vector2(q[0], q[1])), 22);
  }
  M.rolls = function (scene) { // each look twice: the roll, and its picture in the mirror table
    const out = {};
    for (const key in M.LOOKS) {
      const v = parseInt(key, 10), g = rollGeometry(G.PIECES[v], v >= 500), map = rollTexture(G.fmt(v), M.LOOKS[key]), n = v === 150 ? 44 : 6;
      const m = new X.InstancedMesh(g, new X.MeshPhongMaterial({ map, shininess: 50, specular: 0x333333, emissive: v >= 300 ? new X.Color(M.LOOKS[key][0]).multiplyScalar(0.12) : 0 }), n); m.castShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m);
      const mg = g.clone(); mg.scale(1, -1, 1); const ix = mg.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } mg.computeVertexNormals();
      const mm = new X.InstancedMesh(mg, new X.MeshBasicMaterial({ map, color: 0xb8b8c8 }), n); mm.frustumCulled = false; mm.count = 0; scene.add(mm);
      out[key] = { m, mm };
    }
    return out;
  };

  // the jackpot's number, floating over the crowned roll
  M.price = function () {
    const c = canvas(512, 176), map = tex(c), s = new X.Sprite(new X.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
    s.scale.set(0.98, 0.337, 1); s.renderOrder = 20; s.visible = false;
    s.write = text => {
      const g = c.getContext('2d'); g.clearRect(0, 0, 512, 176); g.font = M.font(120); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const k = Math.min(1, 470 / g.measureText(text).width); g.save(); g.translate(256, 92); g.scale(k, k); g.lineWidth = 34; g.strokeStyle = '#2b0a4f'; g.strokeText(text, 0, 0); g.fillStyle = '#ffd23f'; g.fillText(text, 0, 0); g.restore(); map.needsUpdate = true;
    };
    return s;
  };

  /* ---------- crown, gifts, cactus ---------- */
  M.crown = function (s) {
    const g = new X.Group(), gold = phong(0xffc21a, { shininess: 90, specular: 0xffe9a0, emissive: 0x4a2c00 });
    const band = new X.Mesh(new X.CylinderGeometry(0.2, 0.18, 0.15, 20, 1, true), Object.assign(gold.clone(), { side: X.DoubleSide }));
    band.position.y = -0.08; band.castShadow = true; g.add(band);
    part(g, cyl(), phong(0xd6246e), 0.175, 0.1, 0.175, 0, -0.08, 0);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      part(g, cone(), gold, 0.062, 0.2, 0.062, Math.sin(a) * 0.17, 0.08, Math.cos(a) * 0.17);
      part(g, lowBall(), phong([0x14c5e8, 0xff3b80][i % 2], { shininess: 100 }), 0.036, 0.036, 0.036, Math.sin(a) * 0.17, 0.18, Math.cos(a) * 0.17);
      part(g, lowBall(), phong([0xff3b80, 0x14c5e8][i % 2], { shininess: 100 }), 0.03, 0.03, 0.03, Math.sin(a) * 0.196, -0.08, Math.cos(a) * 0.196);
    }
    M.bake(g); if (s) g.scale.setScalar(s);
    return g;
  };

  // Icons are painted, used both on the boxes and in the page's own chips
  M.icon = function (g, kind, s) {               // draws inside a 100 x 100 square scaled by s
    g.save(); g.scale(s, s); g.lineCap = g.lineJoin = 'round';
    const paw = (x, y, r) => { circle(g, x, y + r * 0.35, r * 0.62); circle(g, x - r * 0.72, y - r * 0.2, r * 0.27); circle(g, x - r * 0.27, y - r * 0.62, r * 0.29); circle(g, x + r * 0.27, y - r * 0.62, r * 0.29); circle(g, x + r * 0.72, y - r * 0.2, r * 0.27); };
    g.fillStyle = g.strokeStyle = '#fff';
    if (kind === 'raksasa') paw(50, 50, 40);
    if (kind === 'pelan') { // snail
      g.lineWidth = 9; g.beginPath(); g.arc(44, 46, 23, 0, 7); g.stroke(); g.beginPath(); g.arc(44, 46, 9, 0, 5); g.stroke();
      g.lineWidth = 12; g.beginPath(); g.moveTo(14, 78); g.lineTo(74, 78); g.quadraticCurveTo(86, 74, 82, 48); g.stroke();
      g.lineWidth = 5; g.beginPath(); g.moveTo(80, 46); g.lineTo(74, 30); g.moveTo(84, 46); g.lineTo(92, 32); g.stroke();
    }
    if (kind === 'dobel') { g.font = M.font(58); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('×2', 50, 53); }
    if (kind === 'ayunan') { paw(38, 56, 28); g.lineWidth = 10; g.beginPath(); g.moveTo(78, 16); g.lineTo(78, 44); g.moveTo(64, 30); g.lineTo(92, 30); g.stroke(); }
    if (kind === 'petasan') { g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = i % 2 ? 20 : 44; g.lineTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r); } g.fill(); }
    if (kind === 'cakar') paw(50, 50, 42);
    const bolt = () => { g.beginPath(); for (const [x, y] of [[58, 6], [22, 56], [46, 56], [38, 94], [78, 40], [53, 40]]) g.lineTo(x, y); g.closePath(); g.fill(); };
    if (kind === 'petir') { g.fillStyle = '#ffe14a'; bolt(); }
    // the buttons of a duel: what each attack is, the shield, and the empty store
    if (kind === 'kosong') bolt();
    if (kind === 't') { g.save(); g.translate(50, 62); g.rotate(-0.12); g.translate(-50, -56); paw(50, 50, 33); g.restore(); g.lineWidth = 6; g.beginPath(); for (const [a, b, c, d] of [[14, 40, 6, 30], [30, 20, 25, 8], [50, 14, 50, 3], [70, 20, 75, 8], [86, 40, 94, 30]]) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke(); }
    if (kind === 'k') { const c = (col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(50, 72); g.lineTo(50, 22); g.stroke(); g.lineWidth = w * 0.62; g.beginPath(); g.moveTo(50, 56); g.lineTo(25, 52); g.lineTo(25, 34); g.moveTo(50, 46); g.lineTo(75, 42); g.lineTo(75, 26); g.stroke(); }; c('#6b3d00', 33); c('#ffd23f', 23); g.fillStyle = '#ff7a3d'; g.strokeStyle = '#6b3d00'; g.lineWidth = 5; g.beginPath(); g.moveTo(28, 70); g.lineTo(72, 70); g.lineTo(65, 95); g.lineTo(35, 95); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#6b3d00'; circle(g, 45, 36, 3); circle(g, 56, 36, 3); }
    if (kind === 'n') { g.lineWidth = 12; for (const a of [0, Math.PI]) { g.save(); g.translate(50, 50); g.rotate(a); g.beginPath(); g.arc(0, 0, 34, -2.7, -0.55); g.stroke(); g.beginPath(); g.moveTo(41, -32); g.lineTo(36, 1); g.lineTo(10, -20); g.closePath(); g.fill(); g.restore(); } g.beginPath(); g.moveTo(56, 34); g.lineTo(42, 53); g.lineTo(52, 53); g.lineTo(45, 68); g.lineTo(61, 47); g.lineTo(51, 47); g.closePath(); g.fill(); }
    if (kind === 'm') { g.fillStyle = '#ffd23f'; g.strokeStyle = '#5a2c00'; g.lineWidth = 6; g.beginPath(); for (const [x, y] of [[18, 80], [10, 30], [33, 50], [50, 18], [67, 50], [90, 30], [82, 80]]) g.lineTo(x, y); g.closePath(); g.stroke(); g.fill(); g.fillStyle = '#e0186c'; circle(g, 50, 66, 6); g.fillStyle = '#19a8d8'; circle(g, 31, 67, 4.5); circle(g, 69, 67, 4.5); }
    if (kind === 'g') { g.lineWidth = 8; g.beginPath(); g.moveTo(8, 50); g.quadraticCurveTo(50, 8, 92, 50); g.quadraticCurveTo(50, 92, 8, 50); g.closePath(); g.stroke(); circle(g, 50, 50, 14); g.strokeStyle = '#d6246e'; g.lineWidth = 20; g.beginPath(); g.moveTo(18, 86); g.lineTo(82, 14); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.moveTo(18, 86); g.lineTo(82, 14); g.stroke(); }
    if (kind === 'perisai') { const path = k => { g.beginPath(); g.moveTo(50, 50 - 42 * k); g.quadraticCurveTo(50 + 20 * k, 50 - 28 * k, 50 + 38 * k, 50 - 28 * k); g.quadraticCurveTo(50 + 40 * k, 50 + 24 * k, 50, 50 + 45 * k); g.quadraticCurveTo(50 - 40 * k, 50 + 24 * k, 50 - 38 * k, 50 - 28 * k); g.quadraticCurveTo(50 - 20 * k, 50 - 28 * k, 50, 50 - 42 * k); g.closePath(); }; path(1); g.fill(); g.globalCompositeOperation = 'destination-out'; path(0.76); g.fill(); g.globalCompositeOperation = 'source-over'; path(0.6); g.fill(); }
    if (/^(oyen|tawa|kuap|tangis|kaget)$/.test(kind)) { // Oyen's face: the taunt button, and one for each taunt
      const ink = '#20122e', oval = (c, x, y, a, b) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); }, line = (w, f, c) => { g.strokeStyle = c || ink; g.lineWidth = w; g.beginPath(); f(); g.stroke(); };
      for (const s of [-1, 1]) { g.fillStyle = '#ff9330'; g.beginPath(); g.moveTo(50 + s * 44, 6); g.lineTo(50 + s * 10, 26); g.lineTo(50 + s * 44, 52); g.closePath(); g.fill(); g.fillStyle = '#ff8fa8'; g.beginPath(); g.moveTo(50 + s * 38, 16); g.lineTo(50 + s * 20, 27); g.lineTo(50 + s * 38, 40); g.closePath(); g.fill(); }
      oval('#ff9330', 50, 56, 46, 40); for (const x of [38, 50, 62]) line(6, () => { g.moveTo(x, x === 50 ? 17 : 19); g.lineTo(x, x === 50 ? 32 : 28); }, '#d95f0e'); oval('#fff1dc', 50, 72, 24, 17);
      const eyes = f => { for (const s of [-1, 1]) f(50 + s * 21, 48, s); };
      if (kind === 'oyen') { eyes((x, y) => { oval('#fff', x, y, 10, 12); oval(ink, x, y + 1, 6, 8); oval('#fff', x + 2, y - 3, 2.2, 2.6); }); line(5, () => { g.arc(42, 70, 8, 0.2, 2.6); g.moveTo(66, 71.6); g.arc(58, 70, 8, 0.2, 2.9); }); }
      if (kind === 'tawa') { eyes((x, y) => line(7, () => g.arc(x, y + 5, 10, Math.PI * 1.08, Math.PI * 1.92))); g.fillStyle = '#9c1f3f'; g.beginPath(); g.moveTo(32, 66); g.quadraticCurveTo(50, 70, 68, 66); g.quadraticCurveTo(66, 92, 50, 92); g.quadraticCurveTo(34, 92, 32, 66); g.fill(); oval('#ff8fa8', 50, 86, 9, 5); }
      if (kind === 'kuap') { eyes((x, y) => line(7, () => { g.moveTo(x - 10, y); g.quadraticCurveTo(x, y + 6, x + 10, y); })); oval('#9c1f3f', 50, 76, 13, 17); oval('#ff8fa8', 50, 86, 8, 5); oval('#8fe3ff', 84, 58, 4, 6); }
      if (kind === 'tangis') { eyes((x, y, s) => { oval('#fff', x, y + 1, 10, 11); oval(ink, x, y + 3, 6, 7); line(6, () => { g.moveTo(x - s * 9, y - 16); g.lineTo(x + s * 9, y - 11); }); oval('#4cc9f0', x + s * 6, y + 27, 7, 15); }); line(6, () => g.arc(50, 86, 11, Math.PI * 1.15, Math.PI * 1.85)); }
      if (kind === 'kaget') { eyes((x, y) => { oval('#fff', x, y - 1, 13, 15); oval(ink, x, y, 4.500, 5.500); }); oval('#9c1f3f', 50, 80, 8, 10); }
      if (kind !== 'tawa' && kind !== 'kuap') oval('#ff6f91', 50, 63, 5, 3.500);
    }
    g.restore();
  };
  M.POWER_TINT = { raksasa: '#ff7a1a', pelan: '#1f9d6b', dobel: '#d81f7a', ayunan: '#2458ff', petasan: '#e0261b', petir: '#15183f' };
  const giftMats = {};
  M.gift = function (kind) {
    const g = new X.Group(), K = G.PIECES.hadiah, tint = M.POWER_TINT[kind];
    if (!giftMats[kind]) {
      const paint = (w, h, n) => { const k = canvas(w, h), c = k.getContext('2d'); c.fillStyle = tint; c.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { c.save(); c.translate((i + 0.5) * w / n - h * 0.4, h * 0.1); M.icon(c, kind, h * 0.8 / 100); c.restore(); } return tex(k); };
      const e = new X.Color(tint).multiplyScalar(0.3); giftMats[kind] = [new X.MeshPhongMaterial({ map: paint(512, 128, 4), emissive: e, shininess: 70 }), new X.MeshPhongMaterial({ map: paint(128, 128, 1), emissive: e, shininess: 70 })];
    }
    const [sideM, top] = giftMats[kind], side = new X.Mesh(new X.CylinderGeometry(K.rad * 0.97, K.rad * 0.97, K.hy * 2, 24, 1, true), sideM); side.castShadow = true; g.add(side);
    const lid = new X.Mesh(new X.CircleGeometry(K.rad * 0.97, 24), top); lid.rotation.x = -Math.PI / 2; lid.position.y = K.hy + 0.004; g.add(lid);
    const y = phong(0xffe14a, { shininess: 90 }); for (const h of [-K.hy + 0.02, K.hy - 0.015]) { const r = new X.Mesh(new X.TorusGeometry(K.rad, 0.022, 6, 24), y); r.rotation.x = Math.PI / 2; r.position.y = h; r.castShadow = true; g.add(r); }
    return M.bake(g);
  };
  M.cactus = function (gold) {
    const g = new X.Group(), q = new X.Group(), skin = gold ? phong(0xffc21a, { shininess: 90, specular: 0xffe9a0, emissive: 0x5a3600 }) : lam(0x2fae5b), pot = lam(gold ? 0x8a2be2 : 0xe8683a), sp = glow(0xfff7d6);
    part(q, cyl(), pot, 0.17, 0.2, 0.17, 0, -0.23, 0); part(q, cyl(), pot, 0.2, 0.06, 0.2, 0, -0.13, 0);
    part(q, ball(), skin, 0.14, 0.27, 0.14, 0, 0.08, 0);
    part(q, ball(), skin, 0.06, 0.12, 0.06, 0.17, 0.12, 0, 0, 0, -0.3); part(q, ball(), skin, 0.06, 0.1, 0.06, -0.16, 0.06, 0, 0, 0, 0.35);
    for (let i = 0; i < 16; i++) { const a = i * 2.4, y = -0.08 + (i % 5) * 0.08, r = 0.14 * Math.sqrt(Math.max(0.1, 1 - ((y - 0.08) / 0.27) ** 2)); part(q, cone(), sp, 0.008, 0.07, 0.008, Math.sin(a) * r, y, Math.cos(a) * r, Math.PI / 2, 0, -a).rotation.set(Math.PI / 2, 0, -a, 'YXZ'); }
    part(q, ball(), glow(0xff4f9a), 0.06, 0.05, 0.06, 0, 0.35, 0);
    const eye = glow(0x1d1030); part(q, lowBall(), eye, 0.02, 0.026, 0.012, -0.05, 0.14, 0.13); part(q, lowBall(), eye, 0.02, 0.026, 0.012, 0.05, 0.14, 0.13);
    q.scale.set(1.12, 0.9, 1.12); q.position.y = G.PIECES.kaktus.hy * 0.62; g.add(q);
    return M.bake(g);
  };

  /* ---------- the cat ---------- */
  M.COATS = {
    'b-oren':  { base: '#ff9330', dark: '#d95f0e', belly: '#fff1dc', style: 'belang' },
    'b-abu':   { base: '#a9b4c6', dark: '#5b677f', belly: '#ffffff', style: 'belang' },
    'b-hitam': { base: '#3b3348', dark: '#272033', belly: '#6d6280', style: 'polos' },
    'b-telon': { base: '#fff4e2', dark: '#3a2c33', belly: '#ffffff', style: 'telon' },
    'b-emas':  { base: '#ffc81f', dark: '#d99200', belly: '#fff3b0', style: 'belang', shine: true }
  };
  function furTexture(coat, where) {
    const k = canvas(256, 128), g = k.getContext('2d');
    g.fillStyle = coat.base; g.fillRect(0, 0, 256, 128);
    // on a sphere: u = 0.25 faces +z once the mesh is turned, v runs top to bottom
    if (coat.style === 'belang') {
      g.strokeStyle = coat.dark; g.lineCap = 'round';
      if (where === 'head') {
        g.lineWidth = 7; for (const x of [52, 64, 76]) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x, x === 64 ? 42 : 34); g.stroke(); }
        g.lineWidth = 6; for (const s of [-1, 1]) for (const y of [62, 76]) { g.beginPath(); g.moveTo(64 + s * 44, y); g.lineTo(64 + s * 62, y - 3); g.stroke(); }
        for (let x = 140; x < 250; x += 22) { g.beginPath(); g.moveTo(x, 14); g.lineTo(x, 60); g.stroke(); }
      } else { g.lineWidth = 9; for (let y = 24; y < 110; y += 20) { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(64 + s * 34, y + 4); g.lineTo(64 + s * 62, y); g.stroke(); } g.beginPath(); g.moveTo(140, y); g.lineTo(244, y); g.stroke(); } }
    }
    if (coat.style === 'telon') {
      const blob = (c, x, y, a, b) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0.3, 0, 7); g.fill(); };
      blob('#f08a2a', 38, 30, 26, 26); blob(coat.dark, 96, 26, 24, 24); blob('#f08a2a', 160, 70, 34, 30); blob(coat.dark, 214, 44, 32, 28); blob(coat.dark, 10, 90, 20, 22);
    }
    return tex(k);
  }
  M.cat = function (coatId, hatId, toolId) {
    const coat = M.COATS[coatId] || M.COATS['b-oren'];
    const root = new X.Group(), sh = coat.shine ? { shininess: 90, specular: 0xffe08a } : { shininess: 12, specular: 0x221510 };
    const fur = phong(coat.base, sh), dark = phong(coat.dark, sh), belly = phong(coat.belly, { shininess: 8 }), pink = lam(0xff8fa8), ink = glow(0x20122e);
    const headFur = new X.MeshPhongMaterial(Object.assign({ map: furTexture(coat, 'head') }, sh)), bodyFur = new X.MeshPhongMaterial(Object.assign({ map: furTexture(coat, 'body') }, sh));

    const body = new X.Group(); root.add(body);
    part(body, ball(), bodyFur, 0.6, 0.72, 0.52, 0, 0.62, 0).rotation.y = -0.0;
    part(body, ball(), belly, 0.4, 0.5, 0.2, 0, 0.6, 0.37);
    part(body, ball(), fur, 0.24, 0.16, 0.34, -0.36, 0.12, 0.34); part(body, ball(), fur, 0.24, 0.16, 0.34, 0.36, 0.12, 0.34);
    for (const s of [-1, 1]) { part(body, ball(), pink, 0.1, 0.09, 0.03, 0.36 * s, 0.12, 0.665); for (let i = -1; i < 2; i++) part(body, lowBall(), pink, 0.035, 0.035, 0.02, 0.36 * s + i * 0.08, 0.225 - Math.abs(i) * 0.02, 0.62); }
    // resting arm
    part(body, ball(), fur, 0.15, 0.32, 0.17, -0.52, 0.78, 0.2, 0.35, 0, -0.35); part(body, ball(), fur, 0.15, 0.13, 0.17, -0.42, 0.52, 0.38);
    // tail: a chain that sways
    const tail = []; for (let i = 0; i < 9; i++) tail.push(moves(part(body, lowBall(), i % 2 ? dark : fur, 0.13 - i * 0.004, 0.13 - i * 0.004, 0.13 - i * 0.004)));

    const head = new X.Group(); head.position.set(0, 1.62, 0.05); root.add(head);
    part(head, ball(), headFur, 0.68, 0.58, 0.58);
    const ears = [-1, 1].map(s => {
      const e = moves(new X.Group()); e.position.set(0.4 * s, 0.42, 0); e.rotation.z = -0.38 * s; head.add(e);
      part(e, cone(), coat.style === 'telon' ? (s < 0 ? phong('#f08a2a', sh) : dark) : fur, 0.23, 0.42, 0.13, 0, 0.12, 0); part(e, cone(), pink, 0.13, 0.27, 0.05, 0, 0.09, 0.1); return M.bake(e);
    });
    // face
    part(head, ball(), belly, 0.17, 0.13, 0.12, -0.13, -0.19, 0.5); part(head, ball(), belly, 0.17, 0.13, 0.12, 0.13, -0.19, 0.5);
    part(head, ball(), belly, 0.12, 0.09, 0.1, 0, -0.29, 0.47);
    part(head, ball(), pink, 0.065, 0.045, 0.05, 0, -0.09, 0.61);
    const mouth = moves(part(head, ball(), lam(0x9c1f3f), 0.09, 0.02, 0.05, 0, -0.27, 0.56));
    for (const s of [-1, 1]) for (let i = -1; i < 2; i++) part(head, cyl(), glow(0xffffff), 0.007, 0.34, 0.007, 0.43 * s, -0.17 + i * 0.07, 0.45, 0, 0.5 * s, Math.PI / 2 + i * 0.2 * s).castShadow = false;
    const eyes = [-1, 1].map(s => {
      const e = moves(new X.Group()); e.position.set(0.25 * s, 0.05, 0.455); e.rotation.y = 0.32 * s; head.add(e);
      const open = new X.Group(); e.add(open);
      part(open, ball(), phong(0xffffff, { shininess: 100 }), 0.155, 0.185, 0.09);
      const p = part(open, ball(), ink, 0.085, 0.12, 0.045, 0, 0, 0.065); part(p, ball(), glow(0xffffff), 0.32, 0.28, 0.5, 0.3, 0.42, 0.7);
      const joy = new X.Mesh(new X.TorusGeometry(0.11, 0.028, 8, 16, Math.PI), ink); joy.position.set(0, -0.03, 0.1); joy.visible = false; e.add(joy);
      const ouch = new X.Group(); part(ouch, box(), ink, 0.2, 0.045, 0.03, 0, 0.045, 0.1, 0, 0, 0.5 * s); part(ouch, box(), ink, 0.2, 0.045, 0.03, 0, -0.045, 0.1, 0, 0, -0.5 * s); ouch.visible = false; e.add(ouch);
      return { open, pupil: p, joy, ouch };
    });
    const cheeks = [-1, 1].map(s => part(head, ball(), pink, 0.1, 0.055, 0.03, 0.42 * s, -0.13, 0.4, 0, 0.75 * s, 0));

    M.bake(body); M.bake(head);

    // swinging arm: puffy links from shoulder to paw
    const arm = new X.Group(); root.add(arm);
    const links = []; for (let i = 0; i < 12; i++) links.push(part(arm, ball(), i % 3 === 1 && coat.style === 'belang' ? dark : fur, 0.15, 0.15, 0.15));
    const paw = M.paw(toolId, fur, pink, dark); arm.add(paw);

    let hat = null; const setHat = id => { hat = id ? M.hat(id) : null; if (hat) { hat.position.y = 0.5; head.add(hat); } };
    setHat(hatId);
    root.traverse(o => { if (o.isMesh) o.receiveShadow = false; });
    return { root, body, head, ears, eyes, cheeks, mouth, tail, links, paw, setHat };
  };

  // The pad: unit wide (scale.x = half width). Tools change only the look.
  M.paw = function (tool, fur, pink, dark) {
    const g = new X.Group();
    if (tool === 'c-sandal') {
      const sole = phong(0xffffff), blue = phong(0x1c7fe0), strap = phong(0x1553b8);
      for (const [m, z, k] of [[blue, 0.0, 1], [sole, 0.05, 0.97]]) { part(g, cyl(), m, 1.0 * k, 0.05, 0.42 * k, 0, 0.32, z, Math.PI / 2, 0, 0).scale.set(0.9 * k, 0.05, 0.3 * k); part(g, box(), m, 1.62 * k, 0.62, 0.05, 0, 0.05, z); part(g, cyl(), m, 0.8 * k, 0.05, 0.24 * k, 0, -0.26, z, Math.PI / 2, 0, 0); }
      part(g, box(), strap, 0.16, 0.42, 0.05, -0.36, 0.1, 0.12, 0, 0, -0.75); part(g, box(), strap, 0.16, 0.42, 0.05, 0.36, 0.1, 0.12, 0, 0, 0.75); part(g, lowBall(), strap, 0.1, 0.06, 0.06, 0, 0.28, 0.12);
      part(g, ball(), fur, 0.6, 0.2, 0.18, 0, 0, -0.14);
    } else if (tool === 'c-tinju') {
      const red = phong(0xe4202c, { shininess: 80 }); part(g, ball(), red, 1.05, 0.33, 0.26, 0, 0.03, 0.02); part(g, ball(), red, 0.4, 0.15, 0.17, -0.75, 0.16, 0.06); part(g, cyl(), phong(0xffffff), 0.72, 0.16, 0.18, 0, 0, -0.22, Math.PI / 2, 0, 0);
    } else if (tool === 'c-raket') {
      const y = phong(0xffe14a), n = new X.Mesh(new X.TorusGeometry(1, 0.09, 8, 28), y); n.scale.set(0.98, 0.34, 0.5); n.position.z = 0.04; n.castShadow = true; g.add(n);
      const wire = lam(0xe8f4ff); for (let i = -3; i < 4; i++) part(g, box(), wire, 0.025, 0.62 * Math.sqrt(1 - (i / 4) ** 2), 0.012, i * 0.24, 0, 0.04); for (let i = -2; i < 3; i++) part(g, box(), wire, 1.85 * Math.sqrt(1 - (i / 3) ** 2), 0.014, 0.012, 0, i * 0.1, 0.045);
      part(g, ball(), fur, 0.5, 0.18, 0.18, 0, 0, -0.14);
    } else if (tool === 'c-wajan') {
      const iron = phong(0x4a4f63, { shininess: 90, specular: 0x99a4c0 }), n = new X.Mesh(new X.SphereGeometry(1, 24, 10, 0, 6.284, 0, 1.2), Object.assign(iron, { side: X.DoubleSide })); n.scale.set(1.08, 0.24, 0.36); n.rotation.x = Math.PI / 2; n.position.z = -0.08; n.castShadow = true; g.add(n);
      part(g, ball(), iron, 1.0, 0.33, 0.1, 0, 0, 0.02); part(g, ball(), fur, 0.5, 0.18, 0.16, 0, 0, -0.18); part(g, lowBall(), phong(0xff3b30), 0.18, 0.05, 0.05, -0.9, 0.16, 0.06); part(g, lowBall(), phong(0xff3b30), 0.18, 0.05, 0.05, 0.9, 0.16, 0.06);
    } else {
      part(g, ball(), fur, 1.0, 0.27, 0.24); for (let i = -1; i < 2; i++) part(g, ball(), fur, 0.36, 0.16, 0.15, i * 0.62, 0.14 - Math.abs(i) * 0.05, 0.1);
      part(g, ball(), pink, 0.46, 0.13, 0.06, 0, -0.06, 0.22); for (let i = -1; i < 2; i++) part(g, ball(), pink, 0.17, 0.07, 0.05, i * 0.6, 0.15 - Math.abs(i) * 0.05, 0.235);
    }
    return g;
  };

  /* ---------- the arm: a lit boom on a hinge; x = 0 at the hinge, x = len above the paw ---------- */
  M.boom = function (len, color) {
    const g = new X.Group(), curve = new X.CatmullRomCurve3([[0, 0.5], [len * 0.3, 0.55], [len * 0.65, 0.55], [len * 0.9, 0.5], [len, 0.36]].map(q => new X.Vector3(q[0], q[1], 0)));
    const tube = new X.Mesh(new X.TubeGeometry(curve, 30, 0.085, 10), phong(0xff4f9a)); tube.castShadow = true; g.add(tube);
    const strip = new X.Mesh(new X.TubeGeometry(curve, 30, 0.045, 8), glow(color)); strip.position.set(0, 0.055, 0); g.add(strip);
    const white = phong(0xf4f1ff); part(g, ball(), white, 0.14, 0.14, 0.14, 0, 0.5, 0); part(g, ball(), white, 0.13, 0.13, 0.13, len, 0.36, 0); part(g, box(), white, 0.1, 0.24, 0.1, len, 0.24, 0);
    return g;
  };

  /* ---------- hats: origin sits on top of the head ---------- */
  M.hat = function (id) {
    const g = new X.Group();
    if (id === 't-pesta') {
      const k = canvas(128, 64), c = k.getContext('2d'); c.fillStyle = '#14c5e8'; c.fillRect(0, 0, 128, 64); c.fillStyle = '#ffe14a'; for (let i = 0; i < 24; i++) circle(c, (i * 37) % 128, 8 + (i * 23) % 52, 5); c.fillStyle = '#ff4f9a'; for (let i = 0; i < 14; i++) circle(c, (i * 53 + 20) % 128, 4 + (i * 31) % 56, 4);
      part(g, cone(), new X.MeshLambertMaterial({ map: tex(k) }), 0.27, 0.66, 0.27, 0, 0.3, 0); part(g, ball(), lam(0xff4f9a), 0.1, 0.1, 0.1, 0, 0.64, 0);
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; part(g, lowBall(), lam(0xffffff), 0.06, 0.05, 0.06, Math.sin(a) * 0.26, 0, Math.cos(a) * 0.26); }
    } else if (id === 't-caping') {
      const k = canvas(256, 64), c = k.getContext('2d'); c.fillStyle = '#e8bd6a'; c.fillRect(0, 0, 256, 64); c.strokeStyle = '#b98536'; c.lineWidth = 2; for (let i = 0; i < 256; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 64); c.stroke(); } for (let y = 8; y < 64; y += 12) { c.beginPath(); c.moveTo(0, y); c.lineTo(256, y); c.stroke(); }
      part(g, cone(), new X.MeshLambertMaterial({ map: tex(k) }), 0.86, 0.5, 0.86, 0, 0.2, 0);
    } else if (id === 't-koki') {
      const w = lam(0xffffff); part(g, cyl(), w, 0.33, 0.3, 0.33, 0, 0.1, 0); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; part(g, ball(), w, 0.2, 0.2, 0.2, Math.sin(a) * 0.22, 0.36, Math.cos(a) * 0.22); } part(g, ball(), w, 0.24, 0.2, 0.24, 0, 0.44, 0); part(g, cyl(), lam(0xff4f9a), 0.34, 0.06, 0.34, 0, -0.02, 0);
    } else if (id === 't-blangkon') {
      const k = canvas(256, 128), c = k.getContext('2d'); c.fillStyle = '#5a2c14'; c.fillRect(0, 0, 256, 128); c.strokeStyle = '#e9b45a'; c.lineWidth = 3;
      for (let y = 0; y < 5; y++) for (let x = 0; x < 9; x++) { const X0 = x * 32 + (y % 2) * 16, Y0 = y * 28 + 8; c.beginPath(); c.ellipse(X0, Y0, 11, 6, 0.8, 0, 7); c.stroke(); c.fillStyle = '#fff1c9'; circle(c, X0, Y0, 2.5); }
      const m = new X.MeshLambertMaterial({ map: tex(k) }); part(g, ball(), m, 0.52, 0.34, 0.5, 0, 0.0, -0.02); part(g, cyl(), lam(0x3d1c0c), 0.53, 0.1, 0.51, 0, -0.07, -0.01); part(g, ball(), m, 0.13, 0.13, 0.12, 0, -0.04, -0.52); part(g, cone(), lam(0xe9b45a), 0.1, 0.16, 0.03, 0, 0.06, 0.47);
    } else if (id === 't-astro') {
      part(g, ball(), new X.MeshPhongMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.26, shininess: 120, specular: 0xffffff, depthWrite: false }), 0.92, 0.86, 0.84, 0, -0.42, 0.06).castShadow = false;
      const r = new X.Mesh(new X.TorusGeometry(0.62, 0.09, 8, 28), phong(0xffffff)); r.rotation.x = Math.PI / 2; r.position.y = -1.08; g.add(r);
      part(g, cyl(), phong(0xd0d6e6), 0.02, 0.3, 0.02, 0.4, 0.42, 0); part(g, ball(), glow(0xff3b80), 0.06, 0.06, 0.06, 0.4, 0.6, 0);
    } else if (id === 't-mahkota') { const c = M.crown(2.1); c.position.y = 0.26; g.add(c); }
    return M.bake(g);
  };

  /* ---------- shelf toys, about 1 unit tall, standing on y = 0 ---------- */
  M.toy = function (id) {
    const g = new X.Group(), ink = glow(0x20122e), white = lam(0xffffff);
    const eyes = (y, z, dx, r, mat) => { for (const s of [-1, 1]) { part(g, ball(), white, r * 1.5, r * 1.6, r * 0.7, dx * s, y, z); part(g, ball(), mat || ink, r * 0.8, r, r * 0.5, dx * s, y, z + r * 0.6); } };
    if (id === 'n-bebek') {
      const y = lam(0xffd52e), o = lam(0xff8a1f); part(g, ball(), y, 0.42, 0.34, 0.42, 0, 0.32, 0); part(g, ball(), y, 0.3, 0.3, 0.3, 0, 0.78, 0.08); part(g, ball(), o, 0.15, 0.06, 0.16, 0, 0.72, 0.38); part(g, ball(), y, 0.12, 0.2, 0.26, -0.4, 0.36, -0.02, 0.3, 0, 0.2); part(g, ball(), y, 0.12, 0.2, 0.26, 0.4, 0.36, -0.02, 0.3, 0, -0.2); eyes(0.86, 0.32, 0.13, 0.045); part(g, cone(), y, 0.12, 0.24, 0.1, 0, 0.46, -0.42, -0.9, 0, 0);
    } else if (id === 'n-panda') {
      const b = lam(0x2b2438); part(g, ball(), white, 0.38, 0.38, 0.34, 0, 0.36, 0); part(g, ball(), white, 0.4, 0.34, 0.34, 0, 0.88, 0); for (const s of [-1, 1]) { part(g, ball(), b, 0.13, 0.13, 0.08, 0.3 * s, 1.16, -0.02); part(g, ball(), b, 0.13, 0.24, 0.14, 0.36 * s, 0.42, 0.1, 0.4, 0, 0.5 * s); part(g, ball(), b, 0.15, 0.13, 0.2, 0.22 * s, 0.1, 0.24); part(g, ball(), b, 0.11, 0.13, 0.05, 0.15 * s, 0.9, 0.29, 0, 0.3 * s, 0.4 * s); part(g, ball(), white, 0.035, 0.04, 0.03, 0.15 * s, 0.92, 0.345); } part(g, ball(), b, 0.06, 0.04, 0.04, 0, 0.8, 0.34);
    } else if (id === 'n-gurita') {
      const p = lam(0xb14cff), q = lam(0xff9ad5); part(g, ball(), p, 0.42, 0.44, 0.4, 0, 0.68, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.4; part(g, ball(), p, 0.12, 0.22, 0.12, Math.sin(a) * 0.32, 0.24, Math.cos(a) * 0.32, Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5); part(g, ball(), q, 0.11, 0.09, 0.11, Math.sin(a) * 0.46, 0.08, Math.cos(a) * 0.46); } eyes(0.74, 0.34, 0.15, 0.07); part(g, ball(), q, 0.07, 0.04, 0.03, -0.27, 0.6, 0.31); part(g, ball(), q, 0.07, 0.04, 0.03, 0.27, 0.6, 0.31); part(g, ball(), ink, 0.06, 0.03, 0.03, 0, 0.58, 0.38);
    } else if (id === 'n-dino') {
      const n = lam(0x35c46a), l = lam(0xd9f7c4), o = lam(0xff8a1f); part(g, ball(), n, 0.34, 0.42, 0.36, 0, 0.44, 0); part(g, ball(), l, 0.24, 0.32, 0.14, 0, 0.42, 0.26); part(g, ball(), n, 0.3, 0.26, 0.32, 0, 0.98, 0.08); part(g, ball(), n, 0.23, 0.16, 0.22, 0, 0.92, 0.32); for (const s of [-1, 1]) { part(g, ball(), n, 0.14, 0.12, 0.2, 0.2 * s, 0.1, 0.12); part(g, ball(), n, 0.07, 0.12, 0.08, 0.32 * s, 0.56, 0.2, 0.9, 0, 0); } part(g, cone(), n, 0.2, 0.6, 0.2, 0, 0.24, -0.42, -1.9, 0, 0); for (let i = 0; i < 5; i++) part(g, cone(), o, 0.08, 0.17, 0.05, 0, 1.24 - i * 0.2, -0.1 - Math.sin(i * 0.8) * 0.24, -0.4 - i * 0.25, 0, 0); eyes(1.08, 0.28, 0.15, 0.055);
    } else if (id === 'n-robot') {
      const c = phong(0x35c9e8), d = phong(0x2c4a8f), y = glow(0xffe14a); part(g, box(), c, 0.6, 0.5, 0.42, 0, 0.42, 0); part(g, box(), c, 0.66, 0.42, 0.44, 0, 0.94, 0); part(g, box(), d, 0.54, 0.26, 0.05, 0, 0.95, 0.21); for (const s of [-1, 1]) { part(g, ball(), y, 0.07, 0.07, 0.04, 0.13 * s, 0.96, 0.24); part(g, cyl(), d, 0.08, 0.36, 0.08, 0.4 * s, 0.42, 0); part(g, box(), d, 0.2, 0.18, 0.28, 0.17 * s, 0.09, 0.03); part(g, cyl(), d, 0.07, 0.08, 0.07, 0.37 * s, 0.94, 0, 0, 0, Math.PI / 2); } part(g, cyl(), d, 0.02, 0.18, 0.02, 0, 1.22, 0); part(g, ball(), glow(0xff3b80), 0.07, 0.07, 0.07, 0, 1.33, 0); part(g, ball(), glow(0xff3b80), 0.08, 0.08, 0.04, 0, 0.46, 0.21);
    } else if (id === 'n-komodo') {
      const n = lam(0x8a9a3c), l = lam(0xf2e3a4), r = lam(0xe8412f); part(g, ball(), n, 0.36, 0.4, 0.38, 0, 0.42, 0); part(g, ball(), l, 0.25, 0.3, 0.14, 0, 0.42, 0.28); part(g, ball(), n, 0.27, 0.22, 0.3, 0, 0.94, 0.08); part(g, ball(), n, 0.2, 0.13, 0.3, 0, 0.88, 0.36); part(g, box(), r, 0.05, 0.015, 0.24, 0, 0.82, 0.72); for (const s of [-1, 1]) { part(g, ball(), n, 0.16, 0.12, 0.22, 0.24 * s, 0.1, 0.16); part(g, ball(), n, 0.08, 0.2, 0.09, 0.35 * s, 0.46, 0.18, 0.7, 0, 0.4 * s); part(g, cone(), r, 0.24, 0.5, 0.05, 0.42 * s, 0.74, -0.16, 0, 0, -0.9 * s); } for (let i = 0; i < 6; i++) part(g, ball(), n, 0.17 - i * 0.022, 0.14 - i * 0.018, 0.17, Math.sin(i * 0.6) * 0.3, 0.14, -0.34 - i * 0.12); eyes(1.04, 0.22, 0.15, 0.05); const c = M.crown(0.7); c.position.set(0, 1.2, 0.02); g.add(c);
    }
    return M.bake(g);
  };
})();

;
/* Models for the gold editions, the weekly shelf and the arcade room. All drawn here, own designs. */
(function () {
  const G = globalThis.G, X = globalThis.THREE, M = G.models, F = G.meta, part = M.part;
  const { ball, lowBall, cyl, cone, box, phong, lam, glow, moves } = M.kit, PI = Math.PI;
  const torus = (g, m, r, t, x, y, z, rx, ry, rz, arc) => { const o = new X.Mesh(new X.TorusGeometry(r, t, 8, 26, arc || PI * 2), m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = true; g.add(o); return o; };
  const both = f => { f(-1); f(1); };
  const ink = () => glow(0x20122e), white = () => lam(0xffffff);
  const face = (g, y, z, dx, r) => both(s => { part(g, ball(), white(), r * 1.5, r * 1.6, r * 0.7, dx * s, y, z); part(g, ball(), ink(), r * 0.8, r, r * 0.5, dx * s, y, z + r * 0.6); });
  const painted = (w, h, f) => { const c = M.canvas(w, h); f(c.getContext('2d'), w, h); return M.tex(c); };

  /* ---------- gold: every colour becomes a gold of the same brightness ---------- */
  const RAMP = [[0, 58, 32, 0], [0.35, 176, 110, 0], [0.7, 255, 196, 30], [1, 255, 230, 128]];
  const goldOf = l => { let i = 1; while (i < 3 && l > RAMP[i][0]) i++; const a = RAMP[i - 1], b = RAMP[i], u = Math.max(0, Math.min(1, (l - a[0]) / (b[0] - a[0]))); return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * u); };
  const bright = (r, g, b) => Math.sqrt(0.3 * r + 0.59 * g + 0.11 * b);       // from the renderer's linear colours
  M.gild = function (o) {
    const c = new X.Color(), seen = new Set();
    o.traverse(n => {
      if (!n.isMesh || seen.has(n)) return; seen.add(n); const a = n.geometry.attributes.color, m = (n.material = n.material.clone());
      if (m.vertexColors && a) { n.geometry = n.geometry.clone(); const q = n.geometry.attributes.color; for (let i = 0; i < q.count; i++) { const [r, g, b] = goldOf(bright(q.getX(i), q.getY(i), q.getZ(i))); c.setRGB(r / 255, g / 255, b / 255, X.SRGBColorSpace); q.setXYZ(i, c.r, c.g, c.b); } }
      else if (m.map && m.map.image && m.map.image.getContext) { const s = m.map.image, k = M.canvas(s.width, s.height), g = k.getContext('2d'); g.drawImage(s, 0, 0); const d = g.getImageData(0, 0, k.width, k.height); for (let i = 0; i < d.data.length; i += 4) { const [r, h, b] = goldOf((0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2]) / 255); d.data[i] = r; d.data[i + 1] = h; d.data[i + 2] = b; } g.putImageData(d, 0, 0); m.map = M.tex(k); }
      else { const [r, g, b] = goldOf(bright(m.color.r, m.color.g, m.color.b)); m.color.setRGB(r / 255, g / 255, b / 255, X.SRGBColorSpace); }
      if (m.isMeshPhongMaterial) { m.shininess = 90; m.specular.set(0xffe08a); }
    });
    return o;
  };

  /* ---------- the weekly shelf ---------- */
  const HATS = {
    'w-koboi'(g) { const b = lam(0x9a5a2b), d = lam(0x5e3214); part(g, cyl(), b, 0.78, 0.05, 0.62, 0, -0.02, 0); both(s => part(g, ball(), b, 0.16, 0.07, 0.5, 0.7 * s, 0.05, 0, 0, 0, 0.5 * s)); part(g, cyl(), b, 0.36, 0.36, 0.34, 0, 0.18, 0); part(g, ball(), b, 0.36, 0.12, 0.34, 0, 0.36, 0); part(g, ball(), d, 0.09, 0.07, 0.28, 0, 0.45, 0.02); part(g, cyl(), d, 0.375, 0.08, 0.355, 0, 0.06, 0); part(g, ball(), phong(0xffd23f), 0.07, 0.07, 0.03, 0, 0.06, 0.36); },
    'w-bunga'(g) { const l = lam(0x3fae55); torus(g, l, 0.47, 0.06, 0, -0.06, 0, PI / 2); const c = [0xff5fa2, 0xffffff, 0xffd23f, 0xb06cff]; for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, x = Math.sin(a) * 0.48, z = Math.cos(a) * 0.48, m = lam(c[i % 4]); for (let k = 0; k < 5; k++) { const b = k / 5 * PI * 2; part(g, lowBall(), m, 0.065, 0.065, 0.065, x + Math.cos(a) * Math.cos(b) * 0.085, 0.02 + Math.sin(b) * 0.085, z - Math.sin(a) * Math.cos(b) * 0.085); } part(g, lowBall(), lam(0xff9a1f), 0.055, 0.055, 0.055, x * 1.08, 0.02, z * 1.08); } },
    'w-peci'(g) { const b = lam(0x1b1830), t = lam(0xe9b45a); part(g, cyl(), b, 0.5, 0.32, 0.46, 0, 0.08, 0); part(g, ball(), b, 0.5, 0.06, 0.46, 0, 0.24, 0); for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2; part(g, box(), t, 0.05, 0.05, 0.02, Math.sin(a) * 0.505, -0.02, Math.cos(a) * 0.465, 0, a, PI / 4); } },
    'w-bajak'(g) { const b = lam(0x26203a), t = phong(0xffd23f), w = white(); part(g, ball(), b, 0.5, 0.3, 0.42, 0, 0.04, 0); part(g, ball(), b, 0.82, 0.34, 0.1, 0, 0.16, 0.34, -0.15); part(g, ball(), b, 0.82, 0.3, 0.1, 0, 0.14, -0.3, 0.15); part(g, box(), t, 1.15, 0.035, 0.03, 0, -0.03, 0.44); part(g, ball(), w, 0.13, 0.12, 0.05, 0, 0.2, 0.44); part(g, box(), w, 0.12, 0.08, 0.05, 0, 0.1, 0.44); both(s => { part(g, ball(), b, 0.035, 0.04, 0.03, 0.05 * s, 0.2, 0.48); part(g, box(), w, 0.34, 0.035, 0.03, 0, 0.06, 0.445, 0, 0, 0.45 * s); }); },
    'w-proyek'(g) { const y = phong(0xffc21a, { shininess: 80 }); part(g, ball(), y, 0.55, 0.4, 0.55, 0, 0, 0); part(g, cyl(), y, 0.6, 0.05, 0.6, 0, -0.06, 0.04); part(g, ball(), y, 0.4, 0.035, 0.26, 0, -0.06, 0.52); part(g, box(), y, 0.12, 0.06, 0.95, 0, 0.38, 0); both(s => part(g, box(), y, 0.06, 0.05, 0.8, 0.22 * s, 0.33, 0)); part(g, ball(), phong(0xdfe6f5), 0.13, 0.13, 0.08, 0, 0.17, 0.5); part(g, ball(), glow(0xfffbe0), 0.09, 0.09, 0.06, 0, 0.17, 0.55); },
    'w-sihir'(g) { const p = lam(0x5b2fd0), s = glow(0xffe14a); part(g, cyl(), p, 0.74, 0.04, 0.7, 0, -0.05, 0); part(g, cone(), p, 0.44, 0.7, 0.44, 0, 0.28, 0); part(g, cone(), p, 0.2, 0.4, 0.2, 0.09, 0.66, -0.03, 0, 0, -0.45); part(g, cyl(), lam(0xff5fa2), 0.43, 0.09, 0.43, 0, 0.0, 0); for (const [x, y, z] of [[0.1, 0.2, 0.31], [-0.15, 0.36, 0.2], [0.03, 0.5, 0.15], [0.26, 0.28, 0.18]]) { part(g, box(), s, 0.08, 0.03, 0.02, x, y, z); part(g, box(), s, 0.03, 0.08, 0.02, x, y, z); } }
  };
  const TOYS = {
    'w-pinguin'(g) { const b = lam(0x25305c), o = lam(0xff9a1f); part(g, ball(), b, 0.4, 0.52, 0.36, 0, 0.54, 0); part(g, ball(), white(), 0.29, 0.4, 0.14, 0, 0.48, 0.25); part(g, ball(), b, 0.3, 0.26, 0.28, 0, 1.02, 0); part(g, ball(), white(), 0.2, 0.15, 0.08, 0, 1.0, 0.23); face(g, 1.06, 0.27, 0.1, 0.05); part(g, cone(), o, 0.07, 0.16, 0.06, 0, 0.96, 0.36, PI / 2); both(s => { part(g, ball(), b, 0.08, 0.3, 0.16, 0.42 * s, 0.58, 0, 0, 0, 0.35 * s); part(g, ball(), o, 0.15, 0.05, 0.2, 0.17 * s, 0.05, 0.12); }); torus(g, lam(0xe8412f), 0.27, 0.06, 0, 0.84, 0, PI / 2); },
    'w-kelinci'(g) { const w = lam(0xfff1f6), p = lam(0xff9ab8); part(g, ball(), w, 0.36, 0.38, 0.33, 0, 0.36, 0); part(g, ball(), w, 0.33, 0.3, 0.3, 0, 0.86, 0.03); both(s => { part(g, ball(), w, 0.09, 0.32, 0.06, 0.14 * s, 1.28, 0, 0, 0, -0.16 * s); part(g, ball(), p, 0.05, 0.23, 0.03, 0.14 * s, 1.27, 0.045, 0, 0, -0.16 * s); part(g, ball(), w, 0.13, 0.1, 0.19, 0.2 * s, 0.08, 0.18); part(g, ball(), p, 0.07, 0.04, 0.03, 0.22 * s, 0.8, 0.27); }); face(g, 0.9, 0.28, 0.12, 0.055); part(g, ball(), p, 0.045, 0.035, 0.03, 0, 0.82, 0.34); part(g, cone(), lam(0xff8a1f), 0.08, 0.34, 0.08, 0, 0.42, 0.38, PI, 0, 0.5); part(g, ball(), lam(0x3fae55), 0.07, 0.06, 0.05, 0.08, 0.6, 0.38); g.children.forEach(m => { m.position.multiplyScalar(0.84); m.scale.multiplyScalar(0.84); }); },
    'w-badak'(g) { const c = lam(0x8d97ad), d = lam(0x6b748c), h = lam(0xf3ead2); part(g, ball(), c, 0.42, 0.38, 0.46, 0, 0.46, -0.05); both(s => { part(g, cyl(), d, 0.13, 0.26, 0.13, 0.22 * s, 0.13, 0.2); part(g, cyl(), d, 0.13, 0.26, 0.13, 0.22 * s, 0.13, -0.26); part(g, ball(), c, 0.09, 0.13, 0.05, 0.24 * s, 1.02, 0.14, 0, 0, -0.3 * s); }); part(g, ball(), c, 0.29, 0.28, 0.3, 0, 0.76, 0.3); part(g, ball(), d, 0.22, 0.17, 0.2, 0, 0.64, 0.52); part(g, cone(), h, 0.08, 0.3, 0.08, 0, 0.88, 0.64, 0.35); part(g, cone(), h, 0.06, 0.14, 0.06, 0, 0.98, 0.47, 0.2); face(g, 0.84, 0.51, 0.15, 0.045); },
    'w-orangutan'(g) { const o = lam(0xd2601a), f = lam(0xf0b98a); part(g, ball(), o, 0.42, 0.42, 0.36, 0, 0.42, 0); part(g, ball(), o, 0.34, 0.32, 0.3, 0, 0.94, 0); part(g, ball(), f, 0.27, 0.24, 0.14, 0, 0.9, 0.2); part(g, ball(), f, 0.17, 0.12, 0.1, 0, 0.81, 0.3); face(g, 0.97, 0.3, 0.09, 0.045); part(g, box(), lam(0x8c4a28), 0.14, 0.02, 0.02, 0, 0.78, 0.395); both(s => { part(g, ball(), o, 0.12, 0.38, 0.13, 0.45 * s, 0.46, 0.05, 0, 0, 0.35 * s); part(g, ball(), f, 0.1, 0.08, 0.1, 0.57 * s, 0.12, 0.1); part(g, ball(), o, 0.17, 0.13, 0.22, 0.2 * s, 0.1, 0.16); }); part(g, cone(), o, 0.12, 0.2, 0.12, 0, 1.3, 0); part(g, ball(), lam(0xffd23f), 0.05, 0.2, 0.05, 0.6, 0.32, 0.16, 0, 0, -0.7); },
    'w-kura'(g) { const s1 = lam(0x2f9b57), s2 = lam(0x8fd66a), y = lam(0xf3dc8a); part(g, ball(), s1, 0.48, 0.36, 0.5, 0, 0.36, -0.05); part(g, cyl(), y, 0.5, 0.08, 0.52, 0, 0.24, -0.05); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; part(g, lowBall(), lam(0x216e3e), 0.12, 0.08, 0.12, Math.sin(a) * 0.27, 0.6, Math.cos(a) * 0.27 - 0.05); } part(g, lowBall(), lam(0x216e3e), 0.14, 0.07, 0.14, 0, 0.7, -0.05); part(g, ball(), s2, 0.12, 0.2, 0.13, 0, 0.5, 0.45, 0.4); part(g, ball(), s2, 0.24, 0.22, 0.23, 0, 0.78, 0.52); face(g, 0.83, 0.71, 0.1, 0.05); both(s => { part(g, ball(), s2, 0.14, 0.08, 0.18, 0.36 * s, 0.08, 0.3); part(g, ball(), s2, 0.13, 0.08, 0.16, 0.34 * s, 0.08, -0.38); }); },
    'w-kodok'(g) { const n = lam(0x57c84d), l = lam(0xe6f7b8); part(g, ball(), n, 0.44, 0.36, 0.4, 0, 0.34, 0); part(g, ball(), l, 0.31, 0.27, 0.16, 0, 0.3, 0.28); part(g, ball(), n, 0.38, 0.26, 0.32, 0, 0.76, 0.04); both(s => { part(g, ball(), n, 0.13, 0.13, 0.12, 0.2 * s, 0.98, 0.1); part(g, ball(), white(), 0.09, 0.1, 0.06, 0.2 * s, 1.0, 0.19); part(g, ball(), ink(), 0.045, 0.06, 0.03, 0.2 * s, 1.0, 0.245); part(g, ball(), n, 0.2, 0.1, 0.24, 0.36 * s, 0.1, 0.12); part(g, ball(), lam(0xff9ab8), 0.06, 0.035, 0.03, 0.25 * s, 0.74, 0.31); }); part(g, box(), ink(), 0.34, 0.02, 0.02, 0, 0.7, 0.355); torus(g, phong(0xffd23f), 0.13, 0.035, 0, 1.06, -0.02, PI / 2); }
  };
  const TOOLS = { // unit wide like the pad: x from -1 to 1
    'w-sapu'(g, fur) { const y = lam(0xd9a441), r = lam(0xb5342c); for (let i = -8; i < 9; i++) part(g, box(), i % 2 ? y : lam(0xc08a2e), 0.1, 0.46, 0.1, i * 0.115, -0.02, 0.05 + (i % 3) * 0.02, 0, 0, i * 0.012); part(g, box(), r, 1.7, 0.08, 0.16, 0, 0.16, 0.05); part(g, box(), r, 1.6, 0.06, 0.15, 0, 0.26, 0.04); part(g, ball(), fur, 0.5, 0.18, 0.16, 0, 0.1, -0.12); },
    'w-bantal'(g, fur) { const w = lam(0xbfe3ff), b = lam(0x4f8fe0); part(g, ball(), w, 1.02, 0.32, 0.24, 0, 0, 0.02); both(s => both(t => part(g, ball(), w, 0.16, 0.12, 0.12, 0.88 * s, 0.2 * t, 0.02))); for (let i = -2; i < 3; i++) part(g, ball(), b, 0.05, 0.29 * Math.sqrt(1 - (i * 0.32) ** 2 * 0.8), 0.238 * Math.sqrt(1 - (i * 0.32) ** 2), i * 0.32, 0, 0.03); part(g, ball(), fur, 0.5, 0.18, 0.16, 0, 0, -0.18); },
    'w-ikan'(g, fur) { const c = phong(0xa9b8c9, { shininess: 80 }), d = lam(0x6c7f96); part(g, ball(), c, 0.78, 0.24, 0.16, 0.12, 0, 0.04); part(g, cone(), d, 0.28, 0.34, 0.06, -0.78, 0, 0.04, 0, 0, -PI / 2); part(g, box(), d, 0.4, 0.12, 0.03, 0.1, 0.24, 0.03, 0, 0, 0.1); part(g, ball(), white(), 0.09, 0.07, 0.04, 0.66, 0.05, 0.14); part(g, ball(), ink(), 0.045, 0.045, 0.03, 0.67, 0.05, 0.17); for (let i = 0; i < 4; i++) part(g, box(), d, 0.025, 0.24, 0.02, 0.34 - i * 0.17, 0, 0.195 - i * 0.012, 0, 0, 0.35); part(g, ball(), fur, 0.45, 0.17, 0.14, 0, 0, -0.14); },
    'w-centong'(g, fur) { const w = lam(0xe2b878), r = white(); part(g, ball(), w, 0.98, 0.3, 0.1, 0, 0.02, 0.04); part(g, box(), w, 0.2, 0.3, 0.1, 0, 0.28, 0.0); for (let i = 0; i < 14; i++) part(g, lowBall(), r, 0.13, 0.07, 0.07, ((i * 37) % 13 - 6) * 0.11, ((i * 23) % 7 - 3) * 0.055, 0.14 + (i % 3) * 0.02); part(g, ball(), fur, 0.5, 0.18, 0.15, 0, 0.06, -0.13); },
    'w-semangka'(g, fur) { const n = phong(0x2e9e4a), m = lam(0xeaf7c8), r = lam(0xff4f5e); for (const [k, q, z] of [[1, n, 0], [0.92, m, 0.03], [0.85, r, 0.06]]) { const h = new X.Mesh(new X.CylinderGeometry(1, 1, 1, 26, 1, false, -PI / 2, PI), q); h.scale.set(k, 0.2, k * 0.55); h.rotation.set(PI / 2, 0, 0); h.position.set(0, 0.24, z); h.castShadow = true; g.add(h); } for (let i = 0; i < 7; i++) part(g, lowBall(), ink(), 0.045, 0.05, 0.03, (i - 3) * 0.21, i % 2 ? 0.02 : 0.12, 0.17); part(g, ball(), fur, 0.45, 0.16, 0.14, 0, 0.05, -0.14); },
    'w-sikat'(g, fur) { const b = phong(0x19a7d8), w = white(); part(g, box(), b, 1.8, 0.2, 0.24, 0, 0.16, 0.0); both(s => part(g, cyl(), b, 0.12, 0.2, 0.12, 0.9 * s, 0.16, 0)); for (let i = 0; i < 13; i++) for (let k = 0; k < 2; k++) part(g, box(), i % 3 ? w : lam(0xffd23f), 0.09, 0.26, 0.08, (i - 6) * 0.14, -0.06, k * 0.11); part(g, ball(), fur, 0.5, 0.17, 0.16, 0, 0.16, -0.16); }
  };
  const plainId = id => (String(id).endsWith('+') ? id.slice(0, -1) : id), isGold = id => String(id).endsWith('+');
  const hat0 = M.hat, toy0 = M.toy, paw0 = M.paw;
  M.hat = id => { const k = plainId(id); let o; if (HATS[k]) { o = new X.Group(); HATS[k](o); M.bake(o); } else o = hat0(k); return isGold(id) ? M.gild(o) : o; };
  M.toy = id => { const k = plainId(id); let o; if (TOYS[k]) { o = new X.Group(); TOYS[k](o); M.bake(o); } else o = toy0(k); return isGold(id) ? M.gild(o) : o; };
  M.paw = (id, fur, pink, dark) => { const k = plainId(id); let o; if (TOOLS[k]) { o = new X.Group(); TOOLS[k](o, fur); } else o = paw0(k, fur, pink, dark); return isGold(id) ? M.gild(o) : o; };
  // gold fur keeps each cat's own pattern; gold rooms keep their backdrop
  const C = M.COATS; for (const [id, base, dark, belly, spot] of [['b-oren', '#ffb92e', '#c97700', '#fff3cf'], ['b-abu', '#e6cf8f', '#9a7a2c', '#fffbe8'], ['b-hitam', '#7a5200', '#3f2900', '#d9a62e'], ['b-telon', '#fff0b8', '#a86a00', '#ffffff'], ['b-emas', '#fff2c4', '#f0b400', '#ffffff']]) C[id + '+'] = { base, dark, belly, style: C[id].style, shine: true };
  const R = M.ROOMS, goldRoom = { 's-neon': ['#3a1a6e', '#ffb300'], 's-pasar': ['#5a1a1a', '#ffc53a'], 's-laut': ['#04466a', '#f2b632'], 's-angkasa': ['#120a30', '#e0a21f'] };
  for (const id in goldRoom) { const [sky, w] = goldRoom[id]; R[id + '+'] = Object.assign({}, R[id], { sky, wall: [R[id].wall[0], w], ray: '#ffe27a', body: '#f0b428', bodyDark: '#a86a08', trim: '#fff6cf', slide: '#ffd75a', hemi: ['#fff3d0', R[id].hemi[1]] }); }

  /* ---------- the arcade room: each about 1 wide, standing on y = 0, front to +z; wall pieces hang around y = 0 ---------- */
  const screen = (g, w, h, x, y, z, rx, f) => { const m = new X.Mesh(new X.PlaneGeometry(w, h), glow(0xffffff, { map: painted(128, Math.round(128 * h / w), f) })); m.position.set(x, y, z); m.rotation.x = rx || 0; g.add(m); return m; };
  const glass = (g, sx, sy, sz, x, y, z) => { const m = part(g, box(), new X.MeshPhongMaterial({ color: 0xcfefff, transparent: true, opacity: 0.22, shininess: 120, depthWrite: false }), sx, sy, sz, x, y, z); m.castShadow = false; return m; };
  const spin = (o, f) => { moves(o); o.userData.live = f; return o; };
  const star = (n, R1, R2) => { const s = new X.Shape(); for (let i = 0; i < n * 2; i++) { const a = i / n * PI + PI / 2, q = i % 2 ? R2 : R1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return s; };
  const neon = (g, pts, color, closed) => { const c = new X.CatmullRomCurve3(pts.map(p => new X.Vector3(p[0], p[1], p[2] || 0.06)), !!closed, 'catmullrom', 0.12); const m = new X.Mesh(new X.TubeGeometry(c, pts.length * 5, 0.028, 6, !!closed), glow(color)); g.add(m); return m; };
  const ROOM = {
    'r-capit'(g) { const p = phong(0xff4f9a), y = phong(0xffd23f); part(g, box(), p, 0.92, 0.6, 0.86, 0, 0.3, 0); part(g, box(), y, 0.96, 0.06, 0.9, 0, 0.62, 0); glass(g, 0.86, 0.72, 0.8, 0, 1.0, 0); both(s => both(t => part(g, box(), p, 0.06, 0.74, 0.06, 0.43 * s, 1.0, 0.39 * t))); part(g, box(), p, 0.96, 0.24, 0.9, 0, 1.46, 0); for (let i = 0; i < 9; i++) part(g, lowBall(), lam([0x19c8f0, 0xffe14a, 0x57c84d, 0xb06cff, 0xff8a1f][i % 5]), 0.13, 0.13, 0.13, (i % 3 - 1) * 0.25, 0.76 + (i % 2) * 0.05, (Math.floor(i / 3) - 1) * 0.23); part(g, box(), lam(0x2a1850), 0.3, 0.2, 0.04, 0.22, 0.22, 0.42); part(g, box(), y, 0.34, 0.05, 0.16, -0.18, 0.66, 0.46); part(g, lowBall(), phong(0xe4202c), 0.05, 0.05, 0.05, -0.24, 0.74, 0.47); for (let i = 0; i < 5; i++) part(g, lowBall(), glow(i % 2 ? 0xffffff : 0xffe14a), 0.04, 0.04, 0.04, (i - 2) * 0.19, 1.46, 0.46);
      const c = new X.Group(), m = phong(0xc9d4e6); part(c, cyl(), m, 0.02, 0.3, 0.02, 0, 0.1, 0); part(c, ball(), m, 0.08, 0.05, 0.08, 0, -0.06, 0); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; part(c, box(), m, 0.03, 0.16, 0.03, Math.sin(a) * 0.08, -0.14, Math.cos(a) * 0.08, Math.cos(a) * -0.4, 0, Math.sin(a) * 0.4); } c.position.set(0, 1.22, 0); g.add(spin(M.bake(c), (o, t) => { o.position.x = Math.sin(t * 0.7) * 0.24; o.position.z = Math.cos(t * 0.5) * 0.16; })); },
    'r-balap'(g) { const r = phong(0xe4202c), d = phong(0x2a2440); part(g, box(), d, 0.7, 0.1, 1.2, 0, 0.06, 0.05); part(g, box(), r, 0.5, 0.16, 0.46, 0, 0.3, 0.38); part(g, box(), r, 0.5, 0.6, 0.12, 0, 0.58, 0.6, 0.18); part(g, box(), d, 0.4, 0.2, 0.3, 0, 0.18, 0.38); part(g, box(), r, 0.86, 1.0, 0.3, 0, 0.55, -0.42); part(g, box(), r, 0.96, 0.7, 0.34, 0, 1.22, -0.42); screen(g, 0.8, 0.5, 0, 1.22, -0.245, 0, (c, w, h) => { c.fillStyle = '#1b1250'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff7a3d'; c.beginPath(); c.arc(w / 2, h * 0.5, 16, PI, 0); c.fill(); c.fillStyle = '#3a3358'; c.beginPath(); c.moveTo(w * 0.46, h * 0.5); c.lineTo(w * 0.54, h * 0.5); c.lineTo(w, h); c.lineTo(0, h); c.fill(); c.fillStyle = '#ffe14a'; for (let i = 0; i < 4; i++) c.fillRect(w / 2 - 1 - i, h * (0.55 + i * 0.12), 2 + i * 2, 5); c.fillStyle = '#19c8f0'; c.fillRect(w * 0.6, h * 0.76, 22, 12); }); torus(g, d, 0.15, 0.03, 0, 0.78, -0.16, -0.3); part(g, box(), d, 0.26, 0.03, 0.03, 0, 0.78, -0.16); part(g, box(), glow(0xffe14a), 0.8, 0.07, 0.02, 0, 1.5, -0.24); },
    'r-tari'(g) { const d = phong(0x2a2440); part(g, box(), d, 1.0, 0.12, 0.9, 0, 0.06, 0.12); const col = [0xff4f9a, 0x19c8f0, 0xffe14a, 0x57c84d]; [[0, -0.27], [-0.3, 0], [0.3, 0], [0, 0.27]].forEach((q, i) => { part(g, box(), glow(col[i]), 0.26, 0.03, 0.24, q[0], 0.13, q[1] + 0.12); part(g, cone(), glow(0xffffff), 0.07, 0.02, 0.07, q[0], 0.155, q[1] + 0.12); }); part(g, box(), phong(0x7a3cff), 0.9, 1.3, 0.2, 0, 0.65, -0.42); part(g, box(), phong(0x7a3cff), 1.0, 0.72, 0.26, 0, 1.36, -0.42); screen(g, 0.84, 0.54, 0, 1.36, -0.285, 0, (c, w, h) => { c.fillStyle = '#12083a'; c.fillRect(0, 0, w, h); ['#ff4f9a', '#19c8f0', '#ffe14a', '#57c84d'].forEach((k, i) => { c.fillStyle = k; for (let j = 0; j < 3; j++) { const x = 18 + i * 30, y = (i * 29 + j * 34) % h; c.beginPath(); c.moveTo(x, y - 9); c.lineTo(x + 10, y + 5); c.lineTo(x - 10, y + 5); c.fill(); } }); }); both(s => { part(g, box(), glow(0x19c8f0), 0.04, 1.6, 0.04, 0.48 * s, 0.86, -0.3); part(g, cyl(), phong(0xd7dcf0), 0.025, 0.7, 0.025, 0.44 * s, 0.45, 0.5); }); part(g, box(), phong(0xd7dcf0), 0.9, 0.04, 0.04, 0, 0.8, 0.5); },
    'r-hoki'(g) { const b = phong(0x1c5fd0); part(g, box(), b, 0.92, 0.2, 1.1, 0, 0.62, 0); part(g, box(), glow(0xe9f7ff), 0.8, 0.02, 0.98, 0, 0.73, 0); part(g, box(), glow(0xff4f6a), 0.8, 0.022, 0.03, 0, 0.732, 0); both(s => { part(g, box(), phong(0xffd23f), 0.06, 0.1, 1.12, 0.45 * s, 0.76, 0); part(g, box(), phong(0xffd23f), 0.92, 0.1, 0.06, 0, 0.76, 0.54 * s); part(g, box(), lam(0x2a1850), 0.3, 0.07, 0.03, 0, 0.75, 0.572 * s); both(t => part(g, box(), b, 0.12, 0.54, 0.12, 0.36 * s, 0.27, 0.42 * t)); }); for (const [z, c] of [[-0.32, 0xe4202c], [0.34, 0x57c84d]]) { part(g, cyl(), phong(c), 0.1, 0.04, 0.1, 0.1 * Math.sign(z), 0.76, z); part(g, cyl(), phong(c), 0.04, 0.1, 0.04, 0.1 * Math.sign(z), 0.81, z); }
      g.add(spin(part(new X.Group(), cyl(), phong(0xff7a1a), 0.06, 0.02, 0.06, 0, 0.75, 0), (o, t) => { const a = t * 0.55 % 2, b2 = t * 0.83 % 2; o.position.x = (Math.abs(a - 1) - 0.5) * 0.6; o.position.z = (Math.abs(b2 - 1) - 0.5) * 0.76; })); },
    'r-bola'(g) { const o = phong(0xff7a1a), d = phong(0x2a2440); part(g, box(), o, 0.8, 0.5, 1.1, 0, 0.25, 0.05); part(g, box(), d, 0.7, 0.04, 0.8, 0, 0.52, 0.12, 0.12); both(s => part(g, box(), o, 0.05, 0.3, 1.0, 0.39 * s, 0.62, 0.05)); part(g, box(), o, 0.8, 1.2, 0.1, 0, 1.0, -0.48); part(g, box(), white(), 0.6, 0.42, 0.04, 0, 1.32, -0.41); part(g, box(), lam(0xe4202c), 0.24, 0.18, 0.045, 0, 1.28, -0.405); torus(g, phong(0xe4202c), 0.15, 0.02, 0, 1.18, -0.24, PI / 2); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; part(g, box(), white(), 0.012, 0.2, 0.012, Math.sin(a) * 0.125, 1.08, -0.24 + Math.cos(a) * 0.125); } for (const [x, z] of [[-0.18, 0.4], [0.06, 0.44], [0.24, 0.3]]) part(g, ball(), lam(0xe8792b), 0.11, 0.11, 0.11, x, 0.62, z); part(g, box(), glow(0xffe14a), 0.5, 0.12, 0.03, 0, 1.6, -0.45);
      g.add(spin(part(new X.Group(), ball(), lam(0xe8792b), 0.1, 0.1, 0.1), (q, t) => { const u = (t * 0.45) % 1; q.visible = u < 0.7; const k = u / 0.7; q.position.set(0, 0.7 + k * 0.6 + Math.sin(k * PI) * 0.55, 0.4 - k * 0.64); })); },
    'r-pinbal'(g) { const p = phong(0x7a3cff), d = phong(0x2a2440); part(g, box(), p, 0.62, 0.26, 1.1, 0, 0.68, 0.05, 0.1); screen(g, 0.54, 0.98, 0, 0.822, 0.05, -PI / 2 + 0.1, (c, w, h) => { c.fillStyle = '#1b0d4a'; c.fillRect(0, 0, w, h); c.fillStyle = '#5b2fd0'; c.beginPath(); c.arc(w / 2, h * 0.3, 44, 0, 7); c.fill(); for (const [x, y, k] of [[0.35, 0.24, '#ff4f9a'], [0.65, 0.24, '#19c8f0'], [0.5, 0.38, '#ffe14a']]) { c.fillStyle = '#fff'; c.beginPath(); c.arc(w * x, h * y, 15, 0, 7); c.fill(); c.fillStyle = k; c.beginPath(); c.arc(w * x, h * y, 11, 0, 7); c.fill(); } c.fillStyle = '#ffe14a'; c.beginPath(); c.moveTo(20, h * 0.8); c.lineTo(52, h * 0.88); c.lineTo(20, h * 0.84); c.moveTo(w - 20, h * 0.8); c.lineTo(w - 52, h * 0.88); c.lineTo(w - 20, h * 0.84); c.fill(); c.fillStyle = '#57c84d'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(16 + i * 24, h * 0.6, 5, 0, 7); c.fill(); } }); both(s => { part(g, box(), phong(0xffd23f), 0.04, 0.06, 1.12, 0.31 * s, 0.84, 0.05, 0.1); both(t => part(g, box(), d, 0.07, 0.56, 0.07, 0.25 * s, 0.28, 0.05 + 0.44 * t)); }); part(g, box(), p, 0.72, 0.62, 0.2, 0, 1.24, -0.48); screen(g, 0.62, 0.5, 0, 1.24, -0.375, 0, (c, w, h) => { c.fillStyle = '#ff4f9a'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe14a'; for (let i = 0; i < 10; i++) { c.save(); c.translate(w / 2, h * 0.62); c.rotate(i / 10 * 6.283); c.fillRect(-5, 20, 10, 80); c.restore(); } c.fillStyle = '#1b0d4a'; c.font = M.font(34); c.textAlign = 'center'; c.fillText('TING!', w / 2, h * 0.7); }); },
    'r-palu'(g) { const n = phong(0x2f9b57), y = phong(0xffd23f); part(g, box(), n, 0.96, 0.62, 0.9, 0, 0.31, 0.05); part(g, box(), y, 0.98, 0.05, 0.92, 0, 0.64, 0.05); part(g, box(), n, 0.96, 0.9, 0.14, 0, 1.0, -0.4); screen(g, 0.8, 0.5, 0, 1.14, -0.325, 0, (c, w, h) => { c.fillStyle = '#ffe9a8'; c.fillRect(0, 0, w, h); c.fillStyle = '#e4202c'; c.beginPath(); c.arc(w / 2, h * 0.52, 26, PI, 0); c.fill(); c.fillStyle = '#fff'; for (const [x, y2] of [[-12, -8], [6, -14], [14, -4]]) { c.beginPath(); c.arc(w / 2 + x, h * 0.52 + y2, 4, 0, 7); c.fill(); } c.fillStyle = '#fff3d8'; c.fillRect(w / 2 - 10, h * 0.52, 20, 20); }); const H = [[-0.28, -0.1], [0.28, -0.1], [0, 0.1], [-0.28, 0.3], [0.28, 0.3]]; H.forEach(([x, z], i) => { part(g, cyl(), lam(0x1c1230), 0.12, 0.02, 0.12, x, 0.67, z); const q = new X.Group(); part(q, cyl(), lam(0xfff3d8), 0.05, 0.16, 0.05, 0, 0.02, 0); part(q, ball(), lam(0xe4202c), 0.11, 0.08, 0.11, 0, 0.12, 0); part(q, lowBall(), white(), 0.025, 0.02, 0.025, 0.04, 0.18, 0.05); part(q, lowBall(), white(), 0.02, 0.02, 0.02, -0.05, 0.17, 0.04); q.position.set(x, 0.66, z); g.add(spin(M.bake(q), (o, t) => { const u = Math.sin(t * 1.6 + i * 2.4); o.position.y = 0.52 + Math.max(0, u) * 0.18; o.visible = u > -0.1; })); }); part(g, cyl(), lam(0xb5793a), 0.03, 0.5, 0.03, 0.5, 0.78, 0.36, 0, 0, -0.5); part(g, cyl(), lam(0xff4f9a), 0.1, 0.24, 0.1, 0.62, 1.0, 0.36, PI / 2, 0, 0); },
    'r-gubrak'(g) { const b = phong(0x19c8f0), y = phong(0xffd23f); part(g, box(), b, 0.96, 0.56, 0.96, 0, 0.28, 0); part(g, cyl(), y, 0.5, 0.06, 0.5, 0, 0.59, 0); const q = new X.Group(); part(q, cyl(), phong(0x3a1a6e), 0.44, 0.03, 0.44, 0, 0, 0); const c = [0xe4202c, 0x57c84d, 0xffa51f, 0x2f9bff, 0xb06cff]; for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, r = i % 2 ? 0.34 : 0.22; part(q, cyl(), lam(0xffffff), 0.055, 0.06, 0.055, Math.sin(a) * r, 0.045, Math.cos(a) * r); part(q, cone(), lam(c[i % 5]), 0.055, 0.06, 0.055, Math.sin(a) * r, 0.105, Math.cos(a) * r); } part(q, ball(), y, 0.08, 0.08, 0.08, 0, 0.04, 0); q.position.y = 0.64; g.add(spin(M.bake(q), (o, t) => { o.rotation.y = -t * 0.9; })); const d = part(g, ball(), new X.MeshPhongMaterial({ color: 0xcfefff, transparent: true, opacity: 0.18, shininess: 120, depthWrite: false }), 0.5, 0.46, 0.5, 0, 0.62, 0); d.castShadow = false; part(g, box(), phong(0xff4f9a), 0.2, 0.3, 0.06, 0, 0.36, 0.49); part(g, box(), phong(0x7a3cff), 0.96, 0.3, 0.1, 0, 1.38, -0.42); both(s => part(g, box(), b, 0.07, 0.9, 0.07, 0.44 * s, 0.95, -0.42)); screen(g, 0.88, 0.24, 0, 1.38, -0.365, 0, (k, w, h) => { k.fillStyle = '#4a0fb0'; k.fillRect(0, 0, w, h); k.fillStyle = '#ffe14a'; k.font = M.font(24); k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('GUBRAK!', w / 2, h / 2 + 1); }); },
    'l-lantai'(g) { part(g, cyl(), phong(0x2a2440), 0.22, 0.05, 0.22, 0, 0.03, 0); part(g, cyl(), phong(0xd7dcf0), 0.025, 1.2, 0.025, 0, 0.62, 0); part(g, cyl(), glow(0xffe9a8), 0.24, 0.3, 0.24, 0, 1.32, 0); part(g, cyl(), lam(0xff8a5c), 0.26, 0.04, 0.26, 0, 1.17, 0); part(g, cyl(), lam(0xff8a5c), 0.26, 0.04, 0.26, 0, 1.48, 0); },
    'l-lava'(g) { const p = phong(0x7a3cff); part(g, cyl(), p, 0.24, 0.3, 0.24, 0, 0.15, 0); part(g, cyl(), p, 0.17, 0.16, 0.17, 0, 1.24, 0); const t0 = part(g, cyl(), new X.MeshPhongMaterial({ color: 0xff9ad5, transparent: true, opacity: 0.4, emissive: 0x801a50, depthWrite: false }), 0.2, 0.9, 0.2, 0, 0.74, 0); t0.castShadow = false; for (let i = 0; i < 4; i++) g.add(spin(part(new X.Group(), ball(), glow([0xff4f9a, 0xff7a3d][i % 2]), 0.09, 0.11, 0.09), (o, t) => { const u = (t * 0.09 * (1 + i * 0.2) + i * 0.27) % 1, k = 0.5 - Math.cos(u * PI * 2) * 0.5; o.position.set(Math.sin(t * 0.5 + i * 2) * 0.06, 0.4 + k * 0.68, Math.cos(t * 0.4 + i) * 0.06); o.scale.set(0.08 + (i % 3) * 0.015, 0.1 + Math.abs(k - 0.5) * 0.05, 0.08 + (i % 3) * 0.015); })); },
    'l-disko'(g) { const s = phong(0xd7dcf0); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; part(g, cyl(), s, 0.025, 0.5, 0.025, Math.sin(a) * 0.14, 0.2, Math.cos(a) * 0.14, Math.cos(a) * -0.6, 0, Math.sin(a) * 0.6); } part(g, cyl(), s, 0.025, 0.7, 0.025, 0, 0.7, 0); const b = new X.Group(), geo = new X.SphereGeometry(0.34, 14, 10).toNonIndexed(), n = geo.attributes.position.count, col = [], c = new X.Color(); geo.computeVertexNormals(); for (let i = 0; i < n; i++) { const f = Math.floor(i / 6); c.set([0xffffff, 0x9fe8ff, 0xff9ad5, 0xffe9a8, 0xc9b4ff][(f * 7 + (f >> 2)) % 5]); col.push(c.r, c.g, c.b); } geo.setAttribute('color', new X.Float32BufferAttribute(col, 3)); const m = new X.Mesh(geo, new X.MeshPhongMaterial({ vertexColors: true, shininess: 140, specular: 0xffffff, flatShading: true })); m.castShadow = true; b.add(m); b.position.y = 1.3; g.add(spin(b, (o, t) => { o.rotation.y = t * 0.8; })); },
    'l-bohlam'(g) { const w = lam(0x2a1850), n = 9; let q = null; for (let i = 0; i < n; i++) { const u = i / (n - 1), x = (u - 0.5) * 1.06, y = 0.22 - Math.sin(u * PI * 2 % PI) * 0.18; if (q) { const L = Math.hypot(x - q[0], y - q[1]); part(g, box(), w, L, 0.018, 0.018, (x + q[0]) / 2, (y + q[1]) / 2 + 0.05, 0.05, 0, 0, Math.atan2(y - q[1], x - q[0])); } q = [x, y]; const b = part(new X.Group(), lowBall(), glow([0xffe14a, 0xff4f9a, 0x19c8f0, 0x57c84d][i % 4]), 0.055, 0.075, 0.055, x, y - 0.02, 0.06); b.castShadow = false; g.add(spin(b, (o, t) => { const k = Math.sin(t * 2 + i * 1.7) > -0.3 ? 1 : 0.75; o.scale.set(0.055 * k, 0.075 * k, 0.055 * k); })); } },
    'l-bintang'(g) { const pts = []; for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 + PI / 2, r = i % 2 ? 0.17 : 0.4; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } neon(g, pts, 0xffe14a, true); neon(g, pts.map(p => [p[0] * 0.62, p[1] * 0.62]), 0xff4f9a, true); },
    'l-kucing'(g) { neon(g, [[-0.32, 0.36], [-0.12, 0.2], [0.12, 0.2], [0.32, 0.36], [0.36, 0], [0.24, -0.26], [0, -0.32], [-0.24, -0.26], [-0.36, 0]], 0xff9330, true); both(s => { const e = []; for (let i = 0; i < 6; i++) { const a = i / 5 * PI; e.push([0.15 * s + Math.cos(a) * 0.07, Math.sin(a) * 0.07]); } neon(g, e, 0x7df0ff); neon(g, [[0.2 * s, -0.12], [0.48 * s, -0.06]], 0xffffff); neon(g, [[0.2 * s, -0.17], [0.46 * s, -0.2]], 0xffffff); neon(g, [[0, -0.12], [0.06 * s, -0.18], [0.13 * s, -0.14]], 0xff4f9a); }); },
    'l-lampion'(g) { both(s => { const x = 0.26 * s, y = 0.03 * s, r = phong(0xe4202c, { emissive: 0x5a0a08 }), t = phong(0xffd23f); part(g, box(), lam(0x2a1850), 0.012, 0.3, 0.012, x, 0.32 + y, 0.2); part(g, ball(), r, 0.2, 0.17, 0.2, x, 0.04 + y, 0.2); for (let i = 0; i < 8; i++) { const a = i / 8 * PI; const o = torus(g, lam(0xb01520), 0.2, 0.008, x, 0.04 + y, 0.2, 0, a); o.scale.y = 0.86; o.castShadow = false; } part(g, cyl(), t, 0.09, 0.05, 0.09, x, 0.21 + y, 0.2); part(g, cyl(), t, 0.09, 0.05, 0.09, x, -0.13 + y, 0.2); for (let i = -1; i < 2; i++) part(g, box(), t, 0.015, 0.16, 0.015, x + i * 0.03, -0.23 + y, 0.2); }); },
    'd-tanaman'(g) { part(g, cyl(), lam(0xe07a4a), 0.24, 0.32, 0.24, 0, 0.16, 0); part(g, cyl(), lam(0xc4602f), 0.27, 0.07, 0.27, 0, 0.32, 0); part(g, cyl(), lam(0x4a2c18), 0.22, 0.02, 0.22, 0, 0.36, 0); const n = [lam(0x2f9b57), lam(0x3fb868), lam(0x237a43)]; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.16 + (i % 3) * 0.1, h = 0.75 + (i * 5 % 7) * 0.09; part(g, cyl(), n[2], 0.014, h - 0.35, 0.014, Math.sin(a) * r * 0.5, 0.35 + (h - 0.35) / 2, Math.cos(a) * r * 0.5, Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3); part(g, ball(), n[i % 3], 0.17, 0.03, 0.24, Math.sin(a) * r * 1.25, h, Math.cos(a) * r * 1.25, 0.5, a, 0); } },
    'd-sofa'(g) { const c = lam(0xff5f7a), d = lam(0xd9405c); part(g, box(), c, 1.05, 0.26, 0.62, 0, 0.24, 0.06); both(s => { part(g, ball(), c, 0.13, 0.24, 0.36, 0.5 * s, 0.38, 0.06); part(g, ball(), d, 0.25, 0.1, 0.28, 0.24 * s, 0.4, 0.12); part(g, cyl(), lam(0x5e3214), 0.03, 0.12, 0.03, 0.42 * s, 0.06, 0.28); part(g, cyl(), lam(0x5e3214), 0.03, 0.12, 0.03, 0.42 * s, 0.06, -0.2); }); part(g, ball(), c, 0.54, 0.38, 0.16, 0, 0.56, -0.24); part(g, ball(), lam(0xffe14a), 0.17, 0.16, 0.07, -0.28, 0.56, 0.0, -0.3, 0, 0.3); },
    'd-kulkas'(g) { const r = phong(0x19a77a); part(g, box(), r, 0.72, 1.5, 0.6, 0, 0.76, -0.05); part(g, box(), lam(0x0c3f33), 0.6, 1.0, 0.03, 0, 0.72, 0.255); for (let y = 0; y < 3; y++) { part(g, box(), white(), 0.58, 0.02, 0.08, 0, 0.3 + y * 0.32, 0.29); for (let i = 0; i < 5; i++) { part(g, cyl(), lam([0xb5682a, 0xe8a13a, 0xc9512f][(i + y) % 3]), 0.042, 0.17, 0.042, (i - 2) * 0.115, 0.4 + y * 0.32, 0.29); part(g, cyl(), white(), 0.025, 0.04, 0.025, (i - 2) * 0.115, 0.5 + y * 0.32, 0.29); } } glass(g, 0.6, 1.02, 0.02, 0, 0.72, 0.35); part(g, box(), phong(0xd7dcf0), 0.03, 0.3, 0.04, 0.29, 0.78, 0.37); screen(g, 0.66, 0.2, 0, 1.37, 0.26, 0, (c, w, h) => { c.fillStyle = '#ffe14a'; c.fillRect(0, 0, w, h); c.fillStyle = '#0c3f33'; c.font = M.font(24); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ES TEH', w / 2, h / 2 + 1); }); },
    'd-kado'(g) { const k = [[0, 0.25, 0, 0.5, 0xff4f9a, 0xffe14a], [-0.3, 0.17, 0.34, 0.34, 0x19c8f0, 0xffffff], [0.3, 0.19, 0.3, 0.38, 0xffd23f, 0xe4202c], [0.02, 0.68, 0, 0.36, 0x7a3cff, 0x57c84d]]; for (const [x, y, z, s, a, b] of k) { const c = lam(a), r = phong(b); part(g, box(), c, s, s, s, x, y, z); part(g, box(), r, s * 1.02, s * 1.02, s * 0.18, x, y, z); part(g, box(), r, s * 0.18, s * 1.02, s * 1.02, x, y, z); both(t => torus(g, r, s * 0.16, s * 0.045, x + t * s * 0.15, y + s * 0.6, z, 0, 0, 0)); } },
    'd-akuarium'(g) { const w = lam(0x7a4a28); part(g, box(), w, 0.96, 0.5, 0.5, 0, 0.25, 0); part(g, box(), lam(0x5e3214), 1.0, 0.04, 0.54, 0, 0.52, 0); part(g, box(), lam(0xf3dc8a), 0.88, 0.06, 0.42, 0, 0.58, 0); const q = part(g, box(), new X.MeshPhongMaterial({ color: 0x3fc8ff, transparent: true, opacity: 0.36, shininess: 120, depthWrite: false }), 0.92, 0.62, 0.46, 0, 0.86, 0); q.castShadow = false; part(g, box(), phong(0x2a2440), 0.96, 0.06, 0.5, 0, 1.2, 0); for (let i = 0; i < 3; i++) part(g, ball(), lam(0x3fae55), 0.03, 0.16 + i * 0.04, 0.03, -0.34 + i * 0.09, 0.74, -0.1); part(g, ball(), lam(0xff8a5c), 0.1, 0.08, 0.08, 0.32, 0.64, -0.06); for (let i = 0; i < 3; i++) { const f = new X.Group(), m = lam([0xff7a1a, 0xffe14a, 0xff4f9a][i]); part(f, ball(), m, 0.09, 0.055, 0.03); part(f, cone(), m, 0.05, 0.08, 0.02, -0.1, 0, 0, 0, 0, -PI / 2); part(f, lowBall(), ink(), 0.014, 0.014, 0.036, 0.05, 0.012, 0); g.add(spin(M.bake(f), (o, t) => { const a = t * (0.5 + i * 0.13) + i * 2; o.position.set(Math.sin(a) * 0.3, 0.76 + i * 0.13 + Math.sin(t + i) * 0.02, Math.cos(a) * 0.1); o.rotation.y = Math.cos(a) > 0 ? 0 : PI; })); } },
    'd-patung'(g) { part(g, box(), lam(0xe9e4f5), 0.74, 0.3, 0.7, 0, 0.15, 0); part(g, box(), lam(0xcfc6e6), 0.84, 0.06, 0.8, 0, 0.03, 0); part(g, box(), phong(0xffd23f), 0.4, 0.12, 0.02, 0, 0.16, 0.36); const c = M.cat('b-emas', 't-mahkota', 'c-cakar'); c.links.forEach(m => (m.visible = false)); c.paw.visible = false; c.tail.forEach((m, i) => { const u = i / 8; m.position.set(0.3 + u * 0.5, 0.2 + Math.sin(u * 2.6) * 0.75, -0.45); }); M.gild(c.root); c.root.scale.setScalar(0.5); c.root.position.set(0, 0.3, -0.02); g.add(c.root); },
    'd-poster'(g) { part(g, box(), lam(0x5e3214), 0.8, 0.94, 0.05, 0, 0, 0.03); screen(g, 0.7, 0.84, 0, 0, 0.062, 0, (c, w, h) => { c.fillStyle = '#ffd98a'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff6a4a'; c.beginPath(); c.arc(w * 0.62, h * 0.32, 24, 0, 7); c.fill(); ['#0b84b8', '#1fb6d9', '#8fe9f2'].forEach((k, i) => { c.fillStyle = k; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 8) c.lineTo(x, h * (0.52 + i * 0.15) + Math.sin(x / 14 + i * 1.6) * 9); c.lineTo(w, h); c.fill(); }); c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(w * 0.3, h * 0.58, 17, 2.6, 5.9); c.stroke(); }); },
    'd-jam'(g) { part(g, cyl(), phong(0xff4f9a), 0.36, 0.08, 0.36, 0, 0, 0.05, PI / 2); part(g, cyl(), white(), 0.3, 0.09, 0.3, 0, 0, 0.055, PI / 2); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; part(g, box(), ink(), 0.02, i % 3 ? 0.04 : 0.07, 0.01, Math.sin(a) * 0.25, Math.cos(a) * 0.25, 0.105, 0, 0, -a); } const hand = (len, wid, speed) => { const h = new X.Group(); part(h, box(), ink(), wid, len, 0.01, 0, len / 2 - 0.02, 0); h.position.z = 0.115; g.add(spin(M.bake(h), o => { const d = new Date(), m = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; o.rotation.z = -m / speed * PI * 2; })); }; hand(0.17, 0.035, 720); hand(0.24, 0.022, 60); part(g, lowBall(), phong(0xe4202c), 0.03, 0.03, 0.03, 0, 0, 0.12); }
  };
  M.furni = function (id) { // still parts are joined; parts that move keep a small function of time in userData.live
    const g = new X.Group(); if (ROOM[id]) ROOM[id](g); M.bake(g); const live = []; g.traverse(o => { if (o.userData.live) live.push(o); }); g.userData.moving = live; for (const o of live) o.userData.live(o, 1.3); return g;
  };
  M.known = { hats: Object.keys(HATS), toys: Object.keys(TOYS), tools: Object.keys(TOOLS), room: Object.keys(ROOM) };
  void F;
})();

;
/* Scene, camera, lights and everything that moves on screen. Reads the sim, never changes it. */
(function () {
  const G = globalThis.G, T = G.T, X = globalThis.THREE, M = G.models;
  const part = M.part, TAU = Math.PI * 2;
  const phong = (c, o) => new X.MeshPhongMaterial(Object.assign({ color: c, shininess: 50, specular: 0x444444 }, o));
  const lam = (c, o) => new X.MeshLambertMaterial(Object.assign({ color: c }, o));
  const glow = (c, o) => new X.MeshBasicMaterial(Object.assign({ color: c }, o));

  class View {
    constructor(canvasEl, opts) {
      opts = opts || {};
      this.calm = !!opts.calm;                       // reduced motion
      const r = (this.r = new X.WebGLRenderer(Object.assign({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' }, opts.gl ? { context: opts.gl } : {})));
      r.shadowMap.enabled = true; r.shadowMap.type = X.PCFShadowMap;
      this.scene = new X.Scene();
      this.cam = new X.PerspectiveCamera(45, 0.5, 0.5, 60);
      this.camPos = new X.Vector3(0, 6.6, 5.2); this.camLook = new X.Vector3(0, 0, 0.35);  // set once, never moved in play
      this.t = 0;
      this.hemi = new X.HemisphereLight(0xffffff, 0x7a3cff, 1.7); this.scene.add(this.hemi);
      const key = (this.key = new X.DirectionalLight(0xfff4e0, 2.3)); key.position.set(-2.6, 8, 5.5); key.target.position.set(0, 0, 0.6);
      key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
      Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.8, bottom: -4.4, near: 2, far: 16 }); key.shadow.bias = -0.0012; key.shadow.normalBias = 0.02;
      this.scene.add(key, key.target);
      const rim = new X.DirectionalLight(0xffa8e0, 0.8); rim.position.set(4, 3, -3); this.scene.add(rim);

      this.rolls = M.rolls(this.scene);
      this.price = M.price(); this.scene.add(this.price);
      this.crown = new X.Group(); this.crown.add(M.crown(1.05)); this.scene.add(this.crown); this.crownId = 0; this.hop = null;
      this.loot = new X.Group(); this.loot.add(M.crown(1.05)); this.loot.visible = false; this.scene.add(this.loot); this.lootPrice = M.price(); this.scene.add(this.lootPrice); this.lootV = 0;   // the other player's crown, stolen for a while
      this.jolt = { t: 9, x: 0, z: 0 }; this.shakeM = new X.Matrix4(); this.shakeE = new X.Euler();
      this.special = new Map();                      // piece id -> mesh (power drums, cactus)
      this.seen = new Map();                         // piece id -> time it first showed
      this.m4 = new X.Matrix4(); this.p3 = new X.Vector3(); this.q4 = new X.Quaternion(); this.s3 = new X.Vector3(1, 1, 1);
      this.look = { x: 0, y: 0 }; this.mood = 'biasa'; this.moodT = 0; this.wave = 0;
      this.makeParticles();
      this.setTheme('s-neon'); this.setCat('b-oren', null, 'c-cakar'); this.setToys([]);
    }

    /* ---------- building ---------- */
    setTheme(id) {
      if (this.themeId === id) return; this.themeId = id;
      const R = (this.room = M.ROOMS[id] || M.ROOMS['s-neon']);
      if (this.roomG) { this.scene.remove(this.roomG); this.roomG.traverse(o => { if (o.material && o.material.map) o.material.map.dispose(); if (o.material) o.material.dispose(); }); }
      const g = (this.roomG = new X.Group()), st = new X.Group(); this.scene.add(g); g.add(st);
      this.scene.background = new X.Color(R.sky);
      this.hemi.color.set(R.hemi[0]); this.hemi.groundColor.set(R.hemi[1]);

      // back wall: rays bursting from behind the cat
      const k = M.canvas(1024, 1024), c = k.getContext('2d');
      const lg = c.createLinearGradient(0, 0, 0, 1024); lg.addColorStop(0, R.wall[0]); lg.addColorStop(1, R.wall[1]); c.fillStyle = lg; c.fillRect(0, 0, 1024, 1024);
      c.fillStyle = R.ray; c.globalAlpha = id === 's-pasar' ? 0.95 : 0.55;
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + 0.1; c.beginPath(); c.moveTo(512, 600); c.lineTo(512 + Math.cos(a) * 1300, 600 + Math.sin(a) * 1300); c.lineTo(512 + Math.cos(a + 0.196) * 1300, 600 + Math.sin(a + 0.196) * 1300); c.fill(); }
      c.globalAlpha = 1;
      if (R.extra === 'bintang') { c.fillStyle = '#fff'; for (let i = 0; i < 150; i++) { c.globalAlpha = 0.3 + (i % 7) / 10; c.beginPath(); c.arc((i * 389) % 1024, (i * 631) % 1024, 1.5 + (i % 4), 0, 7); c.fill(); } c.globalAlpha = 1; }
      if (R.extra === 'gelembung') { c.strokeStyle = '#fff'; c.lineWidth = 4; for (let i = 0; i < 60; i++) { c.globalAlpha = 0.35; c.beginPath(); c.arc((i * 389) % 1024, (i * 631) % 1024, 8 + (i % 6) * 6, 0, 7); c.stroke(); } c.globalAlpha = 1; }
      const wall = new X.Mesh(new X.PlaneGeometry(6.6, 8.4), glow(0xffffff, { map: M.tex(k) })); wall.position.set(0, 2.4, -4.1); g.add(wall);

      // cabinet sides with light tubes
      const body = phong(R.body), dark = phong(R.bodyDark), tube = (this.tube = glow(R.trim));
      for (const s of [-1, 1]) {
        part(st, M_box(), body, 0.3, 9.6, 6.9, 3.3 * s, 1.7, -0.75).castShadow = false;
        part(st, M_box(), tube, 0.1, 9.4, 0.1, 3.13 * s, 1.7, 2.6).castShadow = false;
        part(st, M_box(), tube, 0.07, 7, 0.07, 3.1 * s, 3.2, -3.9).castShadow = false;
        part(st, M_box(), dark, 0.36, 5.4, 2.4, 3.3 * s, -3.3, 3.75).castShadow = false; part(st, M_box(), tube, 0.38, 0.07, 2.4, 3.3 * s, -0.58, 3.75).castShadow = false;
      }
      // room behind and beside the cabinet, seen on wide screens
      const back = new X.Mesh(new X.PlaneGeometry(60, 34), glow(R.sky)); back.position.set(0, 2, -9); g.add(back);
      const fl = new X.Mesh(new X.PlaneGeometry(60, 30), glow(R.floor)); fl.rotation.x = -Math.PI / 2; fl.position.set(0, -4.2, 0); g.add(fl);
      const cols = [R.trim, R.wall[0], R.body, R.slide];
      for (let i = 0; i < 26; i++) { // soft far-off arcade lights
        const s = i % 2 ? 1 : -1, d = new X.Mesh(new X.CircleGeometry(0.22 + (i % 5) * 0.16, 24), glow(cols[i % 4], { transparent: true, opacity: 0.16 + (i % 3) * 0.1 }));
        d.position.set(s * (4.6 + (i * 1.73) % 9), -2 + (i * 2.37) % 9, -8 + (i % 4) * 0.3); g.add(d);
      }
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { // neighbouring machines
        const x = s * (6.1 + i * 3.1), h = 5.2 + (i % 2) * 1.1, m = part(st, M_box(), lam([R.bodyDark, R.wall[0], R.body][i]), 2.3, h, 2, x, h / 2 - 4.2, -4.6 - i * 0.7); m.castShadow = false;
        part(st, M_box(), glow([R.trim, R.slide, R.wall[1]][i]), 1.7, 1.5, 0.1, x, h - 6.0, -3.55 - i * 0.7).castShadow = false; part(st, M_box(), glow([R.slide, R.trim, R.trim][i]), 2.0, 0.42, 0.1, x, h - 4.55, -3.55 - i * 0.7).castShadow = false;
      }

      // sign
      this.signTex = this.signTex || M.tex(M.canvas(1024, 256)); this.paintSign();
      const SY = 2.86, SZ = -3.7; part(st, M_box(), phong(R.bodyDark), 5.1, 1.56, 0.3, 0, SY, SZ - 0.17);
      const face = new X.Mesh(new X.PlaneGeometry(4.86, 1.3), glow(0xffffff, { map: this.signTex })); face.position.set(0, SY, SZ); g.add(face);
      this.bulbs = this.lamps(g, 44, i => { const w = 4.98, h = 1.42, L = 2 * (w + h); let d = i / 44 * L; if (d < w) return [d - w / 2, SY + h / 2, SZ + 0.03]; d -= w; if (d < h) return [w / 2, SY + h / 2 - d, SZ + 0.03]; d -= h; if (d < w) return [w / 2 - d, SY - h / 2, SZ + 0.03]; d -= w; return [-w / 2, SY - h / 2 + d, SZ + 0.03]; }, 0.065);
      part(st, M_box(), body, 6.9, 5, 0.9, 0, 6.5, -3.9).castShadow = false; part(st, M_box(), tube, 6.9, 0.09, 0.09, 0, 4.02, -3.43).castShadow = false;

      // turning table: dark glass with coloured segments; the rolls' mirror pictures shine through it
      const tg = (this.tableG = new X.Group()); g.add(tg);
      const seg = ['#2a0f6b', '#c2186e', '#0a5fb8', '#d9860a', '#0b8f7a', '#7a22c9'];
      const tk = M.canvas(1024, 1024), tc = tk.getContext('2d'); tc.translate(512, 512);
      for (let i = 0; i < 12; i++) { tc.fillStyle = seg[i % 6]; tc.beginPath(); tc.moveTo(0, 0); tc.arc(0, 0, 512, i / 12 * TAU, (i + 1) / 12 * TAU); tc.fill(); }
      const rg = tc.createRadialGradient(0, 0, 60, 0, 0, 512); rg.addColorStop(0, 'rgba(10,4,34,.85)'); rg.addColorStop(0.55, 'rgba(10,4,34,.35)'); rg.addColorStop(1, 'rgba(10,4,34,0)'); tc.fillStyle = rg; tc.fillRect(-512, -512, 1024, 1024);
      tc.strokeStyle = 'rgba(255,255,255,.5)'; tc.lineWidth = 3; for (let i = 0; i < 12; i++) { tc.beginPath(); tc.moveTo(0, 0); tc.lineTo(Math.cos(i / 12 * TAU) * 512, Math.sin(i / 12 * TAU) * 512); tc.stroke(); }
      tc.lineWidth = 16; tc.strokeStyle = '#fff'; tc.beginPath(); tc.arc(0, 0, 503, 0, 7); tc.stroke();
      const top = new X.Mesh(new X.CircleGeometry(T.tableR, 64), new X.MeshPhongMaterial({ map: M.tex(tk), shininess: 110, specular: 0x8888aa, transparent: true, opacity: 0.74, depthWrite: true })); top.rotation.x = -Math.PI / 2; top.receiveShadow = true; top.renderOrder = 1; tg.add(top);
      const under = new X.Mesh(new X.CircleGeometry(T.tableR, 40), glow('#0a0420')); under.rotation.x = -Math.PI / 2; under.position.y = -0.7; g.add(under);
      const side = new X.Mesh(new X.CylinderGeometry(T.tableR, T.tableR, 0.16, 64, 1, true), phong('#e8e6ff')); side.position.y = -0.085; tg.add(side);
      const drum = new X.Mesh(new X.CylinderGeometry(T.tableR - 0.05, T.tableR - 0.05, 2.2, 40, 1, true), phong(R.bodyDark)); drum.position.y = -1.27; g.add(drum);
      // lamp post in the middle, and the hinge the arm turns on
      part(st, new X.CylinderGeometry(0.26, 0.38, 0.34, 28), phong('#f4f1ff'), 1, 1, 1, 0, 0.17, 0); part(st, new X.CylinderGeometry(0.27, 0.27, 0.06, 28), tube, 1, 1, 1, 0, 0.36, 0); part(st, new X.SphereGeometry(0.24, 24, 12, 0, TAU, 0, Math.PI / 2), phong(R.slide), 1, 0.75, 1, 0, 0.39, 0);
      const HX = Math.sin(G.ARM.hinge) * G.ARM.hingeR, HZ = Math.cos(G.ARM.hinge) * G.ARM.hingeR; part(st, new X.CylinderGeometry(0.17, 0.24, 0.5, 24), phong('#f4f1ff'), 1, 1, 1, HX, 0.25, HZ); part(st, new X.CylinderGeometry(0.19, 0.19, 0.07, 24), tube, 1, 1, 1, HX, 0.46, HZ);

      // deck round the table, open in front where the chute is
      const CX = T.chuteX, Rd = T.tableR + 0.03, a0 = Math.asin(CX / Rd), sh = new X.Shape(); sh.moveTo(CX, -2.78); sh.lineTo(3.15, -2.78); sh.lineTo(3.15, 4.1); sh.lineTo(-3.15, 4.1); sh.lineTo(-3.15, -2.78); sh.lineTo(-CX, -2.78);
      for (let i = 0; i <= 60; i++) { const w = -a0 - (TAU - 2 * a0) * i / 60; sh.lineTo(Math.sin(w) * Rd, -Math.cos(w) * Rd); }
      const deck = new X.Mesh(new X.ShapeGeometry(sh), phong(R.slide, { side: X.DoubleSide })); deck.rotation.x = -Math.PI / 2; deck.position.y = -0.01; deck.receiveShadow = true; g.add(deck);
      for (const s of [-1, 1]) { part(st, M_box(), body, 3.15 - CX, 1.62, 0.1, s * (CX + 3.15) / 2, -0.83, 2.76); part(st, M_box(), dark, 0.08, 2.2, 3.2, s * (CX + 0.04), -1.12, 3.3); part(st, M_box(), body, 3.15 - CX, 0.5, 2.1, s * (CX + 3.15) / 2, -1.86, 3.85); }
      // the solid wall round the table; its only gap is the target hole, between two posts
      const pa = Math.atan2(T.hole + T.post, Math.sqrt((T.wall + T.post) ** 2 - (T.hole + T.post) ** 2)), ring = [];
      for (let i = 0; i <= 96; i++) { const w = pa + (TAU - 2 * pa) * i / 96; ring.push([Math.sin(w), Math.cos(w)]); }
      const rg2 = (this.rimG = new X.Group()), rs = new X.Group(); g.add(rg2); rg2.add(rs);   // table edge: shakes with the table
      const band = (r, y0, y1, m) => { const v = [], ix = []; ring.forEach(([x, z], i) => { v.push(x * r, y0, z * r, x * r, y1, z * r); if (i) { const q = i * 2; ix.push(q - 2, q - 1, q, q, q - 1, q + 1); } }); const q = new X.BufferGeometry(); q.setAttribute('position', new X.Float32BufferAttribute(v, 3)); q.setIndex(ix); q.computeVertexNormals(); const o = new X.Mesh(q, m); rg2.add(o); return o; };
      band(T.wall, -0.02, 0.3, phong(R.trim, { side: X.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false })).renderOrder = 3;
      const rail = (y, r, m) => { const t = new X.Mesh(new X.TubeGeometry(new X.CatmullRomCurve3(ring.map(([x, z]) => new X.Vector3(x * (T.wall + r), y, z * (T.wall + r)))), 160, r, 6), m); t.castShadow = true; rg2.add(t); };
      rail(0.31, 0.05, phong('#ffffff')); rail(0.03, 0.05, phong('#ffffff'));
      for (const s of [-1, 1]) { const x = s * Math.sin(pa) * (T.wall + T.post), z = Math.cos(pa) * (T.wall + T.post); part(rs, new X.CylinderGeometry(T.post, T.post, 0.44, 18), phong('#ffffff'), 1, 1, 1, x, 0.2, z); part(rs, new X.SphereGeometry(T.post * 1.7, 18, 12), glow(R.trim), 1, 1, 1, x, 0.46, z); }
      this.rim = this.lamps(g, 30, i => { const w = 1.36 + (TAU - 1.96) * i / 29; return [Math.sin(w) * 2.76, 0.03, Math.cos(w) * 2.76]; }, 0.055);
      // the slot outside the wall where the paw is parked
      { const q = G.ARM.hinge, L = Math.hypot(Math.sin(q) * G.ARM.hingeR, G.ARM.end - Math.cos(q) * G.ARM.hingeR), sd = q < 0 ? 1 : -1, d = Math.atan2(-Math.sin(q) * G.ARM.hingeR, G.ARM.end - Math.cos(q) * G.ARM.hingeR) + sd * G.ARM.sweep, x = Math.sin(q) * G.ARM.hingeR + Math.sin(d) * L, z = Math.cos(q) * G.ARM.hingeR + Math.cos(d) * L, w = Math.atan2(x, z);
        for (const [hw, c] of [[-0.27, body], [0.27, body]]) { const m = part(st, M_box(), c, 0.07, 0.4, 0.5, x + Math.cos(w) * hw + Math.sin(w) * 0.06, 0.2, z - Math.sin(w) * hw + Math.cos(w) * 0.06); m.rotation.y = w; }
        const f = part(st, M_box(), phong('#1b1050'), 0.48, 0.34, 0.03, Math.sin(w) * (T.wall + 0.005), 0.15, Math.cos(w) * (T.wall + 0.005)); f.rotation.y = w; f.castShadow = false; }

      // chute, tray, front panel
      const sk = M.canvas(512, 256), sc = sk.getContext('2d'); sc.fillStyle = R.wall[0]; sc.fillRect(0, 0, 512, 256); sc.fillStyle = 'rgba(255,255,255,.4)';
      for (let y = -10; y < 256; y += 120) for (const x of [128, 384]) { sc.beginPath(); sc.moveTo(x - 80, y); sc.lineTo(x, y + 32); sc.lineTo(x + 80, y); sc.lineTo(x + 80, y + 22); sc.lineTo(x, y + 54); sc.lineTo(x - 80, y + 22); sc.fill(); }
      const sl = new X.Mesh(new X.PlaneGeometry(CX * 2, 1.76), new X.MeshLambertMaterial({ map: M.tex(sk) })); sl.rotation.x = -Math.PI / 2 + 0.62; sl.position.set(0, -1.25, 3.0); sl.receiveShadow = true; g.add(sl);
      part(st, M_box(), dark, CX * 2, 0.1, 1.3, 0, -1.91, 4.2).receiveShadow = true;
      part(st, M_box(), body, 6.9, 0.6, 0.24, 0, -1.92, 4.86); part(st, M_box(), tube, 6.9, 0.07, 0.26, 0, -1.6, 4.86).castShadow = false;
      part(st, M_box(), dark, 6.9, 5, 0.2, 0, -4.7, 4.9).castShadow = false;
      this.trayLamps = this.lamps(g, 15, i => [-2.9 + i * 0.4143, -1.92, 5.0], 0.075);

      // the dome is clear glass: only a faint shine, so nothing in view can pass for an arm
      const DR = 2.92, glass = new X.Mesh(new X.SphereGeometry(DR, 40, 20, 0, TAU, 0, Math.PI / 2), new X.MeshPhongMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.05, shininess: 160, specular: 0xffffff, depthWrite: false })); glass.renderOrder = 5; glass.scale.y = 0.78; g.add(glass);
      this.beaconMat = phong('#ff2a3a', { emissive: 0x330004, shininess: 120 });
      for (const s of [-1, 1]) { part(st, new X.CylinderGeometry(0.26, 0.3, 0.5, 24), dark, 1, 1, 1, s * 2.72, 0.24, -3.4); part(g, new X.SphereGeometry(0.23, 20, 12, 0, TAU, 0, Math.PI / 2), this.beaconMat, 1, 1.5, 1, s * 2.72, 0.48, -3.4); }

      // the arm
      this.arm = new X.Group(); this.arm.add(M.boom(this.armLen || 1.92, R.trim)); g.add(this.arm);
      this.halo = new X.Mesh(new X.RingGeometry(0.34, 0.42, 32), glow('#fff3a0', { transparent: true, opacity: 0.8, depthWrite: false })); this.halo.rotation.x = -Math.PI / 2; this.halo.renderOrder = 2; g.add(this.halo);
      if (this.sim) this.placeArms(this.sim); this.hangTool();

      M.bake(st); M.bake(rs);

      this.extra = null;
      if (R.extra === 'lampu') this.extra = { kind: 'lampu', lamps: this.lamps(g, 26, i => { const u = (i % 13) / 12, s = i < 13 ? 0 : 1; return [-3 + 6 * u, 4.2 - Math.sin(u * Math.PI) * (0.55 + s * 0.35), -3.1 + s * 0.8]; }, 0.1) };
      if (R.extra === 'gelembung') { const m = new X.InstancedMesh(new X.SphereGeometry(1, 10, 8), phong(0xffffff, { transparent: true, opacity: 0.35, depthWrite: false, shininess: 120 }), 26); m.frustumCulled = false; g.add(m); this.extra = { kind: 'gelembung', m }; }
      if (R.extra === 'bintang') { const p = new X.Group(); part(p, new X.SphereGeometry(1, 24, 16), phong('#ffb84d'), 0.5, 0.5, 0.5); const ring = new X.Mesh(new X.TorusGeometry(0.75, 0.05, 6, 40), glow('#ffe9b8')); ring.rotation.x = 1.2; p.add(ring); p.position.set(-2.3, 2.2, -3.9); p.scale.setScalar(0.75); g.add(p); this.extra = { kind: 'bintang', p }; }
      if (this.toyIds) this.setToys(this.toyIds);
    }

    bind(sim) { this.sim = sim; this.armLen = sim.len; const id = this.themeId; this.themeId = null; this.setTheme(id); }
    placeArms(sim) { // the boom rides just over the rolls; the paw stays down on the table, out and back
      const d = sim.dir(sim.arm.th); this.arm.position.set(sim.hx, 0, sim.hz); this.arm.rotation.y = Math.atan2(-Math.cos(d), Math.sin(d));
    }
    hangTool() { // the paw (or whatever it wears) is the end of the arm, facing the way it swings
      if (!this.arm || !this.tool) return; const old = this.toolMesh; if (old && old.parent) old.parent.remove(old);
      this.toolMesh = this.tool; this.tool.position.set(this.armLen || 1.92, 0.19, 0); this.tool.rotation.y = G.ARM.hinge < 0 ? 0 : Math.PI; this.arm.children[0].add(this.tool);
    }

    lamps(parent, n, at, size) {
      const m = new X.InstancedMesh(new X.SphereGeometry(size, 8, 6), new X.MeshBasicMaterial({ color: 0xffffff }), n), d = new X.Matrix4(), c = new X.Color(1, 1, 1);
      for (let i = 0; i < n; i++) { const p = at(i); d.makeTranslation(p[0], p[1], p[2]); m.setMatrixAt(i, d); m.setColorAt(i, c); }
      m.frustumCulled = false; parent.add(m); return m;
    }
    chase(m, step, party) {
      if (!m || !m.instanceColor) return;
      const on = this.cOn || (this.cOn = new X.Color('#fff6c2')), off = new X.Color(this.room.slide), hot = [new X.Color('#ff4f9a'), new X.Color('#14c5e8'), new X.Color('#ffe14a')];
      for (let i = 0; i < m.count; i++) m.setColorAt(i, party ? hot[(i + step) % 3] : (i + step) % 4 === 0 ? off : on);
      m.instanceColor.needsUpdate = true;
    }

    paintSign() {
      const k = this.signTex.image, g = k.getContext('2d'), R = this.room, w = k.width, h = k.height;
      const lg = g.createLinearGradient(0, 0, 0, h); lg.addColorStop(0, '#4a0fb0'); lg.addColorStop(1, '#8a1fd0');
      g.fillStyle = this.themeId === 's-neon' ? lg : R.sky; g.fillRect(0, 0, w, h);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const word = 'GUBRAK!', tilt = [-0.09, 0.05, -0.04, 0.06, -0.05, 0.07, 0.16], fill = ['#ffe14a', '#ff9ad0', '#7df0ff', '#ffe14a', '#ff9ad0', '#7df0ff', '#ffe14a'];
      g.font = M.font(158);
      const ws = [...word].map(ch => g.measureText(ch).width + 4), total = ws.reduce((a, b) => a + b, 0); let x = w / 2 - total / 2;
      const s = Math.min(1, 960 / total); g.save(); g.translate(w / 2, 0); g.scale(s, 1); g.translate(-w / 2, 0);
      const pos = ws.map(v => { const c = x + v / 2; x += v; return c; });
      for (let pass = 0; pass < 3; pass++) [...word].forEach((ch, i) => {
        g.save(); g.translate(pos[i], h / 2 + (i % 2 ? 9 : -5)); g.rotate(tilt[i]);
        if (pass === 0) { g.strokeStyle = '#1e0547'; g.lineWidth = 28; g.strokeText(ch, 0, 9); }
        if (pass === 1) { g.strokeStyle = '#ffffff'; g.lineWidth = 12; g.strokeText(ch, 0, 0); }
        if (pass === 2) { g.fillStyle = fill[i]; g.fillText(ch, 0, 0); }
        g.restore();
      });
      g.restore(); this.signTex.needsUpdate = true;
    }

    setCat(coat, hat, tool) {
      const key = [coat, hat, tool].join(); if (this.catKey === key) return; this.catKey = key;
      if (this.cat) this.scene.remove(this.cat.root);
      this.cat = M.cat(coat, hat, 'c-cakar'); this.cat.root.position.set(0, 0, -3.2); this.cat.root.scale.setScalar(0.84); this.scene.add(this.cat.root);
      const q = M.COATS[coat] || M.COATS['b-oren']; this.tool = M.paw(tool, phong(q.base), lam(0xff8fa8), phong(q.dark)); this.hangTool();
    }
    setToys(ids) {
      this.toyIds = ids; if (this.toyG) this.scene.remove(this.toyG);
      const g = (this.toyG = new X.Group()); this.scene.add(g);
      ids.slice(0, G.meta.TOYS).forEach((id, i) => { const t = M.toy(id), side = i % 2 ? 1 : -1, row = Math.floor(i / 2); t.position.set(side * (1.05 + row * 0.58), 0, -3.3 + (row % 2) * 0.12); t.scale.setScalar(0.66); g.add(t); });
    }

    /* ---------- particles ---------- */
    makeParticles() {
      const k = M.canvas(128, 64), g = k.getContext('2d'); g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#fff8e0'; g.fillRect(10, 8, 108, 48); g.fillStyle = '#ff4f9a'; g.fillRect(24, 16, 80, 32); g.fillStyle = '#fff'; g.font = M.font(26); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('★', 64, 33);
      this.N = 220;
      this.tix = new X.InstancedMesh(new X.PlaneGeometry(0.32, 0.16), new X.MeshLambertMaterial({ map: M.tex(k), side: X.DoubleSide, emissive: 0x442200 }), this.N); this.tix.frustumCulled = false; this.tix.count = 0; this.scene.add(this.tix);
      this.spk = new X.InstancedMesh(new X.OctahedronGeometry(0.07), new X.MeshBasicMaterial({ color: 0xffffff }), 140); this.spk.frustumCulled = false; this.spk.count = 0; this.scene.add(this.spk);
      const c = new X.Color(); for (let i = 0; i < 140; i++) this.spk.setColorAt(i, c.set(['#ffe14a', '#ff4f9a', '#14c5e8', '#ffffff'][i % 4]));
      this.tp = []; this.sp = []; this.e = new X.Euler();
    }
    tickets(x, y, z, n, power) {
      for (let i = 0; i < n && this.tp.length < this.N; i++) {
        const a = Math.random() * TAU, u = Math.random();
        this.tp.push({ x, y, z, vx: Math.cos(a) * power * 0.5 * u, vy: power * (0.7 + Math.random() * 0.8), vz: Math.sin(a) * power * 0.45 * u + 0.6, rx: Math.random() * 6, ry: Math.random() * 6, wx: Math.random() * 10 - 5, wy: Math.random() * 10 - 5, life: 2.2 + Math.random() * 1.2, f: Math.random() * 6 });
      }
    }
    rain(n) { for (let i = 0; i < n && this.tp.length < this.N; i++) this.tp.push({ x: (Math.random() - 0.5) * 6, y: 5 + Math.random() * 5, z: -1.5 + Math.random() * 5.5, vx: 0, vy: -1 - Math.random(), vz: 0, rx: Math.random() * 6, ry: Math.random() * 6, wx: Math.random() * 8 - 4, wy: Math.random() * 8 - 4, life: 4 + Math.random() * 2, f: Math.random() * 6 }); }
    sparks(x, y, z, n, power) { for (let i = 0; i < n && this.sp.length < 140; i++) { const a = Math.random() * TAU, b = Math.random() * 1.6 - 0.3; this.sp.push({ x, y, z, vx: Math.cos(a) * power * Math.random(), vy: b * power, vz: Math.sin(a) * power * Math.random(), life: 0.35 + Math.random() * 0.4 }); } }

    stepParticles(dt) {
      const drag = Math.exp(-1.6 * dt);
      this.tp = this.tp.filter(p => (p.life -= dt) > 0 && p.y > -4);
      this.tp.forEach((p, i) => {
        p.vy = Math.max(p.vy - 7 * dt, -2.4); p.vx = p.vx * drag + Math.sin(this.t * 5 + p.f) * 1.4 * dt; p.vz *= drag;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.ry += p.wy * dt;
        this.e.set(p.rx, p.ry, p.f); this.q4.setFromEuler(this.e); const s = Math.min(1, p.life * 3); this.s3.set(s, s, s);
        this.m4.compose(this.p3.set(p.x, p.y, p.z), this.q4, this.s3); this.tix.setMatrixAt(i, this.m4);
      });
      this.tix.count = this.tp.length; this.tix.instanceMatrix.needsUpdate = true;
      this.sp = this.sp.filter(p => (p.life -= dt) > 0);
      this.sp.forEach((p, i) => { p.vy -= 6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const s = Math.min(1.3, p.life * 4); this.s3.set(s, s, s); this.q4.identity(); this.m4.compose(this.p3.set(p.x, p.y, p.z), this.q4, this.s3); this.spk.setMatrixAt(i, this.m4); });
      this.spk.count = this.sp.length; this.spk.instanceMatrix.needsUpdate = true; this.s3.set(1, 1, 1);
    }

    /* ---------- each frame ---------- */
    setMood(m, t) { this.mood = m; this.moodT = t; }

    // rem = part of a physics step not yet taken, so motion stays even on any screen rate
    draw(sim, round, dt, rem) {
      this.t += dt; rem = rem || 0;
      const t = this.t, ang = sim.angle + sim.omega * rem;
      if (sim.stale) sim.settlePoses();
      this.stepShake(dt); this.tableG.rotation.set(this.shakeE.x, ang, this.shakeE.z, 'ZXY'); this.rimG.rotation.set(this.shakeE.x, 0, this.shakeE.z, 'ZXY');
      this.setBlind(!!(round && round.blind > 0)); this.drawPieces(sim, ang, rem, t, dt); this.placeArms(sim);
      { const hw = Math.max(sim.arm.half * 1.25, 0.18), k = hw > 0.2 ? 1.15 : 0.9; this.tool.scale.set(hw, k, k); }
      this.drawCat(sim, dt, t, round);
      this.stepParticles(dt);

      // beacon turns on for a win
      const lit = this.beacon > 0; if (lit) this.beacon -= dt; this.beaconMat.emissive.setRGB(lit ? 0.75 + 0.25 * Math.sin(t * 9) : 0.12, lit ? 0.12 : 0, 0.02);

      const beat = Math.floor(t * (this.party > 0 ? 6 : 2.5));
      if (beat !== this.beat) { this.beat = beat; const p = this.party > 0; this.chase(this.bulbs, beat, p); this.chase(this.rim, beat, p); this.chase(this.trayLamps, beat, p); if (this.extra && this.extra.lamps) this.chase(this.extra.lamps, beat, true); }
      if (this.party > 0) this.party -= dt;
      if (this.extra && this.extra.m) { for (let i = 0; i < 26; i++) { const s = 0.05 + (i % 5) * 0.025, y = ((i * 0.77 + t * (0.4 + (i % 4) * 0.12)) % 7.5) - 1; this.s3.set(s, s, s); this.q4.identity(); this.m4.compose(this.p3.set(-2.8 + (i * 1.37) % 5.6 + Math.sin(t + i) * 0.1, y, -2.8 + (i * 0.9) % 2.2), this.q4, this.s3); this.extra.m.setMatrixAt(i, this.m4); } this.extra.m.instanceMatrix.needsUpdate = true; this.s3.set(1, 1, 1); }
      if (this.extra && this.extra.p) this.extra.p.rotation.y = t * 0.3;
      if (this.toyG) this.toyG.children.forEach((o, i) => { o.rotation.z = this.party > 0 ? Math.sin(t * 9 + i) * 0.16 : 0; o.position.y = (this.party > 0 ? Math.abs(Math.sin(t * 7 + i)) * 0.16 : 0); });

      this.r.render(this.scene, this.cam);
    }

    setJack(v) { if (v === this.jack) return; this.jack = v; this.price.write(G.fmt(v)); }
    setBlind(on) { // every roll the same black one, and no crown to be seen
      if (on === !!this.blind) return; this.blind = on; const R = this.rolls['150a']; if (!R.keep) R.keep = [R.m.material, R.mm.material, new X.MeshPhongMaterial({ color: 0x0b0a12, shininess: 60, specular: 0x4a4a66 }), new X.MeshBasicMaterial({ color: 0x07060c })];
      R.m.material = R.keep[on ? 2 : 0]; R.mm.material = R.keep[on ? 3 : 1];
    }
    drawPieces(sim, ang, rem, t, dt) {
      const count = {}, live = new Set(); for (const k in this.rolls) count[k] = [0, 0];
      const qa = this.qa || (this.qa = new X.Quaternion()), up = this.up || (this.up = new X.Vector3(0, 1, 0)), c = Math.cos(ang), s = Math.sin(ang); qa.setFromAxisAngle(up, ang);
      this.halo.visible = this.price.visible = this.loot.visible = this.lootPrice.visible = false; let king = null; const was = this.crownFrom || (this.crownFrom = new X.Vector3());
      for (const p of sim.pieces) {
        live.add(p.id); let show = this.seen.get(p.id); if (show === undefined) { show = t + (p.delay || 0); this.seen.set(p.id, show); }
        const b = p.body;
        if (p.frozen) { this.p3.set(p.lp.x * c + p.lp.z * s, p.lp.y, -p.lp.x * s + p.lp.z * c); this.q4.set(p.lq.x, p.lq.y, p.lq.z, p.lq.w).premultiply(qa); }
        else { this.p3.set(b.position.x + b.velocity.x * rem, b.position.y + b.velocity.y * rem, b.position.z + b.velocity.z * rem); this.q4.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); }
        let size = 1; const age = t - show;
        if (age < 0) size = 0.0001; else if (age < 0.4 && p.frozen) { const u = age / 0.4; this.p3.y += (1 - u * u) * 1.9; }
        if (this.shaking && !p.won && this.p3.y > 0) { // rides the shaking table, and jumps when the jolt gets to it
          const j = this.jolt, far = Math.hypot(this.p3.x - j.x, this.p3.z - j.z), k = j.t - far * 0.05; this.p3.applyMatrix4(this.shakeM);
          if (k > 0) this.p3.y += Math.abs(Math.sin(k * 11)) * Math.exp(-k * 5) * 0.42 / (1 + far * 0.35);
        }
        if (p.won && p.gone > 1.4) size = Math.max(0.0001, 1 - (p.gone - 1.4) / 0.5);
        this.s3.set(size, size, size); this.m4.compose(this.p3, this.q4, this.s3);
        if (p.value || this.blind) { // in a blind table everything is the same black roll
          if (this.blind) this.p3.y += G.PIECES[150].hy - p.hy, this.m4.compose(this.p3, this.q4, this.s3);
          const key = this.blind ? '150a' : M.lookOf(p), R = this.rolls[key], n = count[key]; if (n[0] < R.m.instanceMatrix.count) R.m.setMatrixAt(n[0]++, this.m4);
          if (!p.won && this.p3.y > 0 && this.p3.y < 0.6 && n[1] < R.mm.instanceMatrix.count) { const y = this.p3.y; this.p3.y = -y; this.qm = this.qm || new X.Quaternion(); this.qm.set(-this.q4.x, this.q4.y, -this.q4.z, this.q4.w); this.m4.compose(this.p3, this.qm, this.s3); R.mm.setMatrixAt(n[1]++, this.m4); this.p3.y = y; }
          if (this.hop && p.id === this.hop.from) was.copy(this.p3).y += p.hy + (p.value >= 500 ? 0.23 : 0.13);
          if (p.loot && !this.blind) { const o = this.loot, y = p.hy + (p.value >= 500 ? 0.23 : 0.13); o.visible = true; o.position.copy(this.p3); o.quaternion.copy(this.q4); o.scale.copy(this.s3); o.children[0].position.y = y; if (this.lootV !== p.loot) { this.lootV = p.loot; this.lootPrice.write(G.fmt(p.loot)); } if (!p.won && this.p3.y < 0.9) { this.lootPrice.visible = true; this.lootPrice.position.set(this.p3.x, this.p3.y + y + 0.56, this.p3.z); } }
          if (p.crown) { king = p; this.crown.position.copy(this.p3); this.crown.quaternion.copy(this.q4); this.crown.scale.copy(this.s3); this.crown.children[0].position.y = p.hy + (p.value >= 500 ? 0.23 : 0.13); }
        }
        if (!p.value && this.blind) { const o = this.special.get(p.id); if (o) o.visible = false; }
        else if (!p.value) {
          let o = this.special.get(p.id); if (!o) { o = p.kind === 'kaktus' ? M.cactus(p.gold) : M.gift(p.power); this.special.set(p.id, o); this.scene.add(o); } o.visible = true;
          o.position.copy(this.p3); o.quaternion.copy(this.q4); o.scale.copy(this.s3);
        }
      }
      this.drawCrown(king, t, dt, was, live.has(this.crownId)); if (this.blind) this.crown.visible = this.halo.visible = this.price.visible = false;
      for (const k in this.rolls) { const R = this.rolls[k]; R.m.count = count[k][0]; R.mm.count = count[k][1]; R.m.instanceMatrix.needsUpdate = R.mm.instanceMatrix.needsUpdate = true; }
      for (const [id, o] of this.special) if (!live.has(id)) { this.scene.remove(o); this.special.delete(id); }
      if (this.seen.size > 500) for (const id of this.seen.keys()) if (!live.has(id)) this.seen.delete(id);
      this.s3.set(1, 1, 1);
    }

    /* the cat's slap: the table dips where the paw lands and rattles for a second. Only the picture; the camera never moves */
    shake(x, z) { if (!this.calm) this.jolt = { t: 0, x, z }; }
    stepShake(dt) {
      const j = this.jolt, t = (j.t += dt); this.shaking = t < 1.2; const a = this.shaking ? Math.exp(-4.2 * t) * Math.min(1, (1.2 - t) * 4) : 0, L = Math.hypot(j.x, j.z) || 1, w = Math.cos(t * 48) * a * 0.1;
      this.shakeE.set(w * j.z / L, 0, -w * j.x / L, 'ZXY'); this.shakeY = Math.sin(t * 71) * a * 0.05; const sx = Math.sin(t * 57) * a * 0.1, sz = Math.sin(t * 43) * a * 0.06;
      this.shakeM.makeRotationFromEuler(this.shakeE).setPosition(sx, this.shakeY, sz); for (const o of [this.tableG, this.rimG]) o.position.set(sx, this.shakeY, sz);
    }
    drawCrown(king, t, dt, was, stays) { // on its roll, or on its way through the air to the next one
      const c = this.crown; c.visible = !!king; if (!king) { this.crownId = 0; return; }
      if (king.id !== this.crownId) { this.hop = stays ? { from: this.crownId, t: 0 } : null; this.crownId = king.id; if (stays) was.copy(this.crownAt); }   // after a jackpot or on a new table it is simply there
      const head = c.children[0], y = head.position.y;
      if (this.hop) { // the from roll keeps riding, so the leap starts wherever it is by now
        const u = Math.min(1, (this.hop.t += dt) / 0.7), e = u * u * (3 - 2 * u); c.position.y += y; head.position.y = 0;
        c.position.lerpVectors(was, c.position.clone(), e); c.position.y += Math.sin(u * Math.PI) * 0.8; c.rotation.set(0, u * TAU, 0); c.scale.setScalar(1 + Math.sin(u * Math.PI) * 0.35);
        if (u >= 1) { this.hop = null; if (!this.blind) this.sparks(c.position.x, c.position.y, c.position.z, 22, 2.6); } return;
      }
      (this.crownAt = this.crownAt || new X.Vector3()).copy(c.position).y += y;
      if (king.won || c.position.y >= (this.shaking ? 0.9 : 0.3)) return;
      this.halo.visible = this.price.visible = true; this.halo.position.set(c.position.x, 0.012 + (this.shaking ? 0.06 : 0), c.position.z); this.halo.scale.setScalar(1 + Math.sin(t * 5) * 0.06); this.price.position.set(c.position.x, c.position.y + y + 0.56, c.position.z);
    }

    drawCat(sim, dt, t, round) {
      const c = this.cat, pw = { state: sim.arm.state, k: sim.arm.state === 'rest' ? 0 : 1, t: sim.arm.t };
      if (this.moodT > 0 && (this.moodT -= dt) <= 0) this.mood = 'biasa';
      const mood = this.mood, happy = mood === 'senang', hurt = mood === 'aduh', wow = mood === 'kaget';
      // eyes follow the best roll that is coming round to the front
      let tx = 0;
      if (!happy && !hurt && !this.blind) { let best = -1; for (const p of sim.pieces) if (!p.won && (p.value >= 300 || p.crown || p.loot) && (p.crown || p.loot ? 1e6 : p.value) > best) { best = p.crown || p.loot ? 1e6 : p.value; tx = p.body.position.x; } tx = G.clamp(tx * 0.5, -1, 1); }
      this.look.x += (tx - this.look.x) * Math.min(1, dt * 7);
      const blink = (t % 3.7) < 0.12 && !wow;
      for (const e of c.eyes) {
        e.open.visible = !happy && !hurt; e.joy.visible = happy; e.ouch.visible = hurt;
        e.open.scale.set(wow ? 1.15 : 1, blink ? 0.1 : wow ? 1.15 : 1, 1);
        e.pupil.position.set(this.look.x * 0.055, -0.04, 0.065); const ps = wow ? 0.5 : pw.state === 'rest' ? 1 : 1.2; e.pupil.scale.set(0.085 * ps, 0.12 * ps, 0.045);
      }
      c.mouth.scale.set(0.09, happy ? 0.09 : wow ? 0.1 : hurt ? 0.05 : 0.02, 0.05);
      const bob = Math.sin(t * 2.3) * 0.018;
      c.body.scale.set(1 - bob * 0.5, 1 + bob, 1);
      c.head.position.y = 1.62 + bob + (happy ? Math.abs(Math.sin(t * 9)) * 0.1 : 0);
      c.head.rotation.set(pw.state === 'rest' ? 0.02 : 0.2 * (pw.k || 0), this.look.x * 0.3, hurt ? Math.sin(t * 34) * 0.1 : happy ? Math.sin(t * 6) * 0.1 : this.look.x * -0.06);
      c.ears.forEach((e, i) => { e.rotation.x = hurt ? -0.7 : Math.sin(t * 1.7 + i) > 0.96 ? 0.25 : 0; });
      c.tail.forEach((m, i) => { const u = i / 8, sw = Math.sin(t * 2 - i * 0.35) * 0.32 * u; m.position.set(0.3 + u * 0.55 + sw, 0.2 + Math.sin(u * 2.6) * 0.75, -0.45 - Math.sin(u * 3) * 0.12); });

      // it waves while it waits, and slaps its button when you press
      const down = pw.state === 'out' ? Math.min(1, pw.t / 0.07) : pw.state === 'hold' ? 1 : pw.state === 'back' ? Math.max(0, 1 - pw.t / 0.3) : 0, hi = Math.sin(t * (happy ? 14 : 2.6)) * (happy ? 0.16 : 0.05);
      let px = 0.86 + hi * 0.6, py = 2.02 + hi - down * 1.35, pz = 0.42 + down * 0.35;
      // the slap: it winds up high, brings the paw down on the back of the table, and draws it in again
      const Q = G.SURPRISE.slap, pr = round && round.prank && round.prank.kind === 'slap' ? round.prank : null, k = pr ? pr.t : -1, wind = pr && pr.wind || Q.wind, up = k >= 0 && k < wind ? Math.min(1, k / 0.25) : 0, want = k > wind - 0.14 && k < wind + 0.3 ? 1 : 0; if (pr) this.slapX = pr.x === undefined ? Q.x : pr.x;
      this.slam = G.clamp((this.slam || 0) + (want ? dt / 0.14 : -dt / 0.35), 0, 1); const m = this.slam * this.slam * (3 - 2 * this.slam), S = this.cat.root;
      if (up || m) { const hx = ((this.slapX || 0) - S.position.x) / S.scale.x, hy = 0.42 / S.scale.y, hz = (Q.z - S.position.z) / S.scale.z; py += up * 0.55 * (1 - m); pz -= up * 0.15 * (1 - m); px += (hx - px) * m; py += (hy - py) * m + Math.sin(m * Math.PI) * 0.25; pz += (hz - pz) * m; }
      c.paw.position.set(px, py, pz); c.paw.rotation.set(-0.35 + Math.max(down, m) * 1.2 - up * 0.5 * (1 - m), 0, -0.25 * (1 - Math.max(down, m))); c.paw.scale.set(0.3, 0.95, 0.95);
      const sx = 0.46, sy = 1.02, sz = 0.2; c.links.forEach((m, i) => { const u = i / 11, lift = Math.sin(u * Math.PI) * (0.16 + 0.3 * this.slam); m.position.set(sx + (px - sx) * u + Math.sin(u * Math.PI) * 0.12, sy + (py - sy) * u + lift, sz + (pz - 0.12 - sz) * u); m.scale.setScalar(0.14); });
    }

    onCat(x, y) { // is this point of the screen on Oyen? The arm and its paw don't count, nor anything as low as the table's far rim
      const c = this.cat; if (!c || !this.w || y > this.project(0, 0.35, -T.tableR).y) return false; const ray = this.ray = this.ray || new X.Raycaster();
      ray.setFromCamera({ x: x / this.w * 2 - 1, y: 1 - y / this.h * 2 }, this.cam); return ray.intersectObjects([c.body, c.head], true).length > 0;
    }

    /* ---------- size and projection ---------- */
    resize(w, h, ratio) {
      this.w = w; this.h = h; this.r.setPixelRatio(ratio); this.r.setSize(w, h, false);
      // the whole table fills the width (tall screens) or the height from the cat's chin to the chute (wide ones); then it stays put
      const c = this.cam; c.clearViewOffset(); c.aspect = w / h; c.zoom = 1; c.fov = 40; c.position.copy(this.camPos); c.lookAt(this.camLook); c.updateMatrixWorld();
      const v = new X.Vector3(), inv = c.matrixWorldInverse.copy(c.matrixWorld).invert(), see = (x, y, z) => { v.set(x, y, z).applyMatrix4(inv); return [Math.abs(v.x / v.z), v.y / -v.z]; };
      let nx = 0; for (let i = 0; i < 40; i++) nx = Math.max(nx, see(Math.sin(i / 40 * TAU) * 2.62, 0.1, Math.cos(i / 40 * TAU) * 2.62)[0]);
      nx = Math.max(nx, see(-2.74, 0.4, -0.15)[0], see(Math.sin(G.ARM.hinge) * G.ARM.hingeR - 0.16, 0.5, Math.cos(G.ARM.hinge) * G.ARM.hingeR)[0]);   // and the arm's slot and hinge
      const hi = see(0, 2.0, -3.3)[1], lo = see(0, -1.2, 3.6)[1], need = Math.max(nx * 1.015 / c.aspect, (hi - lo) / 2 * 1.04), tall = nx * 1.015 / c.aspect > (hi - lo) / 2 * 1.04;
      c.fov = 2 * Math.atan(need) * 180 / Math.PI; c.updateProjectionMatrix();
      const mid = tall ? see(0, 0, 0)[1] : (hi + lo) / 2, at = tall ? 0.515 : 0.5; c.setViewOffset(w, h, 0, Math.round(-(mid / need) * h / 2 + (0.5 - at) * h), w, h);
    }
    project(x, y, z) { const v = this.p3.set(x, y, z).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h }; }
    setShadows(on) { this.key.castShadow = on; }

    /* ---------- shop pictures: the real 3D model, drawn once into a small canvas ---------- */
    thumb(prize, size) {
      const S = size * 2, rt = this.rt || (this.rt = new X.WebGLRenderTarget(S, S)), sc = new X.Scene(), cam = new X.PerspectiveCamera(28, 1, 0.1, 30);
      sc.add(new X.HemisphereLight(0xffffff, 0xb08cff, 1.9)); const d = new X.DirectionalLight(0xffffff, 2.2); d.position.set(-2, 4, 5); sc.add(d);
      const g = new X.Group(); sc.add(g); let bg = { boneka: '#8fe6f5', topi: '#ffd23f', cakar: '#ff9ccb', bulu: '#c9b4ff', suasana: '#ffffff', mesin: '#c9b4ff', lampu: '#3a2a6e', hiasan: '#ffd9a0' }[prize.kind]; if (prize.gold && prize.kind !== 'suasana') bg = '#4a2a8a';
      if (['mesin', 'lampu', 'hiasan'].includes(prize.kind)) { const o = M.furni(prize.id), b = new X.Box3().setFromObject(o), c = b.getCenter(new X.Vector3()), s = b.getSize(new X.Vector3()); o.rotation.y = prize.wall ? 0 : -0.5; g.add(o); const d = Math.max(s.x * 1.15, s.y, prize.wall ? 0 : s.z * 1.1) * 3.3 + 0.3; cam.position.set(0, c.y + (prize.wall ? 0 : d * 0.38), d); cam.lookAt(0, c.y, 0); }
      if (prize.kind === 'boneka') { const o = M.toy(prize.id); o.rotation.y = -0.4; g.add(o); cam.position.set(0, 1.1, 3.4); cam.lookAt(0, 0.62, 0); }
      if (prize.kind === 'topi') { const c = M.cat('b-oren', prize.id, 'c-cakar'); c.arm = 0; c.body.visible = false; c.links.forEach(m => (m.visible = false)); c.paw.visible = false; c.root.rotation.y = -0.35; g.add(c.root); cam.position.set(0, 2.5, 4.9); cam.lookAt(0, 1.98, 0); }
      if (prize.kind === 'bulu') { const c = M.cat(prize.id, null, 'c-cakar'); c.links.forEach(m => (m.visible = false)); c.paw.visible = false; c.tail.forEach((m, i) => { const u = i / 8; m.position.set(0.3 + u * 0.5, 0.2 + Math.sin(u * 2.6) * 0.75, -0.45); }); c.root.rotation.y = -0.3; g.add(c.root); cam.position.set(0, 1.9, 5.6); cam.lookAt(0, 1.12, 0); }
      if (prize.kind === 'cakar') { const f = new X.MeshPhongMaterial({ color: '#ff9330' }), o = M.paw(prize.id, f, new X.MeshLambertMaterial({ color: '#ff8fa8' }), f); o.scale.set(0.55, 1.3, 1.3); o.rotation.set(-0.15, -0.35, 0.12); g.add(o); cam.position.set(0, 0.5, 3); cam.lookAt(0, 0.02, 0); }
      if (prize.kind === 'suasana') { const R = M.ROOMS[prize.id], k = M.canvas(128, 128), q = k.getContext('2d'); bg = R.wall[1]; q.fillStyle = R.wall[1]; q.fillRect(0, 0, 128, 128); q.fillStyle = R.ray; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; q.beginPath(); q.moveTo(64, 70); q.lineTo(64 + Math.cos(a) * 160, 70 + Math.sin(a) * 160); q.lineTo(64 + Math.cos(a + 0.26) * 160, 70 + Math.sin(a + 0.26) * 160); q.fill(); }
        const w = new X.Mesh(new X.PlaneGeometry(6, 6), new X.MeshBasicMaterial({ map: M.tex(k) })); w.position.z = -2; g.add(w); part(g, new X.CylinderGeometry(1, 1, 0.16, 32), phong(R.body), 1, 1, 1, 0, -0.5, 0); part(g, new X.CylinderGeometry(0.94, 0.94, 0.18, 32), phong(R.table[0]), 1, 1, 1, 0, -0.48, 0); [R.trim, R.slide, R.body, R.wall[0]].forEach((c, i) => part(g, new X.BoxGeometry(0.3, 0.16, 0.24), phong(c), 1, 1, 1, i < 3 ? -0.25 : 0.4, -0.3 + (i < 3 ? i * 0.165 : 0), 0.3)); cam.position.set(0, 1.5, 4.6); cam.lookAt(0, -0.1, 0); }
      sc.background = new X.Color(bg);
      const old = this.r.getRenderTarget(), sh = this.r.shadowMap.enabled; this.r.shadowMap.enabled = false; this.r.setRenderTarget(rt); this.r.render(sc, cam);
      const px = new Uint8Array(S * S * 4); this.r.readRenderTargetPixels(rt, 0, 0, S, S, px); this.r.setRenderTarget(old); this.r.shadowMap.enabled = sh;
      const lut = this.lut || (this.lut = Uint8Array.from({ length: 256 }, (_, i) => { const c = i / 255; return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); }));
      const big = M.canvas(S, S), bc = big.getContext('2d'), im = bc.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = ((S - 1 - y) * S + x) * 4, b = (y * S + x) * 4; im.data[b] = lut[px[a]]; im.data[b + 1] = lut[px[a + 1]]; im.data[b + 2] = lut[px[a + 2]]; im.data[b + 3] = 255; }
      bc.putImageData(im, 0, 0);
      const out = M.canvas(size, size), oc = out.getContext('2d'); oc.imageSmoothingQuality = 'high'; oc.drawImage(big, 0, 0, size, size); return out;
    }
  }
  let unit; function M_box() { return unit || (unit = new X.BoxGeometry(1, 1, 1)); }
  G.View = View;
})();

;
/* The player's own arcade room: its scene, its camera and finding what was tapped. Drawn only while its screen is open. */
(function () {
  const G = globalThis.G, X = globalThis.THREE, M = G.models, F = G.meta, { part } = M, { phong, lam, glow, box } = M.kit;
  const at = spot => (spot < 100 ? { x: (spot % 4 - 1.5) * 1.24, y: 0, z: (Math.floor(spot / 4) - 2) * 1.26 } : { x: ((spot - 100) % 4 - 1.5) * 1.24, y: spot < 104 ? 2.78 : 1.84, z: -3.2 });

  class RoomView {
    constructor(view) {
      this.view = view; const s = (this.scene = new X.Scene()); s.background = new X.Color('#1b0d4a'); this.cam = new X.PerspectiveCamera(24, 0.5, 1, 60); this.t = 0; this.items = new Map(); this.sel = null;
      s.add(new X.HemisphereLight(0xfff0ff, 0x6a48c8, 1.6)); const d = new X.DirectionalLight(0xfff4e0, 2.1); d.position.set(-4, 10, 7); d.castShadow = true; d.shadow.mapSize.set(1024, 1024); Object.assign(d.shadow.camera, { left: -4.5, right: 4.5, top: 5, bottom: -5, near: 2, far: 24 }); d.shadow.bias = -0.0012; d.shadow.normalBias = 0.03; s.add(d, d.target);
      // floor, walls
      const k = M.canvas(256, 256), c = k.getContext('2d'); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = (x + y) % 2 ? '#5b34c9' : '#4a27ad'; c.fillRect(x * 64, y * 64, 64, 64); c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(x * 64 + 3, y * 64 + 3, 58, 58); }
      const fl = new X.Mesh(new X.PlaneGeometry(5.5, 6.6), new X.MeshLambertMaterial({ map: M.tex(k, [2.2, 2.6]) })); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, 0.05); fl.receiveShadow = true; s.add(fl);
      const w = M.canvas(64, 256), q = w.getContext('2d'), lg = q.createLinearGradient(0, 0, 0, 256); lg.addColorStop(0, '#ff5a9d'); lg.addColorStop(1, '#ff9a6a'); q.fillStyle = lg; q.fillRect(0, 0, 64, 256); q.fillStyle = 'rgba(255,255,255,.12)'; q.fillRect(0, 0, 32, 256);
      const wall = new X.Mesh(new X.PlaneGeometry(5.5, 3.5), new X.MeshLambertMaterial({ map: M.tex(w, [9, 1]) })); wall.position.set(0, 1.75, -3.25); wall.receiveShadow = true; s.add(wall);
      const g = new X.Group(), y = glow(0xffe14a), v = phong(0x7a3cff); part(g, box(), y, 5.5, 0.07, 0.07, 0, 3.52, -3.22); part(g, box(), v, 5.5, 0.2, 0.08, 0, 0.1, -3.2); for (const x of [-1, 1]) { part(g, box(), v, 0.12, 0.5, 6.6, 2.81 * x, 0.25, 0.05); part(g, box(), y, 0.13, 0.05, 6.6, 2.81 * x, 0.52, 0.05); part(g, box(), v, 0.12, 3.5, 0.14, 2.81 * x, 1.75, -3.22); } part(g, box(), v, 5.74, 0.3, 0.12, 0, -0.14, 3.4); part(g, box(), y, 5.74, 0.05, 0.13, 0, 0.02, 3.4); s.add(M.bake(g));
      // marks for free places, a ring under the chosen piece, a soft light on every lamp
      const dot = new X.RingGeometry(0.2, 0.28, 24), white = glow(0xffffff, { transparent: true, opacity: 0.55, depthWrite: false }); this.dots = new Map();
      for (const n of [...F.spots(false), ...F.spots(true)]) { const m = new X.Mesh(dot, white), p = at(n); if (n < 100) { m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.02, p.z); } else m.position.set(p.x, p.y, p.z + 0.02); m.visible = false; s.add(m); this.dots.set(n, m); }
      this.ring = new X.Mesh(new X.RingGeometry(0.62, 0.72, 40), glow(0xffe14a, { transparent: true, opacity: 0.95, depthWrite: false })); this.ring.visible = false; s.add(this.ring);
      const h = M.canvas(64, 64), e = h.getContext('2d'), rg = e.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,240,190,.75)'); rg.addColorStop(1, 'rgba(255,200,120,0)'); e.fillStyle = rg; e.fillRect(0, 0, 64, 64); this.shine = new X.SpriteMaterial({ map: M.tex(h), blending: X.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 });
      void lam;
    }
    set(S, sel) { // show the save as it is; only new pieces are built
      const put = S.arcade.put; this.sel = sel && put[sel] ? sel : null;
      for (const [id, o] of this.items) if (!put[id]) { this.scene.remove(o); this.items.delete(id); o.traverse(m => { if (m.isMesh && m.geometry.attributes.color) m.geometry.dispose(); }); }
      for (const id in put) {
        let o = this.items.get(id); const it = F.item(id);
        if (!o) { o = new X.Group(); o.add(M.furni(id)); o.userData.t = this.t; if (it.kind === 'lampu') { const l = new X.Sprite(this.shine); l.scale.setScalar(it.wall ? 1.7 : 1.5); l.position.set(0, it.wall ? 0 : 1.25, it.wall ? 0.15 : 0); o.add(l); } this.items.set(id, o); this.scene.add(o); }
        const p = at(put[id][0]); o.position.set(p.x, p.y, p.z); if (!it.wall) o.children[0].scale.setScalar(0.9); o.children[0].rotation.y = it.wall ? 0 : put[id][1] * Math.PI / 2;
      }
      const wall = this.sel ? F.item(this.sel).wall : null, free = this.sel ? F.freeSpots(S, wall) : []; for (const [n, m] of this.dots) m.visible = free.includes(n);
      if ((this.ring.visible = !!this.sel)) { const p = at(put[this.sel][0]); if (wall) { this.ring.rotation.x = 0; this.ring.position.set(p.x, p.y, p.z + 0.03); } else { this.ring.rotation.x = -Math.PI / 2; this.ring.position.set(p.x, 0.03, p.z); } }
      this.put = put;
    }
    fit(w, h, top, bottom) { // the whole room between the header and the tray
      this.w = w; this.h = h; const c = this.cam; c.clearViewOffset(); c.aspect = w / h; c.position.set(0, 13.2, 17); c.lookAt(0, 0.9, 0); c.updateProjectionMatrix(); c.updateMatrixWorld();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of [[-2.88, 0, 3.45], [2.88, 0, 3.45], [-2.88, -0.28, 3.45], [-2.88, 3.58, -3.25], [2.88, 3.58, -3.25]]) { const v = new X.Vector3(...p).project(c), x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; x0 = Math.min(x0 === 9 ? x : x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0 === 9 ? y : y0, y); y1 = Math.max(y1, y); }
      const H = Math.max(80, h - top - bottom), k = Math.min(w * 0.98 / (x1 - x0), H * 0.97 / (y1 - y0)); c.setViewOffset(w * k, h * k, (x0 + x1) / 2 * k - w / 2, (y0 + y1) / 2 * k - (top + H / 2), w, h); c.updateMatrixWorld();
    }
    screen(spot, up) { const p = at(spot), v = new X.Vector3(p.x, p.y + (up || 0), p.z).project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; }
    // the piece or the free place nearest to a tap: { id } or { spot }
    pick(x, y, S) {
      let best = null; const tryAt = (q, o, far) => { const d = Math.hypot(q[0] - x, q[1] - y); if (d < far && (!best || d < best.d)) best = Object.assign({ d }, o); }, cell = Math.abs(this.screen(1)[0] - this.screen(0)[0]);
      for (const id in S.arcade.put) { const n = S.arcade.put[id][0]; for (const u of n < 100 ? [0.15, 0.6, 1.1] : [0]) tryAt(this.screen(n, u), { id }, cell * 0.55); }
      if (this.sel) for (const n of F.freeSpots(S, F.item(this.sel).wall)) tryAt(this.screen(n), { spot: n }, cell * 0.6);
      return best;
    }
    draw(dt) {
      this.t += dt; const t = this.t;
      for (const [id, o] of this.items) { for (const m of o.children[0].userData.moving) m.userData.live(m, t); const age = t - o.userData.t, hop = this.sel === id ? Math.abs(Math.sin(t * 4)) * 0.05 : 0; if (F.item(id).wall) { const k = age < 0.35 ? 0.4 + 0.6 * age / 0.35 : 1; o.children[0].scale.setScalar(k); } else o.children[0].position.y = (age < 0.35 ? (1 - (age / 0.35) ** 2) * 1.5 : 0) + hop; }
      this.view.r.render(this.scene, this.cam);
    }
  }
  G.RoomView = RoomView;
})();

;
/* All sound is made on the spot with Web Audio: no files. Starts only after the first tap. */
(function () {
  const G = globalThis.G;
  const A = (G.audio = { ctx: null, sfx: true, music: true });
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  A.start = function () {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume().catch(() => {}); return; }
    const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return;
    try { A.build(new C()); } catch (e) { A.ctx = null; }
  };
  A.build = function (ctx) {
    A.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.connect(ctx.destination);
    A.out = ctx.createGain(); A.out.gain.value = 0.8; A.out.connect(comp);
    A.sbus = ctx.createGain(); A.sbus.gain.value = A.sfx ? 1 : 0; A.sbus.connect(A.out);
    A.mbus = ctx.createGain(); A.mbus.gain.value = A.music ? 0.26 : 0; A.mbus.connect(A.out);
    const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    now = null; A.noise = n; A.next = ctx.currentTime + 0.1; A.beat = 0;
  };
  A.set = function (sfx, music) {
    A.sfx = sfx; A.music = music; if (!A.ctx) return;
    A.sbus.gain.setTargetAtTime(sfx ? 1 : 0, A.ctx.currentTime, 0.02); A.mbus.gain.setTargetAtTime(music ? 0.26 : 0, A.ctx.currentTime, 0.05);
  };
  A.pause = on => { if (A.ctx) (on ? A.ctx.suspend() : A.ctx.resume()).catch(() => {}); };

  function tone(type, f0, f1, t, len, vol, bus) {
    const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(bus || A.sbus); o.start(t); o.stop(t + len + 0.03);
  }
  function hiss(t, len, vol, f0, f1, q, type, bus) {
    const c = A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.noise; s.loop = true;
    f.type = type || 'bandpass'; f.Q.value = q || 1; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f); f.connect(g); g.connect(bus || A.sbus); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.03);
  }
  const ready = () => A.ctx && A.sfx && A.ctx.state === 'running';
  let lastKnock = 0, coin = 0, coinAt = 0;

  const S = {
    ui(t) { tone('triangle', 660, 880, t, 0.07, 0.18); },
    swing(t) { tone('square', 90, 90, t, 0.05, 0.12); hiss(t, 0.8, 0.13, 420, 900, 2.5); tone('sawtooth', 62, 84, t, 0.8, 0.05); },
    knock(t, v) { if (t - lastKnock < 0.045) return; lastKnock = t; const k = Math.min(1, v / 6); tone('sine', 190 + Math.random() * 60, 70, t, 0.13, 0.12 + 0.5 * k); hiss(t, 0.05 + 0.05 * k, 0.12 + 0.35 * k, 1600, 500, 0.8); },
    hit(t) { tone('sine', 150, 45, t, 0.26, 0.9); hiss(t, 0.14, 0.6, 1200, 200, 0.7); },
    slap(t) { tone('sine', 170, 40, t, 0.3, 0.95); hiss(t, 0.09, 0.8, 2600, 500, 0.6); for (let i = 0; i < 9; i++) { hiss(t + 0.06 + i * 0.06, 0.035, 0.26 * (1 - i / 10), 2600, 1200, 2); tone('sine', 210 + (i % 3) * 45, 90, t + 0.07 + i * 0.06, 0.06, 0.22 * (1 - i / 10)); } },
    hop(t) { tone('square', 520, 1180, t, 0.22, 0.08); tone('triangle', 780, 1560, t, 0.22, 0.14); tone('triangle', 1568, 1568, t + 0.66, 0.22, 0.2); tone('triangle', 2093, 2093, t + 0.74, 0.3, 0.16); },
    coin(t) { coin = t - coinAt < 0.5 ? Math.min(coin + 1, 14) : 0; coinAt = t; const m = 76 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33][coin]; tone('square', mtof(m), mtof(m), t, 0.07, 0.07); tone('triangle', mtof(m + 12), mtof(m + 12), t + 0.03, 0.12, 0.12); },
    perfect(t) { [76, 81, 88].forEach((m, i) => tone('triangle', mtof(m), mtof(m), t + i * 0.05, 0.25, 0.25)); },
    miss(t) { tone('triangle', 330, 180, t, 0.22, 0.25); tone('triangle', 240, 120, t + 0.16, 0.3, 0.25); },
    ouch(t) { tone('sawtooth', 620, 880, t, 0.09, 0.16); tone('sawtooth', 880, 380, t + 0.08, 0.3, 0.16); },
    power(t) { [60, 64, 67, 72, 76, 79].forEach((m, i) => tone('square', mtof(m), mtof(m), t + i * 0.045, 0.14, 0.09)); },
    boom(t) { tone('sine', 120, 28, t, 0.6, 1); hiss(t, 0.5, 0.9, 2500, 90, 0.5, 'lowpass'); for (let i = 0; i < 7; i++) hiss(t + 0.12 + Math.random() * 0.4, 0.04, 0.25, 4000, 1500, 2); },
    streak(t, n) { const m = 67 + Math.min(n, 8) * 2; tone('square', mtof(m), mtof(m), t, 0.1, 0.09); tone('square', mtof(m + 7), mtof(m + 7), t + 0.09, 0.18, 0.09); },
    jackpot(t) { // fanfare, bells and a ticket-printer rattle
      [[60, 0], [64, .12], [67, .24], [72, .36], [67, .54], [72, .66], [76, .84], [79, 1.0], [84, 1.16]].forEach(([m, d]) => { tone('square', mtof(m), mtof(m), t + d, 0.24, 0.11); tone('sawtooth', mtof(m - 12), mtof(m - 12), t + d, 0.24, 0.07); });
      for (let i = 0; i < 22; i++) tone('triangle', i % 2 ? 1760 : 2217, i % 2 ? 1760 : 2217, t + 0.2 + i * 0.085, 0.1, 0.12);
      for (let i = 0; i < 26; i++) hiss(t + 0.3 + i * 0.07, 0.03, 0.14, 3200, 2400, 3);
    },
    buy(t) { [72, 76, 79, 84].forEach((m, i) => tone('triangle', mtof(m), mtof(m), t + i * 0.08, 0.3, 0.24)); hiss(t + 0.3, 0.4, 0.1, 6000, 9000, 1); },
    end(t) { [[72, 0], [71, .14], [72, .28], [76, .42], [79, .6], [84, .78]].forEach(([m, d]) => { tone('triangle', mtof(m), mtof(m), t + d, 0.3, 0.22); tone('square', mtof(m - 12), mtof(m - 12), t + d, 0.2, 0.05); }); },
    win(t) { [72, 76, 79, 84, 88].forEach((m, i) => { tone('square', mtof(m), mtof(m), t + i * 0.07, 0.16, 0.1); tone('triangle', mtof(m + 12), mtof(m + 12), t + i * 0.07, 0.2, 0.12); }); },
    reload(t) { hiss(t, 0.12, 0.1, 900, 2200, 2); tone('sine', 240, 120, t + 0.34, 0.09, 0.3); },
    grow(t) { tone('triangle', 520, 780, t, 0.12, 0.12); tone('triangle', 780, 1040, t + 0.09, 0.14, 0.1); },
    meow(t) { const c = A.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(760, t + 0.12); o.frequency.linearRampToValueAtTime(430, t + 0.42); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(2100, t + 0.14); f.frequency.linearRampToValueAtTime(800, t + 0.42); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32, t + 0.06); g.gain.linearRampToValueAtTime(0.0001, t + 0.45); o.connect(f); f.connect(g); g.connect(A.sbus); o.start(t); o.stop(t + 0.5); }
  };

  /* ---------- Oyen's voice: a buzzing tone through two moving resonances, which is what a throat and a mouth do ----------
     p: the tone over time, m: the two resonances over time (a closed mouth is low, an open one high), both as [share of len, Hz ...];
     trill = [times a second, depth] chops it into a purr, wob = the same for its pitch, air = breath in it */
  function voice(c, out, t, o) {
    const g = c.createGain(), e = o.len, n = c.createGain(), line = (q, k, by) => { o[k].forEach((a, i) => q[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](a[by] * (k === 'p' ? o.pitch : 1), t + a[0] * e)); }, at = o.rise || 0.12, v = o.vol * 0.38;
    n.gain.setValueAtTime(0.0001, t); n.gain.linearRampToValueAtTime(v, t + at * e); n.gain.setValueAtTime(v, t + (o.hold || 0.6) * e); n.gain.linearRampToValueAtTime(0.0001, t + e); g.connect(n); n.connect(out);
    const end = t + e + 0.03, lfo = (rate, depth, to) => { const l = c.createOscillator(), d = c.createGain(); l.frequency.value = rate; d.gain.value = depth; l.connect(d); d.connect(to); l.start(t); l.stop(end); };
    const src = c.createGain(); src.gain.value = 1; for (const [type, k] of [['sawtooth', 1], ['triangle', 0.7]]) { const s = c.createOscillator(), q = c.createGain(); s.type = type; q.gain.value = k; line(s.frequency, 'p', 1); if (o.wob) lfo(o.wob[0], o.wob[1] * o.p[0][1], s.frequency); s.connect(q); q.connect(src); s.start(t); s.stop(end); }
    if (o.air) { const s = c.createBufferSource(), q = c.createGain(); s.buffer = A.noise; s.loop = true; q.gain.value = o.air; s.connect(q); q.connect(src); s.start(t, Math.random() * 0.5); s.stop(end); }
    let from = src; if (o.trill) { const q = c.createGain(); q.gain.value = 1 - o.trill[1] / 2; lfo(o.trill[0], o.trill[1] / 2, q.gain); src.connect(q); from = q; }
    [[1, 3.2, 1], [2, 4.5, 0.75]].forEach(([by, Q, k]) => { const f = c.createBiquadFilter(), q = c.createGain(); f.type = 'bandpass'; f.Q.value = Q; q.gain.value = k; line(f.frequency, 'm', by); from.connect(f); f.connect(q); q.connect(g); });
  }
  const MEW = [ // what Oyen says to a finger
    { len: 0.42, vol: 0.5, p: [[0, 560], [0.3, 820], [1, 520]], m: [[0, 700, 1900], [0.35, 1500, 2900], [1, 800, 1700]] },
    { len: 0.26, vol: 0.5, p: [[0, 860], [0.4, 1060], [1, 900]], m: [[0, 1000, 2600], [0.5, 1500, 3200], [1, 1200, 2700]] },
    { len: 0.5, vol: 0.5, p: [[0, 430], [0.5, 520], [1, 860]], m: [[0, 600, 1500], [0.6, 1100, 2300], [1, 1500, 3000]] },
    { len: 0.72, vol: 0.45, p: [[0, 520], [0.25, 760], [0.7, 700], [1, 420]], m: [[0, 700, 1700], [0.3, 1600, 2900], [0.75, 1300, 2500], [1, 600, 1400]], wob: [7, 0.04] },
    { len: 0.24, vol: 0.55, p: [[0, 470], [0.3, 540], [1, 380]], m: [[0, 900, 2000], [0.4, 1250, 2300], [1, 900, 1800]] }
  ];
  let lastMew = -1;
  const V = { // name -> [who may cut whom short, the pieces: [start, sound]]
    girang: [4, () => [[0, { len: 0.27, vol: 0.55, p: [[0, 640], [0.5, 1000], [1, 900]], m: [[0, 900, 2200], [0.5, 1700, 3300], [1, 1300, 2800]] }], [0.31, { len: 0.62, vol: 0.6, p: [[0, 720], [0.35, 1240], [0.7, 1120], [1, 760]], m: [[0, 900, 2200], [0.35, 1800, 3500], [0.75, 1600, 3100], [1, 900, 2000]], wob: [9, 0.05] }]]],
    jerit: [4, () => [[0, { len: 0.36, vol: 0.46, rise: 0.05, hold: 0.45, p: [[0, 800], [0.15, 1650], [0.5, 1420], [1, 880]], m: [[0, 1400, 3000], [0.2, 2000, 3800], [1, 1300, 2800]], air: 0.5, wob: [31, 0.09] }]]],
    geram: [3, () => [[0, { len: 0.5, vol: 1.6, rise: 0.25, p: [[0, 150], [0.5, 205], [1, 160]], m: [[0, 700, 1500], [0.5, 1050, 2000], [1, 760, 1600]], trill: [33, 0.85], air: 0.35 }]]],
    // the taunts
    tawa: [2, () => [[0, 690], [0.13, 740], [0.26, 690], [0.39, 640], [0.52, 590]].map(([d, f], i) => [d, { len: i === 4 ? 0.2 : 0.11, vol: 0.62 - i * 0.03, rise: 0.15, p: [[0, f * 1.12], [1, f * 0.82]], m: [[0, 1300, 2600], [1, 900, 2100]], air: 0.35 }])],
    kuap: [2, () => [[0, { len: 1.15, vol: 0.5, rise: 0.35, hold: 0.55, p: [[0, 430], [0.35, 640], [1, 300]], m: [[0, 600, 1500], [0.4, 1500, 2700], [0.8, 900, 1900], [1, 500, 1300]], air: 0.45 }], [1.2, { len: 0.12, vol: 0.4, p: [[0, 420], [1, 360]], m: [[0, 700, 1500], [1, 500, 1200]] }]]],
    tangis: [2, () => [[0, { len: 0.55, vol: 0.5, p: [[0, 620], [0.25, 780], [1, 560]], m: [[0, 700, 1700], [0.4, 1150, 2300], [1, 700, 1600]], wob: [8, 0.09] }], [0.62, { len: 0.7, vol: 0.45, p: [[0, 580], [0.2, 700], [1, 400]], m: [[0, 700, 1700], [0.4, 1050, 2200], [1, 600, 1400]], wob: [7, 0.11] }]]],
    kaget: [2, () => [[0, { len: 0.1, vol: 0.45, p: [[0, 520], [1, 900]], m: [[0, 1000, 2400], [1, 1400, 3000]], air: 1.2 }], [0.13, { len: 0.27, vol: 0.55, rise: 0.05, p: [[0, 900], [0.25, 1450], [1, 1250]], m: [[0, 1200, 2800], [0.3, 1900, 3600], [1, 1500, 3100]] }]]],
    mrrp: [2, () => [[0, { len: 0.34, vol: 0.9, p: [[0, 440], [0.5, 510], [1, 800]], m: [[0, 700, 1500], [0.6, 900, 1900], [1, 1250, 2500]], trill: [27, 0.95] }], [0.42, { len: 0.34, vol: 0.55, p: [[0, 560], [1, 380]], m: [[0, 800, 1700], [1, 600, 1300]] }]]],
    meong: [1, () => { let i; do i = Math.floor(Math.random() * MEW.length); while (i === lastMew); lastMew = i; return [[0, MEW[i]]]; }]
  };
  let now = null;     // the sound Oyen is making: { rank, until, out }
  A.cats = Object.keys(V); A.voice = (c, out, name, t, pitch, pace) => { let end = t; for (const [d, o] of V[name][1]()) { const len = o.len * pace; voice(c, out, t + d * pace, Object.assign({}, o, { len, pitch })); end = Math.max(end, t + d * pace + len); } return end; };
  A.cat = (name, wait) => { // one mouth: the more important sound wins, and an equal one replaces what is being said
    if (!ready()) return false; try {
      const c = A.ctx, t = c.currentTime + (wait || 0) + 0.004, rank = V[name][0]; if (now && now.until > c.currentTime && (now.rank > rank || (now.rank === rank && now.name === name && c.currentTime - now.at < 0.16))) return false;
      if (now && now.until > c.currentTime) { const g = now.out.gain; g.cancelScheduledValues(c.currentTime); g.setTargetAtTime(0, c.currentTime, 0.012); }
      const out = c.createGain(); out.gain.value = 1; out.connect(A.sbus); now = { name, rank, out, at: c.currentTime, until: 0 }; now.until = A.voice(c, out, name, t, 0.94 + Math.random() * 0.13, 0.93 + Math.random() * 0.14); return true;
    } catch (e) { return false; }
  };

  A.names = Object.keys(S);
  A.play = (name, a) => { if (ready()) { try { S[name](A.ctx.currentTime + 0.002, a); } catch (e) { /* a lost sound never stops the game */ } } };
  A.force = (name, t, a) => S[name](t, a);

  // A cheerful 8-bar loop: bass, chords on the off-beat, a small tune. 16 steps a bar.
  const CH = [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50], [48, 52, 55], [40, 43, 47], [41, 45, 48], [43, 47, 53]];
  const TUNE = '7.9.c..97.4.....|c.9.7..4.......|5.7.9..c.9.7....|7..b..e..d.b....|7.9.c..ec.9.....|b.9.7..4.7......|5.9.c..e.c.9....|b.d.e..d.b.7....'.split('|');
  const N = { 4: 64, 5: 65, 7: 67, 9: 69, b: 71, c: 72, d: 74, e: 76 };
  A.note = function (i, t, st) {
    const bar = Math.floor(i / 16) % 8, s = i % 16, ch = CH[bar], b = A.mbus;
    if (s % 4 === 0) tone('triangle', mtof(ch[0] - (s === 8 ? 5 : 0)), mtof(ch[0] - (s === 8 ? 5 : 0)), t, st * 3, 0.5, b);
    if (s % 4 === 2) for (const m of ch) tone('square', mtof(m + 12), mtof(m + 12), t, st * 1.1, 0.055, b);
    if (s % 8 === 4) hiss(t, 0.09, 0.16, 1900, 1200, 0.8, 'bandpass', b); if (s % 2 === 0) hiss(t, 0.025, 0.07, 8000, 8000, 1, 'highpass', b);
    if (s % 8 === 0) tone('sine', 130, 45, t, 0.12, 0.5, b);
    const k = N[TUNE[bar][s]]; if (k && Math.floor(i / 128) % 2 === 0) tone('square', mtof(k + 12), mtof(k + 12), t, st * 1.8, 0.085, b);
    else if (k) tone('triangle', mtof(k + 12), mtof(k + 12), t, st * 2.4, 0.16, b);
  };
  A.tick = function (fast) { // called every frame, queues a little ahead
    if (!A.ctx || !A.music || A.ctx.state !== 'running') return;
    const st = 60 / (fast ? 138 : 122) / 4, now = A.ctx.currentTime; if (A.next < now - 0.3) A.next = now + 0.05;
    while (A.next < now + 0.18) { A.note(A.beat, A.next, st); A.beat = (A.beat + 1) % 256; A.next += st; }
  };
})();

;
/* Two phones, one duel. Each phone plays its own table and sends only its score; nothing here draws, and nothing here touches the
   network until a room is made or joined. The rooms live in a Firebase Realtime Database, reached with plain fetch and EventSource:
     duel/CODE = { made, seed, p1: P, p2: P }      P = { j joined, t last sign of life, r ready, s score, d done, x left, m a name (up to 10 letters, only if one was given), e the last taunt (its number and a letter of G.TAUNTS), w "the other one was gone", a }
     a = { n how many attacks this player has sent, k eight letters }      see `word` below; rules and phones of the first version know nothing of it
     key/CODE/p1|p2 = { k secret, t }              nobody can read this; it is what keeps one player out of the other one's half
   All moments are the database's own clock. duel/rules.json holds the rules that go with this file. */
(function () {
  const G = globalThis.G, NOW = { '.sv': 'timestamp' }, ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', hold = ms => new Promise(r => setTimeout(r, ms));
  const bytes = n => crypto.getRandomValues(new Uint8Array(n)), newCode = () => [...bytes(6)].map(b => ABC[b % 32]).join(''), newKey = () => [...bytes(16)].map(b => b.toString(16).padStart(2, '0')).join('');

  /* k, letter by letter: the version of this line, the kind of our last attack, our swings (2), how many of the other one's attacks have
     been dealt with, how the last of those ended (h it hit, b it was blocked), and what our crown is worth in hundreds (2) */
  const VERSION = 'c', OLD = 1200000, L = n => String.fromCharCode(97 + n % 26), LL = n => L(Math.floor(n / 26)) + L(n), un = c => c.charCodeAt(0) - 97, un2 = (s, i) => un(s[i]) * 26 + un(s[i + 1]);
  const hear = p => { const a = p && p.a, k = a && a.k; if (typeof k !== 'string' || !/^[a-z]{8}$/.test(k)) return null; return { v: k[0], n: +a.n || 0, kind: k[1], swings: un2(k, 2), got: k[4], end: k[5], pot: un2(k, 6) * 100 }; };

  class Duel {
    constructor(on, opts) {
      this.on = on; const D = this.set = Object.assign({}, G.DUEL, opts); this.url = D.url.replace(/\/+$/, ''); this.get = D.fetch || ((u, o) => fetch(u, o)); this.t = D.time || (() => Date.now()); this.ES = D.EventSource || globalThis.EventSource;
      this.name = Duel.tidy(D.name); this.state = 'new'; this.room = null; this.code = ''; this.n = ''; this.key = ''; this.me = { s: 0 }; this.offset = 0; this.rtt = Infinity; this.echo = this.ack = this.sent = this.opened = this.tried = 0; this.busy = false; this.no = 0; this.start = 0;
      this.shots = 0; this.kind = 'a'; this.swings = 0; this.got = 0; this.end = 'a'; this.pot = G.JACKPOT; this.flying = false; this.inc = null; this.jibe = ''; this.jibes = 0; this.jibeAt = this.heardAt = -1e9; this.noJibes = false;
    }
    static clean(t) { // whatever was typed or pasted: a code, or a whole link that holds one
      t = String(t || ''); const m = /#duel=([A-Za-z0-9]+)/.exec(t); return (m ? m[1] : t).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
    static tidy(t) { // a name as it may be sent and shown: plain letters on one line, at most 10. What comes from the other phone goes through here too
      t = (typeof t === 'string' ? t : '').slice(0, 200).normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0]/gu, '').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim(); let o = ''; for (const c of t) { if (o.length + c.length > 10) break; o += c; } return o.trim(); }
    static right(c) { return /^[A-HJ-NP-Z2-9]{6}$/.test(c); }

    /* ---------- the clock both phones share ---------- */
    get now() { return this.t() + this.offset; }
    get left() { return this.start ? this.start + this.set.secs * 1000 - this.now : 0; }        // until the whistle, in ms
    get foe() { return (this.room && this.room[this.n === 'p1' ? 'p2' : 'p1']) || null; }
    get mine() { return (this.room && this.room[this.n]) || null; }
    get quiet() { return this.foe ? this.now - this.foe.t : 0; }                                  // how long the other phone has said nothing
    get cut() { return this.t() - Math.max(this.echo, this.ack); }                              // how long this phone has been cut off
    get hears() { return this.t() - this.echo < 3500; }
    get word() { const a = { k: VERSION + this.kind + LL(Math.min(675, this.swings)) + L(this.got) + this.end + LL(Math.min(675, Math.round(this.pot / 100))) }; if (this.shots) a.n = this.shots; return a; }
    get live() { return ['wait', 'count', 'play', 'last'].includes(this.state); }

    /* ---------- talking to the database ---------- */
    async call(path, method, body, ms) { // -> [status, data]; 0 = nothing came back
      const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 7000);
      try {
        const r = await this.get(this.url + path + '.json' + (method === 'PATCH' ? '?print=silent' : ''), { method, body: body && JSON.stringify(body), signal: c.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: !!(body && this.state === 'off') });
        const text = await r.text(); let d = null; try { d = text ? JSON.parse(text) : null; } catch (e) { return [r.ok ? 0 : r.status, null]; } return [r.status, d];
      } catch (e) { return [0, null]; } finally { clearTimeout(t); }
    }
    get foeName() { return this.foe ? Duel.tidy(this.foe.m) : ''; }
    write(half, more) { const m = (this.mine && this.mine.m) || this.name; if (m) half.m = m; if (this.jibe) half.e = this.jibe; return this.call('/', 'PATCH', Object.assign({ ['duel/' + this.code + '/' + this.n]: half, ['key/' + this.code + '/' + this.n]: { k: this.key, t: NOW } }, more)); }
    static why(s) { return s === 0 ? 'net' : s === 401 || s === 403 ? 'denied' : 'server'; }

    async make(fixed) {
      this.state = 'busy'; this.n = 'p1'; this.key = newKey();
      for (let i = 0, lost = false; i < 4; i++) {
        this.code = fixed || newCode(); const at = 'duel/' + this.code, [s] = await this.write({ j: NOW, t: NOW, s: 0, a: this.word }, { [at + '/made']: NOW, [at + '/seed']: new DataView(bytes(4).buffer).getUint32(0) });
        if (this.state !== 'busy') return; if (s === 200 || s === 204) return this.enter();
        if (fixed && s === 401) return lost && await this.ours() ? this.enter() : this.state === 'busy' && this.join(fixed); if (!s) lost = true; if (i === 3 || (s !== 401 && s !== 0)) return this.fail(Duel.why(s)); if (!s) await hold(600); if (this.state !== 'busy') return;
      }
    }
    async ours() { const [g, room] = await this.call('/duel/' + this.code, 'GET'); if (g !== 200 || !room || !room.p1) return false; const [s] = await this.write({ j: room.p1.j, t: NOW, s: 0, a: this.word }); return s === 200 || s === 204; }   // made it after all, only the answer got lost
    async join(code) {
      this.state = 'busy'; this.n = 'p2'; this.key = newKey(); this.code = Duel.clean(code); if (!Duel.right(this.code)) return this.fail('code');
      for (let i = 0, sent = false; i < 4; i++) {
        const [g, room] = await this.call('/duel/' + this.code, 'GET'); if (this.state !== 'busy') return;
        if (g !== 200) { if (g || i === 3) return this.fail(Duel.why(g)); await hold(600); if (this.state !== 'busy') return; continue; }
        if (!room || !room.p1) return this.fail('none'); if (room.p1.x) return this.fail('closed'); if (room.p2 && !sent) return this.fail('full'); { const w = hear(room.p1); if (!w || w.v !== VERSION) return this.fail(w && w.v > VERSION ? 'newer' : 'older'); }
        const [s] = await this.write({ j: room.p2 ? room.p2.j : NOW, t: NOW, s: 0, a: this.word }); if (this.state !== 'busy') return;     // sent = our first try may have arrived although no answer did
        if (s === 200 || s === 204) return this.enter(); if (s) return this.fail(room.p2 ? 'full' : s === 401 ? 'closed' : 'server'); sent = true; await hold(600); if (this.state !== 'busy') return;
      }
      this.fail('net');
    }
    async check(code) { // what a link leads to, before anything is pressed: { why } as for a failed join, or { name } when there is a free place
      if (!Duel.right(code)) return { why: 'code' }; let g, room; for (let i = 0; i < 2; i++) { [g, room] = await this.call('/duel/' + code, 'GET'); if (g) break; await hold(600); } if (g !== 200) return { why: Duel.why(g) };
      const p = room && room.p1, name = p ? Duel.tidy(p.m) : '', w = hear(p); if (!p) return { why: 'none' }; if (p.x || (room.p2 && room.p2.x && !room.p2.r)) return { why: 'closed', name }; if (room.p2) return { why: 'full', name };
      if (p.t - room.made > OLD - 10000 || (this.t() - room.made > OLD && await this.date() - room.made > OLD)) return { why: 'old', name }; if (!w || w.v !== VERSION) return { why: w && w.v > VERSION ? 'newer' : 'older', name }; return { name };
    }
    async date() { try { const r = await this.get(location.pathname, { method: 'HEAD', cache: 'no-store' }), d = Date.parse(r.headers.get('date')); return d || this.t(); } catch (e) { return this.t(); } }   // a phone's own clock may be wrong; the site's is not
    async back(d) { // the page was thrown out of memory while its room waited: go on with that room
      this.state = 'busy'; this.n = d.n; this.key = d.key; this.code = d.code; const [g, room] = await this.call('/duel/' + this.code, 'GET'); if (this.state !== 'busy') return;
      if (g !== 200 || !room || !room[this.n] || room[this.n].r || room[this.n].x) return this.fail('gone'); this.enter();
    }
    enter() { this.state = 'wait'; this.since = this.t(); this.ack = this.echo = this.t(); this.on('room', this.code); this.listen(); this.timer = setInterval(() => this.tick(), 200); }

    listen() {
      if (this.es) this.es.close(); this.opened = this.t(); const es = this.es = new this.ES(this.url + '/duel/' + this.code + '.json');
      const put = merge => e => { if (es !== this.es || !this.live) return; let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m && typeof m.path === 'string') { this.take(m.path, m.data, merge); this.heard(); } };
      es.addEventListener('put', put(false)); es.addEventListener('patch', put(true)); es.onerror = () => {};   // tick() opens a new one when this one stays silent
    }
    take(path, data, merge) {
      if (merge && data) { for (const k in data) this.take(path + '/' + k, data[k], false); return; }
      const way = path.split('/').filter(Boolean); if (!way.length) { this.room = data; return; }
      let o = this.room = this.room || {}; while (way.length > 1) { const k = way.shift(); o = o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {}; } if (data === null) delete o[way[0]]; else o[way[0]] = data;
    }
    heard() {
      const m = this.mine, f = this.foe; if (!m) return;
      if (m.t !== this.seenT) { // our own sign of life came round: we are connected, and it tells the database's time
        this.seenT = m.t; this.echo = this.t(); if (this.sent) { const rtt = this.t() - this.sent, o = m.t - this.sent - rtt / 2; if (rtt < this.rtt || Math.abs(o - this.offset) > rtt / 2 + 200) { this.offset = o; this.rtt = rtt; } this.clock = true; this.sent = 0; }
      }
      this.tick();
      if (this.live && f && f.s !== this.lastFoe) { this.lastFoe = f.s; this.on('foe', f.s); }
    }

    /* ---------- five times a second ---------- */
    tick() {
      if (!this.live) return; const t = this.t(), m = this.mine, f = this.foe, D = this.set;
      if (t - this.echo > 5000 && t - this.opened > 5000) this.listen();
      const w = f && hear(f); if (f && (!w || w.v !== VERSION)) { this.leave(); return this.on('fail', w && w.v > VERSION ? 'newer' : 'older'); }
      if (f && f.w && this.start) return this.over('lost', -1);
      if (f && f.x && !f.d) return this.start ? this.over('left', 1) : this.n === 'p2' ? this.fail('closed') : this.fail('left');
      if (this.state === 'wait') {
        if (f && m && this.clock && this.hears && !this.me.r && this.quiet < 4000) { this.me.r = NOW; this.tried = 0; }
        if (f && !this.met) { this.met = true; this.on('met'); }
        if (m && f && m.r && f.r) { this.start = Math.max(m.r, f.r) + D.lead; this.state = 'count'; this.on('count', this.room.seed); }
        else if (t - this.since > OLD) return this.fail('old');
      }
      if (this.state === 'count' && this.now >= this.start) { this.state = 'play'; this.on('go'); }
      if (this.state === 'play' && this.left <= 0) { this.state = 'last'; this.on('time'); }
      if (this.start) {
        if (this.cut > D.gone) return this.over('lost', -1);
        if (f && m && f.d && m.d) return this.over('done', Math.sign(m.s - f.s));
        if (f && !f.d && this.hears && this.quiet > D.gone + 400) { if (!this.me.w) { this.me.w = true; this.tried = 0; } } else if (this.me.w && !this.busy) delete this.me.w;
        if (m && m.d && f && this.left < -25000) return this.over('done', Math.sign(m.s - f.s));                       // it says it is there, but never hands in a score
      }
      if (this.start && f && f.e !== this.foeJibe) { // a taunt: at most one every few seconds is shown, whatever the other phone sends
        this.foeJibe = f.e; if (typeof f.e === 'string' && /^[1-9][0-9]?[a-d]$/.test(f.e) && t - this.heardAt > D.taunt * 800) { this.heardAt = t; this.on('taunt', f.e.slice(-1)); }
      }
      if (this.start && w) {
        if (w.swings !== this.foeSwings) { this.foeSwings = w.swings; this.on('swings', w.swings); }
        if (this.flying && w.got === L(this.shots)) { this.flying = false; this.on('landed', { kind: this.kind, blocked: w.end === 'b', pot: w.pot }); }
        if (this.state === 'play' && !this.inc && w.n > this.got) { this.inc = { kind: w.kind, n: w.n, at: this.t() + D.warn }; this.on('warn', w.kind); }
        if (this.inc && this.state !== 'play') { this.inc = null; this.on('whistle'); }                                    // the time ran out on it
        if (this.inc && this.t() >= this.inc.at) this.strike(false);
      }
      const word = this.word, fast = this.start || f, dirty = m && (this.me.s !== m.s || (this.me.d && !m.d) || (this.me.w && !m.w) || (this.me.r && !m.r) || !m.a || m.a.k !== word.k || (m.a.n || 0) !== this.shots || (m.e || '') !== this.jibe);
      if (m && !this.busy && t - this.tried > (dirty ? 300 : fast ? 1000 : 4000)) this.beat();
    }
    async beat() {
      const m = this.mine, me = Object.assign({}, this.me), half = Object.assign({ j: m.j, t: NOW, s: Math.max(me.s, m.s), a: this.word }); if (m.r || me.r) half.r = m.r || NOW; if (me.d || m.d) half.d = true; if (me.w || m.w) half.w = true;
      const e = this.jibe, fresh = e && e !== m.e; this.busy = true; this.tried = this.sent = this.t(); const [s] = await this.write(half); this.busy = false; if (!this.live) return;
      if (fresh && (s === 401 || s === 403)) { this.sent = 0; this.tried = 0; this.jibe = ''; this.noJibes = true; this.on('taunt', ''); return; }   // rules from before there were taunts: go on without
      if (s === 200 || s === 204) { this.ack = this.t(); this.no = 0; if (me.w) { this.won = true; return this.over('gone', 1); } }
      else { this.sent = 0; if (me.w) delete this.me.w; if (s && ++this.no > 4) this.start ? this.over('lost', -1) : this.fail(Duel.why(s)); }
    }

    /* ---------- attacks ---------- */
    get armed() { return this.state === 'play' && !this.flying && this.shots < 99; }     // one at a time: the next may go when the other phone has said how the last one ended
    fire(kind) { if (!this.armed) return false; this.shots++; this.kind = kind; this.flying = true; this.tried = 0; this.tick(); return true; }
    strike(blocked) { const c = this.inc; if (!c) return false; this.inc = null; this.got = c.n; this.end = blocked ? 'b' : 'h'; this.on(blocked ? 'blocked' : 'hit', c.kind); this.tried = 0; this.tick(); return true; }
    get cheeky() { return !!this.start && this.live && !this.noJibes && this.t() - this.jibeAt >= this.set.taunt * 1000; }
    taunt(kind) { if (!this.cheeky || !G.TAUNTS[kind]) return false; this.jibeAt = this.t(); this.jibes = this.jibes % 99 + 1; this.jibe = this.jibes + kind; this.tried = 0; this.tick(); return true; }
    swung(n, pot) { this.swings = n; this.pot = pot; }

    /* ---------- the same two once more: the next room's code follows from this one, so nobody has to type it ---------- */
    get next() { let h = (this.room && this.room.seed) >>> 0; for (const c of this.code) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; const r = G.rng(h); let t = ''; while (t.length < 6) t += ABC[Math.floor(r() * 32)]; return t; }
    async look() { // on the result page: does the other one want to, or have they gone?
      const f = this.foe ? (this.n === 'p1' ? 'p2' : 'p1') : ''; if (!f) return {}; const [[a, room], [b, old]] = await Promise.all([this.call('/duel/' + this.next, 'GET'), this.call('/duel/' + this.code + '/' + f, 'GET')]); return { wants: a === 200 && !!(room && room.p1 && !room.p1.x), gone: b === 200 && !!(old && old.x) || a === 200 && !!(room && room.p1 && room.p1.x) }; }
    bye() { const m = this.mine; if (m && m.r && !this.said) { this.said = true; this.write(Object.assign({ j: m.j, t: NOW, r: m.r, d: true, s: Math.max(m.s, this.me.s), x: true, a: this.word }, (m.w || this.won) && { w: true })); } }   // off the result page: no use waiting for us

    /* ---------- what the game tells us ---------- */
    score(n) { if (n > this.me.s) { this.me.s = Math.min(200000, Math.round(n)); if (this.live) this.tick(); } }
    done(n) { this.score(n); this.me.d = true; this.tick(); }
    wake() { if (!this.live) return; if (this.t() - this.echo > 2500) { this.tried = 0; this.listen(); } this.tick(); }     // the page is looked at again
    leave() { // on purpose: tell the other phone, so nobody waits
      if (this.live && this.mine) { const m = this.mine, h = { j: m.j, t: NOW, s: Math.max(m.s, this.me.s), x: true }; if (m.r) h.r = m.r; if (m.a) h.a = m.a; const t = async i => { const [s] = await this.write(h); if (!s && i < 3) { await hold(1500); t(i + 1); } }; this.state = 'off'; t(0); } this.stop(); this.state = 'off'; }
    stop() { clearInterval(this.timer); if (this.es) this.es.close(); this.es = null; }
    fail(why) { this.stop(); this.state = 'off'; this.on('fail', why); }
    over(why, won) { const m = this.mine, f = this.foe; this.stop(); this.state = 'off'; this.on('over', { why, won, mine: Math.max(this.me.s, (m && m.s) || 0), theirs: (f && f.s) || 0 }); }
  }
  G.Duel = Duel;
})();

;
/* The QR code of a duel's link, and the camera that reads one. Pictures from the camera are looked at in memory, one at a time, and thrown
   away; nothing is saved or sent. Phones differ in what they can read by themselves (an iPhone's browsers: nothing), so all use vendor/qr.js. */
(function () {
  const G = globalThis.G;
  G.qr = { // dark on white with the four empty modules around it that readers need
    draw(canvas, text) {
      const q = globalThis.qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(), px = 16, w = canvas.width = canvas.height = (n + 8) * px, g = canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); g.fillStyle = '#0b1230';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * px, (y + 4) * px, px, px);
    },
    read(d, w, h) { const r = globalThis.jsQR(d, w, h, { inversionAttempts: 'dontInvert' }); return r ? r.data : null; }
  };
  /* what of the picture is looked at, in turn: the whole square on screen, coarse and fine, and its middle for a code that is small or far */
  const VIEWS = [[1, 420], [0.5, 420], [1, 620], [0.7, 560]];

  function bright(d, w) { // a picture from a dark room or a pale screen: average the grain away and spread the greys over the whole range
    const h = new Uint32Array(256), m = d.length; let n = 0; for (let i = 1; i < m; i += 28) { h[d[i]]++; n++; } let lo = 0, hi = 255; for (let k = h[0]; k < n * 0.01; k += h[++lo]); for (let k = h[255]; k < n * 0.01; k += h[--hi]); if (hi - lo > 140 || hi - lo < 8) return;
    const t = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) t[i] = (i - lo) * 255 / (hi - lo); const a = new Uint16Array(m / 4); for (let y = 0, i = 0; y < w; y++) for (let x = 0; x < w; x++, i++) { const l = i - (x > 0), q = i + (x < w - 1); a[i] = d[l * 4 + 1] + d[i * 4 + 1] + d[q * 4 + 1]; }
    for (let i = 0; i < a.length; i++) { const v = t[Math.round((a[i < w ? i : i - w] + a[i] + a[i + w < a.length ? i + w : i]) / 9)]; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
  }

  class Scan { // on(event, x): 'on' the picture runs, 'text' something was read, 'fail' with why: denied | none | busy | cannot
    constructor(video, on) { this.video = video; this.on = on; this.state = 'new'; this.n = 0; }
    async start() {
      this.state = 'ask'; const m = globalThis.navigator && navigator.mediaDevices; if (!m || !m.getUserMedia) return this.fail('cannot'); let s;
      try { s = await m.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }); }
      catch (e) { const n = (e && e.name) || ''; return this.fail(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'none' : n === 'NotSupportedError' || n === 'TypeError' ? 'cannot' : 'busy'); }
      this.stream = s; if (this.state !== 'ask') return this.stop();          // closed while the phone was still asking
      if (document.hidden) return this.fail('away'); const v = this.video; for (const t of s.getTracks()) t.onended = () => this.fail('busy');
      this.state = 'on'; v.muted = true; v.playsInline = true; v.srcObject = s; try { const p = v.play(); if (p) p.catch(() => {}); } catch (e) { /* the picture starts by itself, or the wait below ends */ }
      this.wait = 0; this.on('on'); this.look();
    }
    look() { // a little work, then a rest twice as long, so the picture stays smooth on a slow phone
      if (this.state !== 'on') return; const v = this.video, t = performance.now();
      if (v.readyState >= 2 && v.videoWidth) { this.wait = 0; const x = this.read(v); if (x) this.on('text', x); } else if (++this.wait > 80) return this.fail('busy');   // eight seconds without a picture
      if (this.state === 'on') setTimeout(() => this.look(), Math.max(100, Math.min(400, 2 * (performance.now() - t))));
    }
    read(v) {
      const [part, most] = VIEWS[this.n++ % VIEWS.length], side = Math.min(v.videoWidth, v.videoHeight) * part, w = Math.round(Math.min(most, side)), c = this.canvas = this.canvas || document.createElement('canvas'); if (c.width !== w) c.width = c.height = w;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, w, w); const d = g.getImageData(0, 0, w, w).data; bright(d, w); return G.qr.read(d, w, w);
    }
    get live() { return this.state === 'on'; }
    fail(why) { if (this.state === 'off') return; this.stop(); this.on('fail', why); }
    stop() { this.state = 'off'; if (this.stream) for (const t of this.stream.getTracks()) { t.onended = null; t.stop(); } this.stream = null; if (this.video.srcObject) this.video.srcObject = null; if (this.canvas) { this.canvas.width = this.canvas.height = 0; this.canvas = null; } }
  }
  G.Scan = Scan;
})();

;
/* Screens, saving, input and the frame loop. */
(function () {
  const G = globalThis.G, T = G && G.T, $ = id => document.getElementById(id), all = q => [...document.querySelectorAll(q)];
  const app = $('app'), A = G && G.audio, F = G && G.meta, fmt = G && G.fmt;
  const broken = () => { all('.sheet').forEach(s => (s.hidden = true)); $('broken').hidden = false; };
  if (!globalThis.THREE || !globalThis.CANNON || !G || !G.View || !G.RoomView) { broken(); return; }

  /* ---------- saved progress (this device only) ---------- */
  const KEY = 'gubrak.v1', fresh = { tickets: 0, own: [], hat: null, coat: 'b-oren', paw: 'c-cakar', room: 's-neon', best: { mesin: 0 }, level: 1, jack: {}, up: {}, stars: 0, show: null, arcade: {}, rounds: 0, sfx: true, music: true };
  /* ERA is a mark of its own, changed only by a wipe. A save made before the last wipe carries an older mark: it is never read again,
     and a tab that still holds one stops saving and starts fresh too. */
  const ERA = 'gubrak.era', eraNow = () => { try { return +localStorage.getItem(ERA) || 0; } catch (e) { return 0; } };
  let S, stale = false;
  // a whole save from whatever was stored or brought in
  function whole(d) { const s = Object.assign(JSON.parse(JSON.stringify(fresh)), d); s.best = Object.assign({}, fresh.best, d.best); if (!Array.isArray(s.own)) s.own = []; s.tickets = Math.max(0, +s.tickets || 0); if (!s.jack || typeof s.jack !== 'object') s.jack = {}; return F.tidy(s); }
  function load() {
    S = whole({}); const era = eraNow();
    try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && typeof d === 'object' && (+d.era || 0) >= era) S = whole(d); } catch (e) { /* private mode: play without saving */ }
    if (era) S.era = era;
  }
  load();
  const save = () => { if (stale || eraNow() > (S.era || 0)) { stale = true; return; } try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* same */ } };
  const owns = id => F.owns(S, id);
  A.sfx = S.sfx !== false; A.music = S.music !== false;

  // a table opens once the one before it has given enough tickets in one sitting
  const L = G.LEVELS, bestOf = (n, s) => +(s || S).best[L[n - 1].best] || 0, unlocked = (n, s) => n === 1 || (unlocked(n - 1, s) && bestOf(n - 1, s) >= L[n - 1].goal), jackOf = n => Math.max(F.perks(S).jack, +S.jack[n] || 0);
  const checkLevel = () => { if (!L[S.level - 1] || !unlocked(S.level)) S.level = 1; }; checkLevel();

  let view, sim, round, screen = 'title', back = 'title', banked = 0, live = false;
  let oldBest = 0, speed = 1, slowT = 0, acc = 0, last = 0, gain = null, shoutT = 0, shoutRank = 0, tipT = '', armed = null;
  const calm = !!(globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const buzz = p => { try { if (S.sfx && navigator.vibrate) navigator.vibrate(p); } catch (e) { /* no motor */ } };

  /* ---------- screens ---------- */
  function show(name) {
    screen = name; app.dataset.screen = name; if (name !== 'duel') scanOff();
    for (const id of ['title', 'help', 'shop', 'paused', 'end', 'wipe', 'move', 'moveyes', 'starask', 'arcade', 'duel', 'duelquit', 'duelend']) $(id).hidden = id !== name;
    if (name !== 'play') { armed = null; }
    bankText();
  }
  const go = name => { if (screen !== 'shop' && screen !== 'help' && screen !== 'arcade') back = screen; A.start(); A.play('ui'); show(name); if (name === 'shop') openShop(); if (name === 'arcade') openRoom(); };
  function bankText() { all('.bank').forEach(b => (b.textContent = fmt(S.tickets))); }
  function setText() { all('[data-set]').forEach(b => { const k = b.dataset.set, on = S[k] !== false; b.setAttribute('aria-pressed', on); b.textContent = (k === 'sfx' ? 'Suara ' : 'Musik ') + (on ? 'nyala' : 'mati'); }); }

  function shout(main, sub, cls, ms, rank) {
    rank = rank || 1; if (shoutT > 0 && rank < shoutRank) return;
    const el = $('shout'); el.textContent = ''; el.className = 'game ' + (cls || '');
    const b = document.createElement('b'); b.textContent = main; el.append(b);
    if (sub) { const s = document.createElement('span'); s.textContent = sub; el.append(s); }
    void el.offsetWidth; el.classList.add('in'); shoutT = (ms || 1100) / 1000; shoutRank = rank;
  }
  const popPool = []; let popI = 0;
  for (let i = 0; i < 10; i++) { const d = document.createElement('div'); d.className = 'plus'; $('pops').append(d); popPool.push(d); }
  function pop(text, x, y, z, big) {
    const d = popPool[popI++ % popPool.length], p = view.project(x, y, z);
    d.textContent = text; d.className = 'plus' + (big ? ' huge' : ''); d.style.transform = `translate(${Math.round(G.clamp(p.x - 30, 6, view.w - (big ? 170 : 110)))}px, ${Math.round(G.clamp(p.y, 90, view.h - 150))}px)`;
    void d.offsetWidth; d.classList.add('fly');
  }

  function tip(t) { if (t !== tipT) { tipT = t; $('tip').textContent = t; } }
  function iconCanvas(kind, tint, size) { const c = G.models.canvas(size, size), g = c.getContext('2d'); g.fillStyle = tint; g.fillRect(0, 0, size, size); g.translate(size * 0.1, size * 0.1); G.models.icon(g, kind, size * 0.8 / 100); return c; }
  const CHANGE = { balik: 'Balik arah', cepat: 'Ngebut', lambat: 'Melambat' }, times = F.dec;
  let chipKey = '';
  function hud() {
    $('won').textContent = fmt(round.won); if (round.duel) clock(); else { $('left').textContent = round.left; $('leftbox').classList.toggle('last', round.left <= 1); }
    const t = round.toChange, m = round.mult, on = Object.keys(round.power).filter(k => round.power[k] > 0), key = on.map(k => k + round.power[k]).join() + round.slowNext + [round.streak, t, round.changing] + (round.duel ? foeChips().join() : '');
    if (key !== chipKey) { chipKey = key; $('chips').textContent = '';
      const add = (text, cls) => { const d = document.createElement('div'); d.className = 'chip plain ' + (cls || ''); d.textContent = text; $('chips').append(d); };
      if (round.streak) add('Menang lagi ×' + times(m), 'streak');
      if (t >= 0) add(CHANGE[round.changing || round.coming] + (t ? ': ' + t + ' lagi' : round.changing ? '!' : ' setelah ini'), t ? '' : 'soon');
      for (const [t, c] of foeChips()) add(t, c);
      for (const k of on) { const d = document.createElement('div'); d.className = 'chip'; d.style.background = G.models.POWER_TINT[k]; const s = document.createElement('span'); s.textContent = G.POWERS[k].name + ' · ' + round.power[k]; d.append(iconCanvas(k, G.models.POWER_TINT[k], 56), s); $('chips').append(d); }
      if (round.slowNext) add('Lengan pelan'); }
  }

  function foeChips() { // what the attacks are doing right now
    if (!round.duel) return []; const r = round, o = [], n = to => Math.max(1, to - r.used); if (r.slaps || r.prank && r.prank.foe) o.push(['Tepukan Oyen', 'foe']); if (r.fast) o.push(['Super ngebut · ' + n(r.rush ? r.rush.to : r.used + 1), 'foe']); for (const g of r.guests) if (g.p) o.push(['Kaktus emas · ' + n(g.to), 'foe']);
    if (r.blind) o.push(['Buta · ' + Math.ceil(r.blind), 'foe']); if (r.away) o.push(['Mahkota dicuri · ' + Math.ceil(r.away), 'foe']); if (r.looted) o.push(['Mahkota curian · ' + Math.ceil(r.looted), 'mine']); return o;
  }

  /* ---------- rounds ---------- */
  function newRound(demo) {
    round = new G.Round(sim, { demo, on: hear, level: S.level, jack: jackOf(S.level), perks: F.perks(S) }); round.ready(); view.setJack(round.jack);
    sim.pieces.forEach((p, i) => (p.delay = demo ? 0 : i * 0.012)); view.seen.clear(); fresh0();
    live = !demo;
  }
  function fresh0() { banked = 0; oldBest = bestOf(S.level); gain = null; speed = 1; slowT = 0; acc = 0; chipKey = '-'; }
  function play(from) {
    A.start(); $('load').textContent = ''; if (from && from.level && unlocked(from.level)) S.level = from.level; newRound(false);
    if (from) { round.resume(from); banked = from.won; }
    enter();
  }
  function refill() { A.start(); round.perks = F.perks(S); round.jack = jackOf(S.level); view.setJack(round.jack); round.reset(); round.ready(); fresh0(); live = true; enter(); }   // same table, new free credits
  function enter() {
    show('play'); hud(); A.play('grow'); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    shout(round.left + ' kredit', S.level > 1 ? L[S.level - 1].name : 'Satu kredit, satu ayunan lengan', 'cool', 1500, 2);
  }
  function bank() { if (!live) return; const d = round.won - banked; if (d > 0) { S.tickets += d; banked = round.won; }
    if (round.duel) { if (duel) duel.score(round.won); if (d > 0) save(); bankText(); return; }   // a duel leaves records, tables and jackpots alone
    const n = S.level, key = L[n - 1].best, was = bestOf(n); if (round.won > was) { S.best[key] = round.won; if (L[n] && was < L[n].goal && round.won >= L[n].goal) { shout(L[n].name + ' terbuka!', 'Bisa dipilih setelah kreditmu habis', 'cool', 2400, 4); A.play('grow'); } } save(); bankText(); }
  function leave() { bank(); live = false; newRound(true); show('title'); tables(); }

  /* ---------- choosing a table ---------- */
  function goalText(n) { return 'terbuka kalau dapat ' + fmt(L[n - 1].goal) + ' tiket sekali main di ' + L[n - 2].name + '.'; }
  function tables(peek) { // peek = a locked table whose goal is shown
    const box = $('levels'); box.textContent = '';
    L.forEach((v, i) => {
      const n = i + 1, open = unlocked(n), b = document.createElement('button'); b.type = 'button'; b.className = open ? '' : 'locked'; b.setAttribute('aria-pressed', n === S.level); b.setAttribute('aria-label', v.name + (open ? '' : ', masih terkunci'));
      if (open) b.textContent = n; else b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7.500a5 5 0 0 1 10 0V10h1.500v10h-13V10zm2.600 0h4.800V7.500a2.400 2.400 0 0 0-4.800 0z" fill="currentColor"/></svg>';
      b.onclick = () => { A.start(); A.play('ui'); if (!open) { tables(n); return; } if (n !== S.level) { S.level = n; save(); newRound(true); } tables(); }; box.append(b);
    });
    const n = peek || S.level, t = $('levelinfo'); t.textContent = ''; const b = document.createElement('b'); b.textContent = L[n - 1].name; t.append(b, ': ' + (peek ? goalText(n) + (bestOf(n - 1) ? ' Rekormu ' + fmt(bestOf(n - 1)) + '.' : '') : L[n - 1].info));
  }

  function tap() {
    if (screen !== 'play') return; A.start();
    if (!round.tap()) return;
    A.play('swing'); buzz(12); $('tap').classList.add('down'); if (round.duel && duel) duel.swung(round.used, round.jack); hud();
  }

  function pet(e) { // a finger on Oyen: an answer, and no swing. Only where Oyen really is on the screen, above the table
    const r = $('stage').getBoundingClientRect(); if (!view || !view.onCat(e.clientX - r.left, e.clientY - r.top)) return false;
    A.start(); A.cat('meong'); buzz(15); if (view.mood === 'biasa' || view.mood === 'senang') view.setMood('senang', Math.max(0.7, view.mood === 'senang' ? view.moodT : 0)); return true;
  }

  const secs = v => Math.abs(v).toFixed(2).replace('.', ',') + ' detik';
  function hear(e, d) {
    if (e === 'sim:knock') { if (live) A.play('knock', d.speed * 1.6); return; }
    if (e === 'sim:remove' || !view) return;
    if (e === 'sim:hit') { A.play('hit'); buzz(18); }
    if (e === 'sim:ready') { $('tap').classList.remove('down'); if (live) hud(); }
    if (e === 'jack') { if (!round || !round.duel) { S.jack[S.level] = d; save(); } else if (duel) duel.swung(round.used, d); if (d > view.jack) view.setJack(d); return; }   // after a win the new number appears with the new roll
    if (e === 'crown') { if (round) view.setJack(round.jack); if (!d.from && live && d.to.frozen && !(round && round.blind)) { const q = d.to.body.position; view.sparks(q.x, 0.5, q.z, 22, 2.6); A.play('grow'); } if (d.from && live) { A.play('hop'); buzz([20, 40, 20]); shout('Jackpot pindah!', '', 'cool slim', 1500, 5); } return; }
    if (e === 'prank') { if (d === 'slap' && live) { A.cat('geram'); shout('Oyen iseng!', '', 'cool slim', 1300, 5); } return; }
    if (e === 'slap') { if (live) { A.play('slap'); if (!(round.prank && round.prank.foe) || round.slaps === G.DUEL.slaps - 1) A.play('meow'); } buzz([90, 30, 40]); view.shake(d.x, d.z); view.sparks(d.x, d.y + 0.1, d.z, 60, 4.6); view.setMood('senang', 1.2); return; }
    if (e === 'calm') { if (live) { bank(); hud(); } return; }
    if (e === 'reload' && live) A.play('reload');
    if (e === 'warn') { hud(); A.play('ui'); buzz([30, 60, 30]); shout(CHANGE[d] + '!', d === 'balik' ? 'Meja berputar ke arah sebaliknya' : d === 'cepat' ? 'Meja dan lengan makin cepat' : 'Meja jadi lebih santai', 'cool', 2000, 5); }
    if (e === 'steady' && live) hud();
    if (e === 'ouch') { A.cat('jerit') || A.play('ouch'); buzz([40, 40, 60]); view.setMood('aduh', 1.5); shout(d.gold ? 'Aduh, kaktus emas!' : 'Aduh, kaktus!', round.duel ? 'Cakarmu macet ' + (d.gold ? G.DUEL.jam : G.DUEL.stuck) + ' detik' : 'Hilang 1 kredit', 'sad', 1600, 4); hud(); }
    if (e === 'fuse') view.sparks(d.body.position.x, 0, 2.5, 14, 2);
    if (e === 'boom') { A.play('boom'); buzz([60, 30, 90]); view.sparks(d.x, d.y + 0.2, d.z, 60, 6); shout('Duar!', '', 'gold', 900, 3); }
    if (e === 'gain') {
      const p = d.piece.body.position; if (!gain) gain = { n: 0, x: 0, y: 0, z: 0, c: 0, t: 0.2 }; gain.n += d.amount; gain.x += p.x; gain.y += p.y; gain.z += p.z; gain.c++;
      A.play(d.piece.value >= 300 ? 'win' : 'coin'); buzz(20); view.beacon = d.piece.value >= 300 ? 2.6 : 1.3; view.setMood('senang', 1.4); view.tickets(p.x, -0.3, Math.max(p.z, 2.3), d.piece.value >= 300 ? 14 : 5, 3.6); hud();
      if (d.piece.value >= 500 && !d.piece.crown && !d.piece.loot) A.cat('girang', 0.4);
      if (d.free && !d.piece.crown && !d.piece.loot) shout('Kiriman Oyen!', '+' + fmt(d.amount) + ' tiket', 'gold', 1600, 5);
      else if (d.piece.value >= 300 && !d.piece.crown && !d.piece.loot) { view.party = 1.6; shout(fmt(d.piece.value) + '!', d.amount > d.piece.value ? 'Jadi ' + fmt(d.amount) + ' tiket' : 'Kena yang gede', 'gold', 1500, 3); }
    }
    if (e === 'jackpot') {
      const p = d.piece.body.position; A.play('jackpot'); A.cat('girang', 1.5); buzz([80, 40, 80, 40, 200]); view.party = 4.5; view.beacon = 5; view.tickets(p.x, 0.2, 2.6, 70, 6.5); view.rain(110); view.setMood('senang', 4);
      if (!calm && !round.duel) slowT = 0.7; shout(d.loot ? 'Jackpot curian!' : 'Jackpot!', '+' + fmt(d.amount) + ' tiket', 'gold', 2800, 5);
    }
    if (e === 'power') { A.play('power'); view.sparks(d.piece.body.position.x, 0, 2.5, 26, 4); if (d.kind !== 'petasan') shout(G.POWERS[d.kind].name, G.POWERS[d.kind].turns ? 'untuk ' + G.POWERS[d.kind].turns + ' ayunan' : '', 'cool', 1500, 3); hud(); }
    if (e === 'charge') { A.play('grow'); if (live) attack(); return; }
    if (e === 'bolt') { const q = d.body.position; A.play('power'); view.sparks(q.x, 0, 2.5, 34, 5); shout('Drum petir!', round.store.length < G.DUEL.store ? 'Dapat 1 serangan' : 'Simpananmu sudah penuh', 'cool', 1400, 4); return; }
    if (e === 'newbolt') { if (live && round && !round.hold) { A.play('reload'); if (!round.blind) view.sparks(d.body.position.x, 0.4, d.body.position.z, 16, 2.4); } return; }
    if (e === 'loot') { if (round.blind) return; const q = d.body.position; view.sparks(q.x, 0.5, q.z, 30, 3); return; }
    if (e === 'guest') { A.play('ouch'); return; }
    if (e === 'unguest') { if (round.blind) return; const q = d.body.position; view.sparks(q.x, 0.2, q.z, 14, 2); return; }
    if (e === 'closed') { bank(); hud(); }
    if (e === 'settled') {
      bank(); hud(); const cut = d.broke ? 'beruntun putus' : '';
      if (d.rolls >= 2) shout('Gubrak!', d.rolls + ' gulungan, ' + fmt(d.won) + ' tiket', '', 1400, 2);
      else if (!d.won && d.near && !round.blind) { A.play('miss'); if (Math.abs(d.near.dt) < 0.3) A.cat('mrrp', 0.3); view.setMood('kaget', 1); shout((d.near.crown ? 'Jackpot' : fmt(d.near.value)) + ' lolos!', (Math.abs(d.near.dt) < 0.06 ? 'Tipis banget, terhalang' : (d.near.dt > 0 ? 'Kecepetan ' : 'Telat ') + secs(d.near.dt)) + (cut && ', ' + cut), 'sad', 1700, 1); }
      else if (!d.won) { A.play('miss'); shout(d.touched ? 'Belum jatuh' : 'Kosong!', cut && 'Beruntun putus', 'sad', 1000, 1); }
    }
    if (e === 'end') finish(d);
  }

  function finish(r) {
    if (round.duel) { bank(); if (duel) duel.done(r.won); return; }
    bank(); if (stale) return; live = false; S.rounds++; const old = oldBest, rec = r.won > old; save();
    const mine = round;
    setTimeout(() => {
      if (round !== mine || screen !== 'play') return;
      $('endhead').textContent = r.won >= 5000 ? 'Mesinnya kapok!' : r.won >= 2500 ? 'Panen tiket!' : 'Kredit habis';
      $('endwon').textContent = fmt(r.won);
      $('endbest').textContent = rec && old ? 'Rekor baru!' : old ? 'Rekormu ' + fmt(Math.max(old, r.won)) : '';
      $('stats').textContent = ''; for (const [k, v] of [['Gulungan jatuh', r.rolls], ['500 ke atas', r.big], ['Ayunan terbaik', fmt(r.best)], ['Kena kaktus', r.cactus]]) { const w = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; w.append(a, b); $('stats').append(w); }
      const next = F.missing(S).sort((a, b) => a.cost - b.cost)[0];
      $('goal').textContent = !next ? 'Hadiah biasa sudah lengkap. Di Toko ada bintang, edisi emas dan upgrade.' : F.cost(S, next) <= S.tickets ? 'Tiketmu cukup untuk ' + next.name + '.' : 'Kurang ' + fmt(F.cost(S, next) - S.tickets) + ' tiket lagi untuk ' + next.name + '.';
      const n = S.level + 1, up = L[n - 1] && unlocked(n) && !bestOf(n);
      $('up').hidden = !up; if (up) { $('up').textContent = 'Main di ' + L[n - 1].name; $('up').onclick = () => { S.level = n; save(); play(); }; }
      $('nextlevel').textContent = L[n - 1] && !unlocked(n) ? L[n - 1].name + ' terbuka di ' + fmt(L[n - 1].goal) + ' tiket sekali main.' : '';
      show('end'); A.play('end'); view.setMood('senang', 3); if (rec) { view.rain(70); view.party = 3; } $('again').focus({ preventScroll: true });
    }, 900);
  }

  /* ---------- a duel: two phones, a table each ---------- */
  const KEEP = 'gubrak.duel', LINK = '#duel=', duels = !!(G.DUEL.url && document.documentElement.dataset.version && globalThis.fetch && globalThis.EventSource && globalThis.crypto && crypto.getRandomValues);   // only in the installable version, once it has an address
  let duel = null, count = 0, clockT = '', got = 0;
  /* names: ours stays on this phone, apart from the save; the other one's comes from their phone, so it is cleaned (G.Duel.tidy) and only ever put in as text */
  const NAME = 'gubrak.nama', who = other => foeName || other; let foeName = '';
  const myName = () => { try { return G.Duel.tidy(localStorage.getItem(NAME)); } catch (e) { return G.Duel.tidy($('duelname').value); } };
  function keepName() { const n = G.Duel.tidy($('duelname').value); try { if (n) localStorage.setItem(NAME, n); else localStorage.removeItem(NAME); } catch (e) { /* then only for now */ } $('duelname').value = n; }
  const label = (id, t) => { $(id).textContent = t; $(id).className = t.length > 7 ? 'long' : ''; }, setup = () => Object.assign({}, G.testDuel, { name: myName() });
  const WHY = { net: 'Tidak tersambung. Cek internetmu, lalu coba lagi.', server: 'Server duelnya lagi tidak bisa dipakai. Coba lagi nanti.', denied: 'Server duelnya menolak. Coba lagi nanti.', code: 'Kodenya 6 huruf atau angka. Cek lagi, ya.', none: 'Ruangan itu tidak ada. Cek lagi kodenya.', full: 'Ruangan itu sudah terisi dua orang.', closed: 'Ruangan itu sudah ditutup. Minta kode baru ke temanmu.', left: 'Temanmu keluar sebelum mulai. Buat ruangan baru, ya.', old: 'Ruangannya sudah kedaluwarsa. Buat yang baru, ya.', older: 'Game temanmu masih versi lama. Minta dia buka gamenya saat online, tekan "Versi baru siap. Muat ulang", lalu buat ruangan baru.', newer: 'Game kamu masih versi lama. Tutup lalu buka lagi saat online, tekan "Versi baru siap. Muat ulang", lalu coba lagi.', gone: '' };
  const note = (t, bad) => { $('duelnote').textContent = t; $('duelnote').className = bad ? 'bad' : ''; }, keep = d => { try { if (d) sessionStorage.setItem(KEEP, JSON.stringify(d)); else sessionStorage.removeItem(KEEP); } catch (e) { /* then a thrown away page loses its room */ } };
  function lobby(room) { scanOff(); $('duelsay').hidden = !!room; $('duelwho').hidden = $('duelmenu').hidden = !!room; $('duelroom').hidden = !room; $('duelinvite').hidden = $('invhead').hidden = $('invcode').hidden = true; say(''); $('duelback').textContent = room ? 'Batal' : 'Tutup'; if (room) { $('duelshow').textContent = duel.code; G.qr.draw($('duelqr'), link()); $('duelshare').hidden = !navigator.share; $('duelcopy').textContent = 'Salin tautan'; } }
  function openDuel() { A.play('ui'); dropDuel(); invite = null; show('duel'); lobby(false); note(''); foeName = ''; $('duelname').value = myName(); $('duelcode').value = ''; for (const id of BTNS) $(id).disabled = false; }
  /* whoever comes through a friend's link sees an invitation instead of the menu: who asks, a place for a name, and one button */
  const BTNS = ['duelmake', 'dueljoin', 'duelscan', 'invjoin', 'invmake', 'invown'], SAY = 'Dua HP, meja masing-masing, 2 menit. Tiket terbanyak menang.', OWN = 'gubrak.ruang'; let invite = null;   // { code, name, why: as in WHY once we know more, own: we made this room ourselves }
  const say = (t, bad) => { $('duelsay').textContent = t || SAY; $('duelsay').className = 'big2' + (bad ? ' bad' : ''); };
  const DEAD = { code: 'Kode di tautannya salah atau terpotong.', none: 'Ruangan di tautan ini tidak ada.', full: 'Ruangannya sudah terisi dua orang.', closed: 'Ruangannya sudah ditutup.', old: 'Undangannya sudah lewat 20 menit.' };
  function openInvite(code) { openDuel(); let own = ''; try { own = localStorage.getItem(OWN); } catch (e) { /* then it looks like any other */ } invite = { code, name: '', why: G.Duel.right(code) ? '' : 'code', own: own === code }; invited(); lookIn(); }
  function invited() { // the invitation as it should look now
    const v = invite, dead = !!DEAD[v.why] || v.why === 'older', own = v.own && !dead, inside = !!(duel && duel.live); lobby(false); $('duelmenu').hidden = true; for (const id of ['duelinvite', 'invhead']) $(id).hidden = false; $('invcode').hidden = dead; $('invshow').textContent = v.code; $('duelback').textContent = inside ? 'Batal' : 'Tutup';
    $('invhead').textContent = dead ? 'Undangan ini tidak bisa dipakai' : own ? 'Ini undangan buatanmu sendiri' : v.name ? v.name + ' ngajak kamu duel!' : 'Kamu diajak duel!';
    if (dead) say(v.why === 'older' ? WHY.older : DEAD[v.why] + ' Minta tautan baru ke temanmu, atau buat ruangan sendiri.', true); else if (own) say('Temanmu yang perlu membukanya. Ruanganmu masih menunggu di tab atau aplikasi tempat kamu membuatnya.');
    $('duelwho').hidden = own || inside; $('invjoin').hidden = dead || own || inside; $('invmake').hidden = !dead; $('invown').hidden = dead || inside; $('invown').textContent = own ? 'Buat ruangan baru' : 'Bukan ini? Buat ruangan sendiri';
  }
  async function lookIn() { // see whether there is still a place, without taking it
    const v = invite; if (!v || duel || screen !== 'duel' || DEAD[v.why]) return; if (!v.name) note('Mengecek ruangannya…'); const r = await new G.Duel(() => {}, setup()).check(v.code); if (v !== invite || duel || screen !== 'duel') return; v.why = r.why || ''; if (r.name) foeName = v.name = r.name; invited(); refused(v.why);
  }
  const refused = why => note(why === 'net' ? 'Tidak tersambung. Cek internetmu, lalu tekan Masuk duel.' : why === 'server' || why === 'denied' || why === 'newer' ? WHY[why] : '', true);
  function dropDuel() { if (duel) { duel.leave(); duel = null; } keep(null); count = 0; delete app.dataset.duel; }
  function ask(how, d) { if (how !== 'back') keepName(); A.start(); A.play('ui'); if (duel) duel.leave(); for (const id of BTNS) $(id).disabled = true; if (how !== 'join') invite = null; note(how === 'make' ? 'Membuat ruangan…' : 'Menyambung…'); const mine = duel = new G.Duel((e, x) => { if (duel === mine) tell(e, x); }, setup()); duel[how](d); }
  const base = () => location.href.split('#')[0].replace(/[?].*$/, '').replace(/index\.html$/, '') + LINK, link = () => base() + duel.code;
  /* the camera, for the QR code in a friend's waiting room. Only a link to a duel in this very game counts; whatever else is read is neither shown nor opened */
  let scan = null, odd = 0; const CAM = { denied: 'Kameranya belum diizinkan. Izinkan kamera untuk game ini di pengaturan HP atau browser, lalu tekan Scan QR lagi. Kodenya juga bisa diketik.', none: 'Tidak ada kamera yang bisa dipakai di sini. Ketik kodenya saja, ya.', busy: 'Kameranya tidak bisa dibuka. Tutup aplikasi lain yang memakainya, lalu tekan Scan QR lagi.', cannot: 'Browser ini tidak bisa membuka kamera. Buka gamenya di Chrome atau Safari, atau ketik kodenya.', away: 'Kameranya sudah dimatikan. Tekan Scan QR untuk membukanya lagi.' };
  function scanOff() { if (scan) { scan.stop(); scan = null; } if ($('scanbox')) $('scanbox').hidden = true; }
  function openScan() {
    if (duel || scan) return; if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); keepName(); A.start(); A.play('ui'); lobby(false); for (const id of ['duelsay', 'duelwho', 'duelmenu']) $(id).hidden = true; $('scanbox').hidden = false; $('duelback').textContent = 'Batal'; note('Izinkan kamera kalau HP-mu bertanya.'); $('duel').querySelector('.body').scrollTop = 0;
    const mine = scan = new G.Scan($('scanvideo'), (e, x) => {
      if (scan !== mine) return; if (e === 'on') note('Arahkan ke kode QR di HP temanmu.');
      if (e === 'fail') { lobby(false); note(CAM[x], x !== 'away'); { const n = $('duelnote'); if (n.scrollIntoView) n.scrollIntoView({ block: 'nearest' }); } if (x !== 'away') A.play('miss'); }
      if (e === 'text') { const c = x.startsWith(base()) ? x.slice(base().length) : ''; if (G.Duel.right(c)) { buzz(40); openInvite(c); } else if (Date.now() - odd > 2500) { odd = Date.now(); note('Itu bukan undangan duel Gubrak! Arahkan ke kode QR di ruang tunggu temanmu.', true); A.play('miss'); } }
    }); mine.start();
  }
  function copyLink() { const t = link(), say = ok => { if (duel) { $('duelcopy').textContent = ok ? 'Tautan tersalin' : 'Salin tautan'; if (!ok) note('Kirim saja kodenya ke temanmu.'); } }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => say(true), () => say(false)); else say(false); }
  function shareLink() { A.play('ui'); navigator.share({ title: 'Gubrak!', text: 'Ayo duel di Gubrak! Kode ruangannya ' + duel.code + '.', url: link() }).catch(e => { if (e && e.name !== 'AbortError') copyLink(); }); }
  /* attacks: the button at the lower right sends the oldest stored one, or blocks with it during the second of warning */
  const KIND = k => G.ATTACKS[k] || { name: 'Serangan', tint: '#6b3fd4' }; let atkT = '';
  function glyph(id, kind, tint) { const c = $(id), g = c.getContext('2d'), n = c.width; g.clearRect(0, 0, n, n); if (tint) { g.fillStyle = tint; g.fillRect(0, 0, n, n); } g.save(); if (tint) { g.translate(n * 0.1, n * 0.1); g.scale(0.8, 0.8); } G.models.icon(g, kind, n / 100); g.restore(); }
  function attack() { // both buttons as they should look now
    if (!round.duel) return; const [k, next] = round.store, guard = !!(duel && duel.inc && k), ready = !!(k && duel && duel.armed), t = [k, next, guard, ready].join(); if (t === atkT) return; atkT = t;
    glyph('atkicon', k || 'kosong'); $('atk').style.setProperty('--tint', k ? KIND(k).tint : ''); $('atk').className = 'side' + (k ? ' has' : '') + (ready ? ' ready' : ''); $('atknext').hidden = !next; if (next) glyph('atknext', next, KIND(next).tint); glyph('deficon', 'perisai'); $('def').className = 'side' + (guard ? ' guard' : '');
    $('atk').setAttribute('aria-disabled', !ready); $('atk').setAttribute('aria-label', k ? 'Serang: ' + KIND(k).name + (next ? '. Berikutnya ' + KIND(next).name : '') : 'Serang, simpanan kosong'); $('def').setAttribute('aria-disabled', !guard); $('def').setAttribute('aria-label', guard ? 'Tangkis sekarang' : 'Tangkis');
  }
  /* taunts: a face of Oyen for the other one's screen, chosen from four beside the chute */
  let jibeT = '', jibeEnd = 0, foeEnd = 0, sentFace = '';
  function jibes(open) { const on = !!open && screen === 'play' && !!duel && duel.cheeky && !duel.inc; $('jibes').hidden = !on; $('jibe').setAttribute('aria-expanded', on); jibeEnd = on ? performance.now() + 4000 : 0; jibeLook(); }
  function jibeLook() { // as it should look now
    const t = performance.now(), can = !!duel && duel.cheeky, warn = !!duel && !!duel.inc; if (jibeEnd && (t > jibeEnd || warn || !can)) { jibes(false); return; } if (foeEnd && t > foeEnd) { foeEnd = 0; $('foejibe').hidden = true; } if (can) sentFace = '';
    const none = !duel || duel.noJibes, face = sentFace || 'oyen', key = [none, can, warn, face, jibeEnd > 0].join(); if (key === jibeT) return; jibeT = key; $('jibe').hidden = none; $('jibe').className = (can && !warn ? 'on' : '') + (jibeEnd ? ' open' : ''); $('jibe').setAttribute('aria-disabled', !can || warn); glyph('jibeicon', face);
  }
  function jeer(k) { if (screen !== 'play' || !duel || duel.inc || !duel.taunt(k)) { jibes(false); return; } A.start(); sentFace = G.TAUNTS[k].icon; A.cat(sentFace); buzz(15); jibes(false); }
  function jeered(k) { // one from the other side: two seconds beside their score, below the hand of everything that matters
    if (!k) { jibes(false); shout('Ledekan belum bisa dipakai', '', 'cool slim', 1200, 2); return; } const c = $('foejibe'), T2 = G.TAUNTS[k], r = $('rival'); glyph('foejibe', T2.icon); c.setAttribute('aria-label', who('Lawan') + ': ' + T2.name); c.style.left = Math.min(12 + (r.offsetWidth || 0) + 6, Math.max(0, app.clientWidth - 66)) + 'px'; c.hidden = false; c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); foeEnd = performance.now() + 2000; A.cat(T2.icon); buzz(25);
  }

  const may = () => screen === 'play' && round.duel && duel && !round.hold && round.store.length;
  function block() { if (!may() || !duel.inc) return; A.start(); round.store.shift(); duel.strike(true); attack(); }        // pressed together with the other one, each takes its own from the store, as long as there is one
  function atk() { if (!may() || !duel.armed) return; A.start(); const k = round.store.shift(); duel.fire(k); A.play('swing'); buzz(30); shout(KIND(k).name + '!', 'Dikirim ke meja ' + who('lawan'), 'cool slim', 1100, 5); attack(); }
  function tell(e, x) { // what the connection says
    if (duel && duel.foe) foeName = duel.foeName;
    if (e === 'taunt') { if (screen === 'play') jeered(x); return; }
    if (e === 'swings') { round.foeSwings = x; round.pot(); return; }
    if (e === 'warn') { A.play('hop'); buzz([60, 40, 60]); shout('Awas, ' + KIND(x).name.replace(/^./, c => c.toLowerCase()) + '!', round.store.length ? 'Tekan perisai!' : 'Simpananmu kosong', 'sad', 1000, 8); attack(); return; }
    if (e === 'hit') { round.struck(x); duel.swung(round.used, round.jack); x === 't' ? A.cat('geram') : A.play('ouch'); buzz([40, 30, 80]); view.setMood(x === 'g' ? 'kaget' : 'senang', 1); shout(KIND(x).name + '!', { t: 'Tiga kali berturut-turut', k: 'Jangan sampai masuk lubang, 5 ayunan', n: 'Meja 2× lebih cepat selama 3 ayunan', m: 'Mahkotamu balik dalam 7 detik', g: 'Semuanya hitam selama 7 detik' }[x] || '', 'sad', 1500, 8); attack(); hud(); return; }
    if (e === 'blocked') { A.play('power'); buzz(40); shout('Ditangkis!', '', 'gold', 1000, 8); attack(); return; }
    if (e === 'whistle') { attack(); return; }
    if (e === 'landed') { const got = !x.blocked && x.kind === 'm' && round.loot(x.pot); A.play(x.blocked ? 'miss' : 'win'); shout(x.blocked ? 'Ditangkis ' + who('lawan') : got ? 'Mahkota ' + who('lawan') + ' di mejamu!' : 'Kena!', x.blocked ? '' : got ? 'Isinya ' + fmt(x.pot) + ', balik dalam 7 detik' : KIND(x.kind).name + ' mendarat di meja ' + who('lawan'), x.blocked ? 'sad' : 'cool slim', got ? 1700 : 1200, 6); attack(); hud(); return; }
    if (rematch && e !== 'count' && e !== 'go' && e !== 'foe' && e !== 'time' && e !== 'over') { again(e, x); return; }
    if (e === 'room') { if (invite) invited(); else lobby(duel.n === 'p1'); if (duel.n === 'p1') { try { localStorage.setItem(OWN, duel.code); } catch (e) { /* then our own link looks like any other */ } keep({ code: duel.code, n: duel.n, key: duel.key }); note('Nunggu temanmu masuk. Kamu boleh pindah ke aplikasi lain untuk mengirim kodenya.'); } else note('Sudah masuk. Nunggu ' + who('temanmu') + ' balik ke gamenya…'); }
    if (e === 'met') { if (duel.n === 'p1') { note(who('Temanmu') + ' sudah masuk!'); buzz(40); } else if (foeName) note('Sudah masuk. Nunggu ' + foeName + ' balik ke gamenya…'); }
    if (e === 'fail') { duel = null; keep(null); for (const id of BTNS) $(id).disabled = false; if (screen === 'duel') { if (invite) { invite.why = x; invited(); refused(x); } else { lobby(false); note(WHY[x] || '', true); } if (x !== 'gone') A.play('miss'); } }
    if (e === 'count') { keep(null); invite = null; rematch = false; startDuel(x); }
    if (e === 'go') { round.hold = false; round.ready(); hud(); attack(); A.play('grow'); buzz(60); shout('Mulai!', '', 'gold', 900, 6); }
    if (e === 'foe') rival(true);
    if (e === 'time') { clock(); A.play('end'); buzz([60, 40, 60]); shout('Waktu habis!', round.open ? 'Ayunan terakhirmu masih dihitung' : '', 'cool', 2600, 7); round.stop(); }
    if (e === 'over') endDuel(x);
  }
  function startDuel(seed) {
    past = null; clearInterval(watch);
    A.start(); app.dataset.duel = ''; $('load').textContent = ''; const rand = G.rng(seed); round = new G.Round(sim, { on: hear, duel: true, level: 1, rand }); round.ready(); view.setJack(round.jack);
    sim.pieces.forEach((p, i) => (p.delay = i * 0.012)); view.seen.clear(); fresh0(); live = true; count = 9; clockT = ''; $('leftwhat').textContent = 'waktu tersisa'; $('rivalwon').textContent = '0'; rivalT = atkT = jibeT = '-'; attack(); foeEnd = 0; sentFace = ''; $('foejibe').hidden = true; jibes(false);
    show('play'); hud(); rival(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); shout('Siap-siap!', 'Tiket terbanyak dalam 2 menit menang', 'cool', 1900, 6);
  }
  function clock() { const s = G.clamp(Math.ceil(duel ? duel.left / 1000 : 0), 0, G.DUEL.secs), t = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); if (t !== clockT) { clockT = t; $('left').textContent = t; $('leftbox').classList.toggle('last', s <= 10); if (duel && duel.state === 'play' && s <= 5 && s > 0) A.play('ui'); } }
  let rivalT = '';
  function rival(bump) { // the other one's tickets, or who has lost the connection
    if (!duel || !duel.start) return; const f = duel.foe || { s: 0 }, me = duel.cut > 3500, foe = !f.d && duel.hears && duel.quiet > 4500, t = me ? 'Koneksimu putus, nyambung lagi…' : foe ? who('Lawan') + ' putus, nunggu ' + Math.max(0, Math.ceil((G.DUEL.gone - duel.quiet) / 1000)) + ' detik' : who('Lawan');
    if (t + f.s !== rivalT) { rivalT = t + f.s; $('rivalname').textContent = t; $('rivalwon').textContent = me || foe ? '' : fmt(f.s); $('rival').className = 'game' + (me || foe ? ' off' : ''); if (bump && f.s) { A.play('hop'); } }
  }
  function duelFrame() { // while the table is on screen
    if (!duel || !duel.start) return; duel.tick(); if (!duel || !duel.start) return; clock(); rival(); hud(); attack(); jibeLook();
    if (duel.state === 'count') { const n = Math.ceil((duel.start - duel.now) / 1000); if (n < count && n <= 3 && n > 0) { count = n; A.play('ui'); buzz(20); shout(String(n), '', 'gold', 950, 6); } }
  }
  function endDuel(x) {
    bank(); got = round.won; round.hold = true; round.blind = 0; live = false; past = duel; duel = null; const w = x.won; const mine = round;
    $('duelhead').textContent = w > 0 ? 'Kamu menang!' : w < 0 ? who('Lawan') + ' menang' : 'Seri!'; { const me = myName(); label('duelme', me && me !== foeName ? me : 'Kamu'); label('duelthem', who('Lawan')); } $('duelmine').textContent = fmt(Math.max(x.mine, got)); $('dueltheirs').textContent = fmt(x.theirs);
    $('duelwhy').textContent = x.why === 'left' ? who('Lawanmu') + ' keluar dari duel.' : x.why === 'gone' ? 'Koneksi ' + who('lawanmu') + ' putus lebih dari 15 detik.' : x.why === 'lost' ? 'Koneksimu putus lebih dari 15 detik.' : '';
    $('duelgot').textContent = got ? '+' + fmt(got) + ' tiket masuk simpananmu.' : '';
    $('duelwait').textContent = ''; $('duelmore').disabled = false; $('duelmore').textContent = x.why === 'left' ? 'Duel dengan yang lain' : 'Main lagi'; if (x.why === 'left') past = null; clearInterval(watch); let tries = 0; watch = setInterval(() => { if (!past || screen !== 'duelend' && screen !== 'play' && screen !== 'duelquit' || ++tries > 120) { clearInterval(watch); return; } if (screen === 'duelend' && !document.hidden) peek(); }, 2500);
    setTimeout(() => { if (round !== mine || (screen !== 'play' && screen !== 'duelquit')) return; show('duelend'); A.play(w > 0 ? 'win' : 'end'); view.setMood(w < 0 ? 'kaget' : 'senang', 3); if (w > 0) { view.rain(90); view.party = 3; } $('duelmore').focus({ preventScroll: true }); }, x.why === 'done' ? 900 : 300);
  }
  /* once more with the same one: both press, and the next room's code follows from this one */
  let past = null, rematch = false, watch = 0; const waitNote = t => { $('duelwait').textContent = t; };
  async function peek() { const p = past, r = await p.look(); if (p !== past || screen !== 'duelend') return; if (r.gone) noMore(who('Lawanmu') + ' sudah keluar.'); else if (r.wants && !rematch) waitNote(who('Lawanmu') + ' mau main lagi. Tekan Main lagi.'); }
  function noMore(t) { if (rematch) { rematch = false; if (duel) duel.leave(); duel = null; } past = null; clearInterval(watch); waitNote(t); $('duelmore').textContent = 'Duel dengan yang lain'; $('duelmore').disabled = false; }
  function more() {
    if (!past) { homeDuel(true); return; } if (rematch) return; A.start(); A.play('ui'); rematch = true; $('duelmore').disabled = true; waitNote('Menyambung…'); const mine = duel = new G.Duel((e, x) => { if (duel === mine) tell(e, x); }, setup()); duel.make(past.next);
  }
  function again(e, x) {
    if (e === 'room') waitNote('Nunggu ' + who('lawanmu') + ' menekan Main lagi…'); if (e === 'met') waitNote(who('Lawanmu') + ' siap!');
    if (e === 'fail') { duel = null; rematch = false; if (x === 'closed' || x === 'left' || x === 'full' || x === 'old' || x === 'none') noMore(who('Lawanmu') + ' sudah keluar.'); else { waitNote(WHY[x] || ''); $('duelmore').disabled = false; A.play('miss'); } }
  }
  function homeDuel(again) { clearInterval(watch); if (past) past.bye(); past = null; rematch = false; dropDuel(); $('leftwhat').textContent = 'kredit tersisa'; live = false; checkLevel(); newRound(true); show('title'); tables(); if (again) openDuel(); }
  function hashDuel() { if (!duels || !location.hash.startsWith(LINK)) return; const c = G.Duel.clean(location.hash); try { history.replaceState(null, '', location.href.split('#')[0]); } catch (e) { /* stays in the address */ } if (screen === 'play' || screen === 'paused' || screen === 'duelquit' || (duel && duel.live && duel.start)) return;
    if (duel && duel.live) { if (screen === 'duel') note(c === duel.code ? duel.n === 'p1' ? 'Ini tautan ruanganmu sendiri. Kirim ke temanmu.' : 'Kamu sudah masuk ke ruangan ini.' : 'Kamu masih di ruangan lain. Tekan Batal dulu, lalu buka tautannya lagi.'); return; } const w = waiting(); if (w && w.code === c) return; openInvite(c); }
  function waiting() { let w = null; try { w = JSON.parse(sessionStorage.getItem(KEEP) || 'null'); } catch (e) { /* nothing kept */ } return w && w.key && G.Duel.right(w.code) ? w : null; }   // a room of ours that was waiting when the page was thrown away

  /* ---------- the shop: prizes, the weekly shelf, upgrades, stars ---------- */
  let part = 'hadiah', kind = 'boneka', gold = false; const pics = {}, queue = [], WEAR = F.WEAR;
  const el = (tag, cls, text) => { const o = document.createElement(tag); if (cls) o.className = cls; if (text !== undefined) o.textContent = text; if (tag === 'button') o.type = 'button'; return o; };
  const HINT = { hadiah: 'Tukar tiketmu dengan hadiah.', minggu: 'Isi rak ini berganti tiap Senin, dan yang lewat akan kembali.', upgrade: 'Upgrade membuat tiap kemenangan dibayar lebih.', bintang: '' };
  function dress() { view.setTheme(S.room); view.setCat(S.coat, S.hat, S.paw); const toys = F.toys(S); if (toys.join() !== (view.toyIds || []).join()) view.setToys(toys); }
  function openShop() { armed = null; $('shopnote').textContent = HINT[part]; tabs(); goods(); }
  function choose(f) { f(); armed = null; $('shopnote').textContent = part === 'hadiah' && gold ? 'Edisi emas tetap milikmu, juga setelah menukar bintang.' : HINT[part]; A.play('ui'); tabs(); goods(); $('goods').scrollTop = 0; }
  function tabs() {
    $('parts').textContent = ''; for (const [id, name] of [['hadiah', 'Hadiah'], ['minggu', 'Mingguan'], ['upgrade', 'Upgrade'], ['bintang', 'Bintang']]) { const b = el('button', '', name); b.dataset.part = id; b.setAttribute('aria-pressed', id === part); b.onclick = () => choose(() => (part = id)); $('parts').append(b); }
    $('tabs').hidden = $('goldbtn').hidden = part !== 'hadiah'; $('goldbtn').setAttribute('aria-pressed', gold);
    $('tabs').textContent = ''; for (const k of G.KINDS) { const b = el('button', '', k.name); b.setAttribute('aria-pressed', k.id === kind); b.onclick = () => choose(() => (kind = k.id)); $('tabs').append(b); }
  }
  function state(p) {
    const toy = p.kind === 'boneka', worn = toy ? F.toys(S).includes(p.id) : S[WEAR[p.kind]] === p.id;
    if (worn) return ['on', toy ? 'Dipajang' : p.kind === 'suasana' ? 'Dipasang' : 'Dipakai'];
    if (owns(p.id)) return ['', toy ? 'Pajang' : p.kind === 'suasana' ? 'Pasang' : 'Pakai'];
    if (p.gold && !owns(p.of)) return ['far', 'Punya yang biasa dulu'];
    if (armed === p.id) return ['can', 'Tap lagi untuk tukar'];
    return [F.cost(S, p) <= S.tickets ? 'can' : '', fmt(F.cost(S, p)) + ' tiket'];
  }
  function picture(p, b) { if (pics[p.id]) b.append(pics[p.id]); else { const c = G.models.canvas(200, 200); b.append(c); queue.push([p, c]); } }
  function card(p, box, act, look) { const b = el('button'), [cls, txt] = (look || state)(p); b.className = 'good ' + cls; b.dataset.id = p.id; picture(p, b); b.append(el('b', '', p.name), el('i', '', txt)); b.onclick = () => act(p); box.append(b); }
  function goods() {
    const grid = cls => { const g = el('div', 'grid ' + (cls || '')); $('goods').append(g); return g; }; $('goods').textContent = ''; queue.length = 0; const box = grid(part === 'minggu' ? 'three' : part === 'hadiah' ? '' : 'list');
    if (part === 'hadiah') for (const p of (gold ? F.gold : G.PRIZES).filter(q => q.kind === kind)) card(p, box, pick);
    if (part === 'minggu') { const now = F.shelf(), mine = F.WEEKLY.flat().filter(p => S.own.includes(p.id) && !now.includes(p)); for (const p of now) card(p, box, pick); if (mine.length) { $('goods').append(el('p', 'wide', 'Dari minggu lain, sudah kamu punya')); const own = grid('three'); for (const p of mine) card(p, own, pick); } }
    if (part === 'upgrade') for (const u of F.UPS) {
      const n = S.up[u.id], full = F.full(S, u), cost = F.upCost(u, n), d = el('div', 'up'), b = el('button', 'btn' + (!full && cost <= S.tickets ? ' can' : ''), full ? 'Penuh' : armed === u.id ? 'Tap lagi' : fmt(cost) + ' tiket');
      b.dataset.up = u.id; b.disabled = full; b.onclick = () => raise(u); d.append(el('h3', '', u.name + (n ? ' ' + n : '')), el('p', '', 'Sekarang: ' + u.what(n)), el('p', '', full ? 'Sudah paling tinggi' : 'Berikutnya: ' + u.what(n + 1)), b); box.append(d);
    }
    if (part === 'bintang') {
      const d = el('div', 'starbox'), got = F.plain.length - F.missing(S).length, bar = el('div', 'bar'), fill = el('i'); fill.style.width = got / F.plain.length * 100 + '%'; bar.append(fill);
      const go2 = el('button', 'btn go', F.canStar(S) ? 'Tukar dengan bintang' : 'Belum lengkap'); go2.id = 'stargo'; go2.disabled = !F.canStar(S); go2.onclick = askStar;
      d.append(el('p', 'stars', '★ ' + S.stars), el('p', '', S.stars ? 'Semua tiketmu sekarang +' + Math.round(S.stars * F.STAR * 100) + '%.' : 'Tiap bintang menaikkan semua tiketmu 50%, selamanya.'), bar, el('p', '', got + ' dari ' + F.plain.length + ' hadiah biasa'), el('p', '', 'Kalau hadiah biasa lengkap, kamu boleh menukarnya dengan satu bintang. Tiket dan upgrade ikut ditukar. Edisi emas dan barang mingguan tidak dihitung dan tidak ikut hilang.'), go2); box.append(d);
    }
  }
  function relabel() { if (part === 'upgrade' || part === 'bintang') goods(); else all('#goods .good').forEach(b => { const [cls, txt] = state(F.prize(b.dataset.id)); b.className = 'good ' + cls; b.lastChild.textContent = txt; }); bankText(); }
  const SAID = { boneka: ['sekarang ada di samping Oyen.', 'dipajang di samping Oyen.'], suasana: ['sudah dipasang.', 'dipasang.'], cakar: ['sudah dipasang di lengan mesin.', 'dipasang di lengan mesin.'], topi: ['sudah dipakai Oyen.', 'dipakai Oyen.'], bulu: ['sudah dipakai Oyen.', 'dipakai Oyen.'] };
  function short(cost, name, note) { armed = null; note.textContent = 'Kurang ' + fmt(cost - S.tickets) + ' tiket lagi untuk ' + name + '.'; A.play('miss'); }
  function pick(p) {
    const note = $('shopnote'), slot = WEAR[p.kind], cost = F.cost(S, p);
    if (!owns(p.id)) {
      if (p.gold && !owns(p.of)) { armed = null; note.textContent = 'Beli ' + F.prize(p.of).name + ' yang biasa dulu.'; A.play('miss'); relabel(); return; }
      if (cost > S.tickets) { short(cost, p.name, note); relabel(); return; }
      if (armed !== p.id) { armed = p.id; note.textContent = 'Tukar ' + fmt(cost) + ' tiket dengan ' + p.name + '?'; A.play('ui'); relabel(); return; }
      if (!slot) { const now = F.toys(S); S.own.push(p.id); S.show = now; F.toggleToy(S, p.id); } else { S.own.push(p.id); S[slot] = p.id; }
      S.tickets -= cost; armed = null; A.play('buy'); buzz([30, 30, 60]); note.textContent = p.name + ' ' + SAID[p.kind][0];
    } else if (slot) {
      if (S[slot] === p.id && slot === 'hat') { S.hat = null; note.textContent = 'Topi dilepas.'; } else { S[slot] = p.id; note.textContent = p.name + ' ' + SAID[p.kind][1]; } A.play('ui');
    } else { note.textContent = F.toggleToy(S, p.id) ? p.name + ' ' + SAID.boneka[1] : p.name + ' disimpan.'; A.play('meow'); }
    save(); dress(); relabel();
  }
  function raise(u) {
    const cost = F.upCost(u, S.up[u.id]), note = $('shopnote'); if (F.full(S, u)) return;
    if (cost > S.tickets) short(cost, u.name, note);
    else if (armed !== u.id) { armed = u.id; note.textContent = 'Tukar ' + fmt(cost) + ' tiket dengan ' + u.name + ' ' + (S.up[u.id] + 1) + '?'; A.play('ui'); }
    else { S.tickets -= cost; S.up[u.id]++; armed = null; A.play('buy'); buzz([30, 30, 60]); note.textContent = u.name + ' naik. ' + u.what(S.up[u.id]) + '.'; save(); }
    relabel();
  }

  /* ---------- trading in for a star ---------- */
  let askT = 0, askBtn = null, askText = '';     // a button that only works after two seconds, so a double tap cannot press it
  function hold(id, text) { askT = 2; askBtn = $(id); askText = text; askBtn.disabled = true; askLabel(); }
  function askLabel() { askBtn.textContent = askText + (askT > 0 ? ' (' + Math.ceil(askT) + ')' : ''); }
  function askStar() {
    if (!F.canStar(S)) return; A.play('ui'); show('starask'); const n = S.stars + 1, ups = F.UPS.reduce((a, u) => a + S.up[u.id], 0), list = $('stargive'); list.textContent = '';
    $('starget').textContent = 'Kamu dapat bintang ke-' + n + '. Semua tiketmu jadi +' + Math.round(n * F.STAR * 100) + '% selamanya.';
    for (const t of [fmt(S.tickets) + ' tiket', F.plain.length + ' hadiah biasa. Harganya nanti ' + Math.round(n * F.DEAR * 100) + '% di atas harga awal', ups ? ups + ' tingkat upgrade' : 'Upgrade (belum ada)']) list.append(el('li', '', t));
    hold('staryes', 'Ya, tukar');
  }
  function takeStar() {
    if (screen !== 'starask' || askT > 0 || !F.star(S)) return; save(); dress(); part = 'bintang'; show('shop'); openShop(); A.play('jackpot'); buzz([60, 40, 60, 40, 160]); $('shopnote').textContent = 'Bintang ke-' + S.stars + ' jadi milikmu!';
  }

  /* ---------- the player's own room ---------- */
  let room = null, sel = null, shelf = 'mesin';
  function openRoom() { if (!room) room = new G.RoomView(view); sel = null; armed = null; roomNote(''); roomTabs(); roomGoods(); fitRoom(); }
  function fitRoom() { if (!room || screen !== 'arcade') return; const w = app.clientWidth, h = app.clientHeight, f = $('floor').getBoundingClientRect(), top = f.height ? f.top - app.getBoundingClientRect().top : 72; room.fit(w, h, top, f.height ? h - top - f.height : h > 700 ? 270 : 252); }
  function roomNote(t) { const n = S.arcade.own.length; $('roomnote').textContent = t || (n ? 'Tap barang, lalu tap tanda bulat untuk memindahkannya.' : 'Ruanganmu masih kosong. Pilih barang pertamamu.'); }
  function roomTabs() { const box = $('roomtabs'); box.textContent = ''; for (const k of F.ROOMKINDS) { const b = el('button', '', k.name); b.setAttribute('aria-pressed', k.id === shelf); b.onclick = () => { shelf = k.id; armed = null; A.play('ui'); roomNote(''); roomTabs(); roomGoods(); $('roomgoods').scrollLeft = 0; }; box.append(b); } }
  function roomState(p) { const put = S.arcade.put[p.id], cls = sel === p.id ? ' sel' : ''; if (put) return ['on' + cls, 'Terpasang']; if (S.arcade.own.includes(p.id)) return ['', 'Taruh']; if (armed === p.id) return ['can', 'Tap lagi']; return [p.cost <= S.tickets ? 'can' : '', fmt(p.cost) + ' tiket']; }
  function roomGoods() { const box = $('roomgoods'); box.textContent = ''; queue.length = 0; for (const p of F.ROOM.filter(q => q.kind === shelf)) card(p, box, roomPick, roomState); roomShow(); }
  function roomShow() { room.set(S, sel); $('roomacts').hidden = !sel; $('roomnote').hidden = !!sel; $('rturn').disabled = !!sel && F.item(sel).wall; all('#roomgoods .good').forEach(b => { const [cls, txt] = roomState(F.item(b.dataset.id)); b.className = 'good ' + cls; b.lastChild.textContent = txt; }); bankText(); }
  function roomPick(p) {
    const own = S.arcade.own.includes(p.id);
    if (!own) {
      if (p.cost > S.tickets) { sel = null; short(p.cost, p.name, $('roomnote')); roomShow(); return; }
      if (armed !== p.id) { armed = p.id; sel = null; A.play('ui'); roomNote('Tukar ' + fmt(p.cost) + ' tiket dengan ' + p.name + '?'); roomShow(); return; }
      S.tickets -= p.cost; S.arcade.own.push(p.id); A.play('buy'); buzz([30, 30, 60]);
    } else A.play('ui');
    armed = null; if (!S.arcade.put[p.id]) F.place(S, p.id); sel = p.id; save(); roomNote(''); roomShow();
  }
  function roomTap(e) {
    if (e.button) return; const b = app.getBoundingClientRect(), hit = room.pick(e.clientX - b.left, e.clientY - b.top, S); armed = null;
    if (hit && hit.spot !== undefined) { F.place(S, sel, hit.spot); A.play('knock', 0.6); save(); } else if (hit) { sel = hit.id === sel ? null : hit.id; A.play('ui'); if (sel && F.item(sel).kind !== shelf) { shelf = F.item(sel).kind; roomTabs(); roomGoods(); } } else sel = null;
    roomNote(''); roomShow();
  }
  function roomAct(f) { if (!sel) return; f(); A.play('knock', 0.6); save(); roomNote(''); roomShow(); }

  function drawPics() { for (let i = 0; i < 1 && queue.length; i++) { const [p, c] = queue.shift(); try { const t = view.thumb(p, 200); c.getContext('2d').drawImage(t, 0, 0); pics[p.id] = c; } catch (e) { console.warn('prize picture', p.id, e); } } }

  function legend() {
    const tint = G.models.POWER_TINT, L = [
      ['raksasa', tint.raksasa, 'Sapuan lebar: cakar lengan jadi jauh lebih lebar selama dua ayunan.'], ['pelan', tint.pelan, 'Meja pelan: meja melambat selama tiga ayunan.'], ['dobel', tint.dobel, 'Tiket dobel: semua tiket ×2 selama tiga ayunan.'], ['ayunan', tint.ayunan, 'Tambah dua kredit.'],
      ['petasan', tint.petasan, 'Petasan: meledak di meja dan mendorong gulungan ke pinggir.'], ['gold', '#d96a00', 'Jackpot: gulungan bermahkota, cuma satu di meja. Isinya mulai 1.000 tiket dan naik tiap kamu mengayun, sampai kamu jatuhkan. Tiap meja punya jackpot sendiri, dan angkanya tersimpan. Mahkotanya bisa ada di gulungan mana saja, sesekali pindah, dan setelah kamu menangkan langsung muncul di gulungan lain.'], ['cakar', '#ff9330', 'Oyen iseng: sesekali Oyen menepuk meja dan sekitar separuh gulungan bergeser. Yang jatuh ke lubang tetap jadi tiketmu, dan kaktusnya tidak dihitung. Lenganmu menunggu sampai mejanya tenang.'], ['kaktus', '#2fae5b', 'Kaktus: kalau ikut jatuh ke lubangmu, hilang satu kredit.']];
    for (const [k, c, t] of L) {
      const dt = document.createElement('dt'), dd = document.createElement('dd'); let cv = iconCanvas(k, c, 88);
      if (k === 'gold') { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fff8e0'; g.beginPath(); g.moveTo(16, 66); g.lineTo(12, 28); g.lineTo(30, 44); g.lineTo(44, 18); g.lineTo(58, 44); g.lineTo(76, 28); g.lineTo(72, 66); g.fill(); }
      if (k === 'kaktus') { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.strokeStyle = '#fff8e0'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 15; g.beginPath(); g.moveTo(44, 74); g.lineTo(44, 18); g.stroke(); g.lineWidth = 11; g.beginPath(); g.moveTo(44, 54); g.lineTo(22, 50); g.lineTo(22, 34); g.moveTo(44, 46); g.lineTo(66, 42); g.lineTo(66, 28); g.stroke(); }
      dt.append(cv); dd.textContent = t; $('legend').append(dt, dd);
    }
  }

  /* ---------- wiping everything ---------- */
  function inside(s, box) { // names what a save holds
    const open = L.filter((v, i) => unlocked(i + 1, s)).length, ups = F.UPS.reduce((a, u) => a + s.up[u.id], 0); box.textContent = '';
    for (const t of [fmt(s.tickets) + ' tiket', s.own.length + ' hadiah, termasuk edisi emas dan mingguan', ups && ups + ' tingkat upgrade', s.stars && s.stars + ' bintang', s.arcade.own.length && 'Ruanganmu dengan ' + s.arcade.own.length + ' barang', 'Semua rekor dan jackpot', 'Meja yang terbuka (' + open + ' dari ' + L.length + ')'].filter(Boolean)) box.append(el('li', '', t));
  }
  function askWipe() { A.play('ui'); show('wipe'); inside(S, $('wipelist')); hold('wipeyes', 'Ya, hapus semua'); }
  function replaceAll(s, note) { // the one way a whole save is swapped: a new mark first, so nothing older can come back
    const era = Math.max(Date.now(), eraNow() + 1, (S.era || 0) + 1);
    try { localStorage.setItem(ERA, String(era)); } catch (e) { /* nothing is stored here anyway */ }
    S = Object.assign(s, { sfx: S.sfx, music: S.music, era }); stale = false; save(); restart(note);
  }
  function wipe() {
    if (screen !== 'wipe' || askT > 0) return;
    try { localStorage.removeItem(NAME); localStorage.removeItem(OWN); } catch (e) { /* nothing is stored here anyway */ }
    replaceAll(whole({}), 'Semua data sudah dihapus.');
  }

  /* ---------- moving the save ---------- */
  let incoming = null;
  function openMove() { A.play('ui'); show('move'); $('codeout').value = F.pack(S); $('codein').value = ''; $('movenote').textContent = ''; }
  function copyCode() {
    const box = $('codeout'), say = t => { $('movenote').textContent = t; $('codecopy').textContent = t === 'Kode tersalin.' ? 'Tersalin' : 'Salin kode'; }, plain = () => { box.focus(); box.select(); box.setSelectionRange(0, box.value.length); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* not allowed here */ } say(ok ? 'Kode tersalin.' : 'Tekan lama kodenya, pilih semua, lalu Salin.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(box.value).then(() => say('Kode tersalin.'), plain); else plain();
  }
  function readCode() {
    const text = $('codein').value, d = F.unpack(text); if (!d) { A.play('miss'); $('movenote').textContent = text.trim() ? 'Kodenya tidak lengkap. Salin lagi dari awal sampai akhir.' : 'Tempel kodenya dulu.'; return; }
    incoming = whole(d); A.play('ui'); show('moveyes'); inside(incoming, $('movenew')); inside(S, $('moveold')); hold('movego', 'Ya, pakai');
  }
  function takeCode() { if (screen !== 'moveyes' || askT > 0 || !incoming) return; const s = incoming; incoming = null; replaceAll(s, 'Simpananmu sudah dipindahkan.'); A.play('grow'); }
  function restart(note) { // put the page in the state a first visit has
    dropDuel(); live = false; checkLevel(); A.set(S.sfx !== false, S.music !== false); setText(); armed = null; part = 'hadiah'; kind = 'boneka'; gold = false; sel = null; shelf = 'mesin'; if (room) room.set(S, null); back = 'title'; shoutT = shoutRank = 0; $('shout').textContent = ''; tip('');
    dress(); newRound(true); show('title'); tables(); $('load').textContent = note;
  }

  /* ---------- frame loop ---------- */
  let level = 0, slow = 0, seen = 0; const ratios = () => { const d = Math.min(globalThis.devicePixelRatio || 1, 2); return [d, Math.min(d, 1.5), Math.min(d, 1.15), Math.min(d, 1)]; };
  function fit() { if (!view) return; const w = app.clientWidth, h = app.clientHeight; if (w > 0 && h > 0) view.resize(w, h, ratios()[level]); fitRoom(); }
  function quality(ms) { // if the phone cannot keep up, draw fewer pixels, then drop shadows
    if (ms > 200) return; seen++; slow += ms; if (seen < 80) return;
    const avg = slow / seen; seen = slow = 0; if (avg > 25 && level < 3) { level++; if (level === 3) view.setShadows(false); fit(); }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const ms = now - last; last = now; const dt = Math.min(0.05, Math.max(0, ms / 1000)); if (!dt) return;
    if (stale) { stale = false; load(); restart('Data diganti dari tab lain.'); }
    if (screen === 'wipe' || screen === 'starask' || screen === 'moveyes') { if (askT > 0) { askT -= dt; if (askT <= 0) askBtn.disabled = false; askLabel(); } A.tick(false); return; }
    if (screen === 'arcade') { drawPics(); room.draw(dt); quality(ms); A.tick(false); return; }
    if (round.duel) duelFrame();
    const full = screen === 'shop' || screen === 'help' || screen === 'move' || screen === 'duel';
    if (full) { drawPics(); A.tick(false); return; }              // the table is covered: rest the phone
    if (screen !== 'paused') {
      if (slowT > 0) slowT -= dt; speed += ((slowT > 0 ? 0.38 : 1) - speed) * Math.min(1, dt * 14); if (Math.abs(1 - speed) < 0.01) speed = 1;
      acc += dt * speed; let n = 0;
      while (acc >= T.dt && n++ < 7) { round.step(); acc -= T.dt; } if (n >= 7) acc = 0;
      quality(ms);
    }
    if (gain && (gain.t -= dt) <= 0) { pop('+' + fmt(gain.n), gain.x / gain.c, Math.max(-0.4, gain.y / gain.c), Math.max(2, gain.z / gain.c), gain.n >= 300); gain = null; }
    if (shoutT > 0 && (shoutT -= dt) <= 0) { $('shout').textContent = ''; shoutRank = 0; }
    if (screen === 'play') {
      const rest = round.ready4tap, b = $('tap').classList; if (b.contains('wait') !== !rest) b.toggle('wait', !rest);
      tip(shoutT <= 0 && duel && round.store.length && !duel.shots && !duel.inc && !round.over ? 'Tekan ikon kanan untuk menyerang' : shoutT <= 0 && duel && round.over ? 'Nunggu ayunan terakhir ' + who('lawan') + '…' : round.left <= 0 || round.hold || shoutT > 0 ? '' : round.used < 3 ? 'Tekan sebelum incaranmu lewat di depan' : round.left === 1 ? 'Kredit terakhir!' : '');
    }
    view.draw(sim, round, screen === 'paused' ? 0 : dt, screen === 'paused' ? 0 : acc);
    A.tick(false);
  }

  /* ---------- start ---------- */
  function start(data) {
    try {
      view = new G.View($('stage'), Object.assign({ calm }, G.testGL)); sim = new G.Sim(); view.bind(sim); fit(); dress(); newRound(true); legend(); tables();
    } catch (e) { broken(); if (globalThis.console) console.error(e); return; }
    $('load').textContent = ''; $('start').disabled = false; $('start').onclick = () => play();
    show('title');
    if (data && data.round && data.round.left > 0 && (data.round.era || 0) === (S.era || 0)) play(data.round);

    const press = e => { if (e.button) return; e.preventDefault(); if (e.currentTarget === $('tapzone') && pet(e)) return; tap(); };
    $('tapzone').addEventListener('pointerdown', press); $('tap').addEventListener('pointerdown', press);
    for (const id of ['tapzone', 'tap']) $(id).addEventListener('click', e => { if (e.detail === 0) tap(); }); // keyboards and screen readers
    addEventListener('keydown', e => {
      if (e.key === 'Escape') { if (screen === 'wipe') { $('wipeno').click(); return; } if (screen === 'move') { $('moveback').click(); return; } if (screen === 'moveyes') { $('moveno').click(); return; } if (screen === 'starask') { $('starno').click(); return; } if (screen === 'duel') { $('duelback').click(); return; } if (screen === 'duelquit') { $('duelstay').click(); return; } if (screen === 'duelend') { $('duelhome').click(); return; } if (screen === 'play') pause(); else if (screen === 'paused') resume(); else if (screen === 'shop' || screen === 'help' || screen === 'arcade') { A.play('ui'); show(back); } return; }
      if (screen === 'play' && round.duel && !e.repeat && /^[sa]$/i.test(e.key)) { if (/s/i.test(e.key)) atk(); else block(); return; }
      if (screen !== 'play' || e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
      if (document.activeElement === $('pause') || document.activeElement === $('atk') || document.activeElement === $('def') || $('pad').contains(document.activeElement) && document.activeElement !== $('tap')) return; e.preventDefault(); tap();
    });
    addEventListener('contextmenu', e => { if (!/^(TEXTAREA|INPUT)$/.test(e.target.tagName)) e.preventDefault(); });   // a long press must still paste and copy a code
    all('[data-go]').forEach(b => (b.onclick = () => go(b.dataset.go))); all('[data-back]').forEach(b => (b.onclick = () => { A.play('ui'); show(back); }));
    all('[data-set]').forEach(b => (b.onclick = () => { const k = b.dataset.set; S[k] = S[k] === false; save(); A.start(); A.set(S.sfx, S.music); setText(); A.play('ui'); }));
    const pause = () => { if (round.duel) { if (screen === 'play' && duel && !document.hidden) { A.play('ui'); $('duelquitwhat').textContent = who('Lawanmu') + ' langsung menang. Waktu tetap jalan.'; show('duelquit'); } return; } if (screen === 'play' && !round.over) { bank(); show('paused'); } }, resume = () => { A.start(); show('play'); last = performance.now(); };
    $('goldbtn').onclick = () => choose(() => (gold = !gold)); $('starno').onclick = () => { A.play('ui'); show('shop'); openShop(); }; $('staryes').onclick = takeStar;
    $('floor').addEventListener('pointerdown', roomTap); $('rmove').onclick = () => roomAct(() => F.nudge(S, sel)); $('rturn').onclick = () => roomAct(() => F.turn(S, sel)); $('rstore').onclick = () => { roomAct(() => { delete S.arcade.put[sel]; }); sel = null; roomNote(''); roomShow(); };
    $('moveask').onclick = openMove; $('moveback').onclick = () => { A.play('ui'); show('help'); }; $('codecopy').onclick = copyCode; $('codeuse').onclick = readCode; $('moveno').onclick = () => { incoming = null; A.play('ui'); show('move'); }; $('movego').onclick = takeCode;
    $('wipeask').onclick = askWipe; $('wipeno').onclick = () => { A.play('ui'); show('help'); }; $('wipeyes').onclick = wipe;
    addEventListener('storage', e => { if (e.key !== KEY && e.key !== ERA) return; if (eraNow() > (S.era || 0)) stale = true; else if (S.era && e.key === KEY) { try { if (((JSON.parse(e.newValue) || {}).era || 0) < S.era) save(); } catch (x) { save(); } } }); // an old page still open wrote old data back: put ours back
    $('pause').onclick = pause; $('resume').onclick = resume; $('quit').onclick = leave; $('again').onclick = refill; $('home').onclick = leave;
    if (duels) {
      $('duelgo').hidden = false; $('duelgo').onclick = () => { A.start(); openDuel(); }; $('duelmake').onclick = () => ask('make'); $('dueljoin').onclick = () => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); ask('join', $('duelcode').value); }; $('invjoin').onclick = () => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); if (invite) ask('join', invite.code); }; $('invmake').onclick = $('invown').onclick = () => ask('make'); addEventListener('online', lookIn); $('duelscan').onclick = openScan; $('scantype').onclick = () => $('duelback').click(); $('duelname').addEventListener('change', keepName); $('duelname').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('duelname').blur(); } }); $('duelcode').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('dueljoin').click(); } });
      $('duelback').onclick = () => { A.play('ui'); if (duel) { openDuel(); return; } if (scan) { lobby(false); note(''); return; } invite = null; show('title'); }; $('duelshare').onclick = shareLink; $('duelcopy').onclick = () => { A.play('ui'); copyLink(); };
      $('duelstay').onclick = () => { A.play('ui'); show('play'); }; $('duelleave').onclick = () => { bank(); homeDuel(); }; $('duelmore').onclick = more; $('atk').addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); e.stopPropagation(); atk(); }); $('atk').addEventListener('click', e => { if (e.detail === 0) atk(); }); $('def').addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); e.stopPropagation(); block(); }); $('def').addEventListener('click', e => { if (e.detail === 0) block(); });
      for (const [k, t] of [['t', 'Oyen menepuk meja lawan 3 kali berturut-turut.'], ['k', 'Ada di meja lawan selama 5 ayunan. Kalau masuk lubang, cakarnya macet 5 detik.'], ['n', 'Meja lawan berputar 2× lebih cepat selama 3 ayunan.'], ['m', 'Mahkota lawan pindah ke mejamu selama 7 detik, lalu balik.'], ['g', 'Semua yang ada di meja lawan jadi gulungan hitam yang sama selama 7 detik.']]) { const dt = el('dt'), dd = el('dd', '', ' ' + t); dt.append(iconCanvas(k, KIND(k).tint, 92)); dd.prepend(el('b', '', KIND(k).name)); $('duelkinds').append(dt, dd); } $('duelhome').onclick = () => homeDuel();
      { const push = (b, f) => { b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); e.stopPropagation(); f(); }); b.addEventListener('click', e => { if (e.detail === 0) f(); }); }; push($('jibe'), () => { if (duel && !duel.inc) { A.start(); jibes($('jibes').hidden); } }); for (const k in G.TAUNTS) { const b = el('button'), c = G.models.canvas(120, 120); G.models.icon(c.getContext('2d'), G.TAUNTS[k].icon, 1.2); b.dataset.jibe = k; b.setAttribute('aria-label', G.TAUNTS[k].name); b.append(c); push(b, () => jeer(k)); $('jibes').append(b); } }
      addEventListener('hashchange', hashDuel); hashDuel();
      const was = waiting(); if (was && screen === 'title') { openDuel(); ask('back', was); }
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (scan && scan.live) scan.fail('away'); pause(); save(); A.pause(true); } else { A.pause(false); if (duel) duel.wake(); else lookIn(); last = performance.now(); } });
    if (globalThis.ResizeObserver) { const ro = new ResizeObserver(fit); ro.observe(app); } else addEventListener('resize', fit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => view.paintSign());
    setText(); last = performance.now(); requestAnimationFrame(frame);
    G.debug = { get view() { return view; }, get sim() { return sim; }, get round() { return round; }, get screen() { return screen; }, get save() { return S; }, get room() { return room; }, get duel() { return duel; } };
  }
  const hot = globalThis.claude && globalThis.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ round: live && !stale && !round.over && !round.duel ? { left: round.left, used: round.used, won: round.won, level: S.level, streak: round.streak, era: S.era || 0 } : null }));
  // the number font is painted onto the tickets, so give it a moment to arrive
  const font = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('60px "Bowlby One"', 'GUBRAK 0123456789')]).catch(() => {}) : Promise.resolve();
  Promise.race([font, new Promise(r => setTimeout(r, 2500))]).then(() => { if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {}); });
})();

;
/* Only in the installable version: keeps a copy on the device, offers to install, and says when a new version is ready. */
(function () {
  const load = document.getElementById('load'); if (!load || !('serviceWorker' in navigator)) return;
  const box = document.createElement('div'), note = document.createElement('p'), get = document.createElement('button'), fresh = document.createElement('button'); box.id = 'pwa'; note.setAttribute('role', 'status'); note.hidden = true;
  for (const [b, t] of [[get, 'Pasang di perangkat ini'], [fresh, 'Versi baru siap. Muat ulang']]) { b.type = 'button'; b.className = 'btn thin'; b.textContent = t; b.hidden = true; box.append(b); }
  box.prepend(note); load.after(box);
  const say = t => { note.textContent = t; note.hidden = !t; };

  let ask = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; get.hidden = false; });
  addEventListener('appinstalled', () => { get.hidden = true; });
  get.onclick = () => { if (!ask) return; const a = ask; ask = null; get.hidden = true; a.prompt(); };

  const first = !navigator.serviceWorker.controller; let wanted = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (wanted) location.reload(); });
  navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' }).then(reg => {
    const offer = () => { if (reg.waiting && navigator.serviceWorker.controller) { say(''); fresh.hidden = false; } };
    const follow = w => w && w.addEventListener('statechange', () => { if (w.state === 'installed') offer(); if (w.state === 'activated' && first) say('Siap dimainkan tanpa internet.'); if (w.state === 'redundant' && first && !reg.active) say('Belum tersimpan untuk main tanpa internet. Buka lagi saat koneksi bagus.'); });
    fresh.onclick = () => { if (!reg.waiting) return; wanted = true; fresh.disabled = true; reg.waiting.postMessage('use the new version'); };
    offer(); follow(reg.installing); reg.addEventListener('updatefound', () => follow(reg.installing));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });   // an app left open still hears of a new version
  }).catch(() => { if (first) say('Belum tersimpan untuk main tanpa internet. Buka lagi saat koneksi bagus.'); });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});   // asks the browser not to clear the save when space runs low
})();
