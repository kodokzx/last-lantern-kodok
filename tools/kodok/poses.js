// Every drawing of the three Kodok sheets that replace the game's own fighters:
//   archer      -> Ade (beret) with a bow of flaming arrows, on the Archer Roost
//   wickguard   -> Irfan (peci, beard) with the flame shield and a short sword, from the Guard Post
//   lamplighter -> Difda (light blue) with a lantern and a pitchfork, from Call the Watch
// Each anim has 8 drawings, in the order and meaning the game expects (see src/game/view.ts and acting.ts).

const K = window.KODOK;
const PI = Math.PI;

// --- shared motion -----------------------------------------------------------------------------------------------
function walkFront(i) {
  const A = Math.sin((i / 8) * PI * 2);
  return {
    view: 'front',
    legs: [{ lift: Math.max(0, A) * 12 }, { lift: Math.max(0, -A) * 12 }, { lift: Math.max(0, A) * 12 }, { lift: Math.max(0, -A) * 12 }],
    bob: -Math.abs(A) * 5 - 2,
    tilt: A * 3,
    nubL: { dy: A * 6 },
    nubR: { dy: -A * 6 },
  };
}
function walkBack(i) {
  const p = walkFront(i);
  p.view = 'back';
  return p;
}
function walkSide(i) {
  const A = Math.sin((i / 8) * PI * 2);
  return {
    view: 'side',
    legs: [
      { rot: A * 22, lift: Math.max(0, A) * 6 },
      { rot: -A * 22, lift: Math.max(0, -A) * 6 },
      { rot: A * 22, lift: Math.max(0, A) * 6 },
      { rot: -A * 22, lift: Math.max(0, -A) * 6 },
    ],
    bob: -Math.abs(A) * 5 - 2,
    tilt: 3 + A * 1.5,
    nubL: { dy: -A * 5, dx: A * 4 },
    nubR: { dy: A * 5, dx: -A * 4 },
  };
}
const still = (o = {}) => ({ view: 'side', legs: [{}, {}, {}, {}], bob: 0, tilt: 0, ...o });
const merge = (a, b) => ({ ...a, ...b, nubL: { ...(a.nubL || {}), ...(b.nubL || {}) }, nubR: { ...(a.nubR || {}), ...(b.nubR || {}) } });

// legs sprawled when sitting / lying
const sprawl = (k) => [
  { rot: 30 * k, lift: 4 * k },
  { rot: 12 * k },
  { rot: -12 * k },
  { rot: -30 * k, lift: 4 * k },
];

// --- Irfan the guard ---------------------------------------------------------------------------------------------
function guardProps(P, o = {}) {
  const swordAng = o.sword ?? 0.55;
  const shieldOff = o.shield ?? [26, 22];
  const dropped = o.dropped;
  const view = P.view;
  const swordOver = (P.nubOver || []).includes('R');
  const drawSword = (c, J) => {
    if (dropped || o.noSword) return;
    K.sword(c, J.R[0] + 4, J.R[1] + 2, swordAng, 96);
  };
  const drawShield = (c, J) => {
    if (dropped) return;
    if (view === 'back') K.shield(c, J.L[0] + 6, J.L[1] + 18, 50, 0, 'back', 0.55);
    else if (view === 'side') K.shield(c, J.L[0] + shieldOff[0] + 18, J.L[1] + shieldOff[1], 52, o.shieldTilt ?? 0, 'front', 0.9);
    else K.shield(c, J.L[0] + shieldOff[0], J.L[1] + shieldOff[1], 52, o.shieldTilt ?? 0);
  };
  return {
    ...P,
    under: (c, J) => {
      if (!swordOver) drawSword(c, J);
    },
    mid: (c, J) => {
      if (swordOver) drawSword(c, J);
    },
    over: (c, J) => {
      drawShield(c, J);
      if (o.swoosh) K.swoosh(c, J.R[0] - 40, J.R[1] - 10, 120, o.swoosh[0], o.swoosh[1], 30);
      if (o.stars != null) K.stars(c, 0, -258, o.stars);
      if (o.extra) o.extra(c, J);
    },
  };
}

function droppedGear(c, k) {
  // the shield and sword lying on the ground beside the fallen guard
  c.save();
  c.globalAlpha *= k;
  K.sword(c, 150, -10, PI / 2 + 0.1, 96);
  c.save();
  c.translate(-150, -12);
  c.scale(1, 0.38);
  K.shield(c, 0, 0, 52, 0);
  c.restore();
  c.restore();
}

