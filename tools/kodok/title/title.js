// The three Kodok heroes for the title paintings, drawn big on a transparent layer the size of each painting.
// Loaded after frogs.js and poses.js (uses archerFrame, guardProps, still from poses.js).

const T = window.KODOK;

/** Outline width multiplier: at title size the rig's 5-unit ink would be far heavier than the painting's line. */
function thinInk(c, f) {
  const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'lineWidth');
  Object.defineProperty(c, 'lineWidth', {
    configurable: true,
    set(v) {
      d.set.call(this, v * f);
    },
    get() {
      return d.get.call(this) / f;
    },
  });
}

function adeHero() {
  const P = archerFrame(2);
  P.eyes = 'aim';
  P.mouth = 'smile';
  P.look = [7, -1];
  return P;
}

function irfanHero() {
  return guardProps(still({ eyes: 'open', look: [7, -3], mouth: 'smile', nubR: { dx: 6, dy: -8 } }), { sword: 0.28 });
}

// Difda raises the lantern high in the near hand, out beside her, and stands the pitchfork in the far one.
function difdaHero(DIFDA_HAND = [40, -105]) {
  const P = still({ eyes: 'open', look: [7, -8], mouth: 'wide', nubR: { dx: DIFDA_HAND[0], dy: DIFDA_HAND[1] }, nubOver: ['R'], tilt: 2 });
  P.under = (c, J) => T.pitchfork(c, J.L[0] + 2, J.L[1] + 2, -0.05, 300, 0.3);
  // drawn before the hand, so the hand closes over the lantern's ring
  P.mid = (c, J) => T.lantern(c, J.R[0], J.R[1] - 4, 0.05, 1);
  return P;
}
/** Where the lantern's flame ends up in the painting, for the glow. */
function lampAt(f) {
  const DIFDA_HAND = f.hand || [40, -105];
  const x = 108 + DIFDA_HAND[0];
  const y = -93 + DIFDA_HAND[1] - 4 + 50 * 1.45;
  return [f.at[0] + x * f.s, f.at[1] + y * f.s];
}

// feet position (px in the painting), scale (px per rig unit), and the pose; drawn back to front
const TITLES = {
  wide: {
    w: 2048,
    h: 1152,
    frogs: [
      { who: 'irfan', at: [585, 1088], s: 1.9, pose: irfanHero },
      { who: 'difda', at: [895, 1112], s: 2.0, pose: difdaHero },
      { who: 'ade', at: [135, 1012], s: 2.2, pose: adeHero },
    ],
  },
  tall: {
    w: 1152,
    h: 2048,
    frogs: [
      { who: 'irfan', at: [525, 1962], s: 1.9, pose: irfanHero },
      { who: 'difda', at: [842, 2012], s: 1.9, hand: [18, -105], pose: () => difdaHero([18, -105]) },
      { who: 'ade', at: [165, 1940], s: 2.3, pose: adeHero },
    ],
  },
};

/** Draws one hero alone (so the grade can light each one) at supersample SS; returns a PNG data URL. */
window.drawHero = (name, k, SS) => {
  const cfg = TITLES[name];
  const cv = document.getElementById('c');
  cv.width = cfg.w * SS;
  cv.height = cfg.h * SS;
  const c = cv.getContext('2d');
  thinInk(c, 0.62);
  const f = cfg.frogs[k];
  c.save();
  c.scale(SS, SS);
  c.translate(f.at[0], f.at[1]);
  c.scale(f.s, f.s);
  const P = f.pose();
  P.who = f.who;
  T.drawFrog(c, P);
  c.restore();
  return cv.toDataURL('image/png');
};
window.heroCount = (name) => TITLES[name].frogs.length;
window.heroInfo = (name) => TITLES[name].frogs.map((f) => ({ who: f.who, at: f.at, s: f.s, lamp: f.who === 'difda' ? lampAt(f) : null }));