const GUARD = {
  idle: (i) => {
    const br = Math.sin((i / 8) * PI * 2);
    const look = i === 5 || i === 6 ? [-7, 0] : i === 4 ? [-3, 0] : [3, 0];
    return guardProps(still({ sy: 1 + br * 0.012, bob: -br * 1.5, eyes: i === 3 ? 'blink' : 'open', look, mouth: i >= 5 ? 'small' : 'smile', nubR: { dy: br * 3 } }), { sword: 0.62 + br * 0.04 });
  },
  walk_front: (i) => guardProps({ ...walkFront(i), mouth: 'smile' }, { sword: 0.5 }),
  walk_back: (i) => guardProps({ ...walkBack(i) }, { sword: -0.4 }),
  walk_side: (i) => guardProps({ ...walkSide(i), mouth: 'smile', look: [4, 0] }, { sword: 0.75, shieldTilt: 0.05 }),
  attack: (i) => {
    const F = [
      [still({ eyes: 'open', mouth: 'flat', look: [5, 0] }), { sword: 0.6 }],
      [still({ eyes: 'angry', mouth: 'grit', tilt: -4, nubR: { dx: 14, dy: -66 }, nubOver: ['R'] }), { sword: -0.45 }],
      [still({ eyes: 'angry', mouth: 'grit', tilt: -7, nubR: { dx: 24, dy: -108 }, nubOver: ['R'], bob: -2 }), { sword: -1.0 }],
      [still({ eyes: 'angry', mouth: 'shout', tilt: 6, nubR: { dx: 30, dy: -34 }, nubOver: ['R'] }), { sword: 1.15, swoosh: [-2.2, -0.4] }],
      [still({ eyes: 'angry', mouth: 'shout', tilt: 9, nubR: { dx: 52, dy: 8 }, nubOver: ['R'] }), { sword: 2.0, swoosh: [-1.7, 0.5] }],
      [still({ eyes: 'angry', mouth: 'flat', tilt: 6, nubR: { dx: 40, dy: 18 }, nubOver: ['R'] }), { sword: 2.45 }],
      [still({ eyes: 'open', mouth: 'small', tilt: 2, nubR: { dx: 16, dy: 6 }, look: [4, 0] }), { sword: 1.05 }],
      [still({ eyes: 'open', mouth: 'smile', tilt: 0.5, nubR: { dx: 4 }, look: [5, 0] }), { sword: 0.72 }],
    ][i];
    return guardProps(F[0], F[1]);
  },
  hit: (i) => {
    const F = [
      [{ eyes: 'wow', mouth: 'o', tilt: -8, sx: 1.05, sy: 0.93 }, {}],
      [{ eyes: 'half', mouth: 'grit', tilt: -12, sx: 1.03, sy: 0.96 }, { shieldTilt: -0.2 }],
      [{ eyes: 'half', mouth: 'grit', tilt: -10 }, { shieldTilt: -0.15 }],
      [{ eyes: 'open', mouth: 'worry', tilt: -6 }, {}],
      [{ eyes: 'angry', mouth: 'flat', tilt: -3 }, {}],
      [{ eyes: 'angry', mouth: 'flat', tilt: -1 }, {}],
      [{ eyes: 'angry', mouth: 'flat', tilt: 0 }, {}],
      [{ eyes: 'open', mouth: 'smile', tilt: 0 }, {}],
    ][i];
    return guardProps(still(F[0]), { sword: 0.7, ...F[1] });
  },
  cheer: (i) => {
    const up = [0, 0.6, 1, 1, 1, 1, 0.6, 0.15][i];
    const wave = [0, 0, -0.25, 0.25, -0.25, 0.25, 0, 0][i];
    const bounce = [0, -3, -8, -4, -8, -4, -2, 0][i];
    return guardProps(
      {
        view: 'front',
        legs: [{}, {}, {}, {}],
        bob: bounce,
        sy: 1 + up * 0.04,
        eyes: up > 0.5 ? 'happy' : 'open',
        mouth: up > 0.5 ? 'wide' : 'smile',
        nubR: { dy: -78 * up, dx: -6 * up },
        nubL: { dy: -20 * up },
        nubOver: up > 0.5 ? ['R'] : [],
      },
      { sword: -0.15 + wave, shield: [26, 22 - 12 * up] }
    );
  },
  death: (i) => {
    const F = [
      [{ eyes: 'wow', mouth: 'o', tilt: -10, sx: 1.04, sy: 0.94 }, {}],
      [{ eyes: 'x', mouth: 'o', tilt: -20, bob: -6 }, { sword: -0.8 }],
      [{ eyes: 'dizzy', mouth: 'worry', tilt: -28, bob: -2 }, { dropped: true, extra: (c) => droppedGear(c, 1) }],
      [{ eyes: 'dizzy', mouth: 'worry', tilt: -8, sy: 0.86, sx: 1.05, legs: sprawl(1) }, { dropped: true, stars: 0, extra: (c) => droppedGear(c, 1) }],
      [{ eyes: 'dizzy', mouth: 'worry', tilt: -6, sy: 0.84, sx: 1.06, legs: sprawl(1) }, { dropped: true, stars: 1.2, extra: (c) => droppedGear(c, 1) }],
      [{ eyes: 'blink', mouth: 'worry', tilt: -14, sy: 0.78, sx: 1.08, legs: sprawl(1.2) }, { dropped: true, stars: 2.4, extra: (c) => droppedGear(c, 1) }],
      [{ eyes: 'blink', mouth: 'flat', tilt: -18, sy: 0.72, sx: 1.1, legs: sprawl(1.3) }, { dropped: true, extra: (c) => { droppedGear(c, 1); K.puff(c, 0, -190, 1, 0.8); } }],
      [{ eyes: 'blink', mouth: 'flat', tilt: -18, sy: 0.72, sx: 1.1, legs: sprawl(1.3), alpha: 0.38 }, { dropped: true, extra: (c) => { droppedGear(c, 0.38); K.puff(c, 30, -200, 1.2, 0.5); } }],
    ][i];
    return guardProps(still(F[0]), { sword: 0.6, ...F[1] });
  },
};

// --- Difda the lamplighter ---------------------------------------------------------------------------------------
function lampProps(P, o = {}) {
  const fork = o.fork ?? 0;
  const view = P.view;
  const swing = o.swing ?? 0;
  const forkOver = false;
  const drawFork = (c, J) => {
    if (o.dropped || o.noFork) return;
    K.pitchfork(c, J.R[0] + 2, J.R[1] + 2, fork, 330, 0.3);
  };
  const drawLantern = (c, J) => {
    if (o.dropped) return;
    K.lantern(c, J.L[0], J.L[1] + 12, swing, 1);
  };
  return {
    ...P,
    under: (c, J) => {
      if (!forkOver) drawFork(c, J);
    },
    mid: (c, J) => {
      if (forkOver) drawFork(c, J);
    },
    over: (c, J) => {
      drawLantern(c, J);
      if (o.lines) {
        // speed lines behind the thrust
        c.save();
        c.globalAlpha *= 0.55;
        for (const [y, l] of [[-150, 70], [-110, 110], [-70, 60]]) K.line(c, [-130 - l, y, -130, y], '#fff2c8', 6);
        c.restore();
      }
      if (o.swoosh) K.swoosh(c, J.R[0], J.R[1] - 40, 150, o.swoosh[0], o.swoosh[1], 26);
      if (o.stars != null) K.stars(c, 0, -228, o.stars);
      if (o.extra) o.extra(c, J);
    },
  };
}

function droppedLamp(c, k) {
  c.save();
  c.globalAlpha *= k;
  K.pitchfork(c, 40, -8, PI / 2 + 0.06, 330, 0.5);
  K.lantern(c, -150, -76, 0.25, 0);
  c.restore();
}

const LAMP = {
  idle: (i) => {
    const br = Math.sin((i / 8) * PI * 2);
    const look = i === 5 || i === 6 ? [-7, -2] : [3, 0];
    return lampProps(still({ sy: 1 + br * 0.012, bob: -br * 1.5, eyes: i === 2 ? 'blink' : 'open', look, mouth: 'smile', nubL: { dy: br * 2 } }), { swing: br * 0.08, fork: 0.03 });
  },
  walk_front: (i) => lampProps({ ...walkFront(i), mouth: 'smile' }, { swing: Math.sin((i / 8) * PI * 2) * 0.18 }),
  walk_back: (i) => lampProps({ ...walkBack(i) }, { swing: Math.sin((i / 8) * PI * 2) * 0.18 }),
  walk_side: (i) => lampProps({ ...walkSide(i), mouth: 'smile', look: [4, 0] }, { swing: -0.15 - Math.sin((i / 8) * PI * 2) * 0.12, fork: 0.12 }),
  attack: (i) => {
    const F = [
      [still({ eyes: 'open', mouth: 'small', look: [5, 0] }), { fork: 0 }],
      [still({ eyes: 'angry', mouth: 'grit', tilt: -3, nubR: { dx: -14, dy: -10 } }), { fork: 0.85, swing: 0.2 }],
      [still({ eyes: 'angry', mouth: 'grit', tilt: -7, nubR: { dx: -46, dy: 4 }, nubOver: ['R'] }), { fork: 1.47, swing: 0.3 }],
      [still({ eyes: 'angry', mouth: 'shout', tilt: 7, nubR: { dx: 28, dy: 0 }, nubOver: ['R'] }), { fork: 1.55, swing: -0.25, lines: true }],
      [still({ eyes: 'angry', mouth: 'shout', tilt: 10, nubR: { dx: 56, dy: 2 }, nubOver: ['R'] }), { fork: 1.57, swing: -0.4, lines: true }],
      [still({ eyes: 'angry', mouth: 'flat', tilt: 7, nubR: { dx: 44, dy: 2 }, nubOver: ['R'] }), { fork: 1.55, swing: -0.2 }],
      [still({ eyes: 'open', mouth: 'small', tilt: 3, nubR: { dx: 14 } }), { fork: 0.9, swing: 0.1 }],
      [still({ eyes: 'open', mouth: 'smile', tilt: 0.5, nubR: { dx: 4 }, look: [5, 0] }), { fork: 0.25 }],
    ][i];
    return lampProps(F[0], F[1]);
  },
  hit: (i) => {
    const F = [
      [{ eyes: 'wow', mouth: 'o', tilt: -8, sx: 1.05, sy: 0.93 }, { swing: 0.4 }],
      [{ eyes: 'half', mouth: 'grit', tilt: -12 }, { swing: 0.3 }],
      [{ eyes: 'half', mouth: 'grit', tilt: -10 }, { swing: 0.15 }],
      [{ eyes: 'open', mouth: 'worry', tilt: -6 }, { swing: -0.1 }],
      [{ eyes: 'angry', mouth: 'flat', tilt: -3 }, { swing: 0.05 }],
      [{ eyes: 'angry', mouth: 'flat', tilt: -1 }, {}],
      [{ eyes: 'open', mouth: 'flat', tilt: 0 }, {}],
      [{ eyes: 'open', mouth: 'smile', tilt: 0 }, {}],
    ][i];
    return lampProps(still(F[0]), { fork: -0.1, ...F[1] });
  },
  cheer: (i) => {
    const up = [0, 0.6, 1, 1, 1, 1, 0.6, 0.15][i];
    const wave = [0, 0, -0.2, 0.2, -0.2, 0.2, 0, 0][i];
    const bounce = [0, -3, -8, -4, -8, -4, -2, 0][i];
    return lampProps(
      {
        view: 'front',
        legs: [{}, {}, {}, {}],
        bob: bounce,
        sy: 1 + up * 0.04,
        eyes: up > 0.5 ? 'happy' : 'open',
        mouth: up > 0.5 ? 'wide' : 'smile',
        nubL: { dy: -70 * up, dx: 4 * up },
        nubR: { dy: -40 * up },
      },
      { fork: wave, swing: wave * 1.5 }
    );
  },
  death: (i) => {
    const F = [
      [{ eyes: 'wow', mouth: 'o', tilt: -10, sx: 1.04, sy: 0.94 }, { swing: 0.5 }],
      [{ eyes: 'x', mouth: 'o', tilt: -20, bob: -6 }, { fork: -0.5, swing: 0.7 }],
      [{ eyes: 'dizzy', mouth: 'worry', tilt: -28, bob: -2 }, { dropped: true, extra: (c) => droppedLamp(c, 1) }],
      [{ eyes: 'dizzy', mouth: 'worry', tilt: -8, sy: 0.86, sx: 1.05, legs: sprawl(1) }, { dropped: true, stars: 0, extra: (c) => droppedLamp(c, 1) }],
      [{ eyes: 'dizzy', mouth: 'worry', tilt: -6, sy: 0.84, sx: 1.06, legs: sprawl(1) }, { dropped: true, stars: 1.2, extra: (c) => droppedLamp(c, 1) }],
      [{ eyes: 'blink', mouth: 'worry', tilt: -14, sy: 0.78, sx: 1.08, legs: sprawl(1.2) }, { dropped: true, stars: 2.4, extra: (c) => droppedLamp(c, 1) }],
      [{ eyes: 'blink', mouth: 'flat', tilt: -18, sy: 0.72, sx: 1.1, legs: sprawl(1.3) }, { dropped: true, extra: (c) => { droppedLamp(c, 1); K.puff(c, -150, -100, 1, 0.8); } }],
      [{ eyes: 'blink', mouth: 'flat', tilt: -18, sy: 0.72, sx: 1.1, legs: sprawl(1.3), alpha: 0.38 }, { dropped: true, extra: (c) => { droppedLamp(c, 0.38); K.puff(c, -140, -110, 1.2, 0.5); } }],
    ][i];
    return lampProps(still(F[0]), F[1]);
  },
};

// --- Ade the archer ----------------------------------------------------------------------------------------------
// side view facing right; bow in the near hand (R), the string hand (L) reaches across the body.
function archerFrame(i) {
  const G = [108 + 34, -96]; // bow grip
  const F = [
    { pose: { eyes: 'open', look: [-6, -5], mouth: 'small', nubL: { dx: 6, dy: -86 } }, ang: 0.12, hand: null },
    { pose: { eyes: 'open', look: [5, 0], mouth: 'flat', nubOver: ['L', 'R'] }, ang: 0.02, hand: [G[0] - 34, G[1]], arrow: true },
    { pose: { eyes: 'open', look: [6, 0], mouth: 'flat', nubOver: ['L', 'R'], tilt: -1 }, ang: 0, hand: [G[0] - 72, G[1] - 1], arrow: true },
    { pose: { eyes: 'aim', look: [6, 0], mouth: 'flat', nubOver: ['L', 'R'], tilt: -2.5 }, ang: -0.02, hand: [G[0] - 112, G[1] - 2], arrow: true },
    { pose: { eyes: 'wow', look: [6, 0], mouth: 'o', tilt: 3, nubL: { dx: -26, dy: -16 }, nubOver: ['R'] }, ang: -0.06, hand: null, twang: true },
    { pose: { eyes: 'open', look: [5, 0], mouth: 'smile', tilt: 1.5, nubL: { dx: -14, dy: -6 }, nubOver: ['R'] }, ang: 0.08, hand: null },
    { pose: { eyes: 'open', look: [4, 2], mouth: 'smile', tilt: 0.5, nubOver: ['L', 'R'] }, ang: 0.34, hand: null, loose: true },
    { pose: { eyes: 'open', look: [5, 1], mouth: 'smile', nubOver: ['L', 'R'] }, ang: 0.22, hand: 'ready', arrow: true },
  ][i];
  const P = still({ ...F.pose, nubR: { dx: 34, dy: -3 } });
  if (F.pose.nubOver && F.pose.nubOver.includes('L') && F.hand && F.hand !== 'ready') {
    // put the string hand where the string is drawn to (nubL is at -100,-93 in side view)
    P.nubL = { dx: F.hand[0] + 100, dy: F.hand[1] + 93 };
  }
  let hand = F.hand;
  if (hand === 'ready') {
    const ca = Math.cos(F.ang);
    const sa = Math.sin(F.ang);
    hand = [G[0] - 26 * ca, G[1] - 26 * sa];
    P.nubL = { dx: hand[0] + 100, dy: hand[1] + 93 };
  }
  if (F.loose) {
    // holding a fresh arrow low, by the hip
    P.nubL = { dx: 150, dy: 28 };
  }
  P.under = (c) => K.quiver(c, -86, -150, -0.42);
  P.mid = (c) => {
    K.bow(c, G[0], G[1], F.ang, hand ? hand[0] : null, hand ? hand[1] : null, { twang: F.twang });
    if (F.arrow && hand) {
      const ca = Math.cos(F.ang);
      const sa = Math.sin(F.ang);
      K.arrow(c, hand[0] - 6 * ca, hand[1] - 6 * sa, G[0] + 64 * ca, G[1] + 64 * sa, i);
    }
    if (F.loose) K.arrow(c, 20, -54, 118, -22, i);
  };
  return P;
}

window.SHEETS = {
  archer: { who: 'ade', scale: 0.64, lift: 26, anims: { shoot: archerFrame } },
  wickguard: { who: 'irfan', scale: 0.6, anims: GUARD },
  lamplighter: { who: 'difda', scale: 0.62, anims: LAMP },
};
