// Kodok Studio frogs drawn in the game's painted cartoon look: the real rig shapes (G:\kodok-packs\...\RIG_*.svg),
// with cel shading, a soft highlight, warm ink outline and a little paper grain.
// Rig units: feet at (0,0), y up is negative. Body 208 wide, eye tops near -208.

const INK = '#2b211c';
const LW = 5;

const PAL = {
  ade: { base: '#78b84a', sh: '#4c8a30', lt: '#a8dc78', mark: '#5a9434', hat: 'beret' },
  irfan: { base: '#78b84a', sh: '#4c8a30', lt: '#a8dc78', mark: '#5a9434', hat: 'peci', beard: true, nub: { base: '#f2e8d0', sh: '#c9b48c', lt: '#fffaf0' } },
  difda: { base: '#86cdef', sh: '#4f9cc9', lt: '#c8edfc', mark: '#5ba9d6' },
};

// --- tiny helpers -------------------------------------------------------------------------------------------------
const rad = (d) => (d * Math.PI) / 180;
const lerp = (a, b, t) => a + (b - a) * t;

function rrect(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
function circ(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
}
function ell(c, x, y, rx, ry, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

/** Fill a shape with cel shading (shadow crescent bottom-right), a soft top-left light, then ink it. */
function paint(c, path, col, o = {}) {
  const sx = o.sx ?? 7;
  const sy = o.sy ?? 8;
  c.save();
  path();
  c.fillStyle = col.base;
  c.fill();
  c.save();
  path();
  c.clip();
  c.fillStyle = col.sh;
  c.fillRect(-4000, -4000, 8000, 8000);
  c.save();
  c.translate(-sx, -sy);
  path();
  c.fillStyle = col.base;
  c.fill();
  c.restore();
  if (o.hl) {
    const [hx, hy, hr] = o.hl;
    const g = c.createRadialGradient(hx, hy, 0, hx, hy, hr);
    g.addColorStop(0, hexA(col.lt, 0.85));
    g.addColorStop(1, hexA(col.lt, 0));
    c.fillStyle = g;
    c.fillRect(hx - hr, hy - hr, hr * 2, hr * 2);
  }
  c.restore();
  if (o.ink !== false) {
    path();
    c.lineWidth = o.lw ?? LW;
    c.strokeStyle = INK;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.stroke();
  }
  c.restore();
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function line(c, pts, col = INK, w = 6) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.stroke();
}
function quad(c, x0, y0, cx, cy, x1, y1, col = INK, w = 6) {
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(cx, cy, x1, y1);
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.stroke();
}

// --- the frog -----------------------------------------------------------------------------------------------------
/**
 * P: { who, view: 'front'|'side'|'back', bob, tilt (deg), sx, sy, legs: [{lift, rot, dx}]x4,
 *      nubL/nubR: {dx, dy, rot}, eyes, look: [dx,dy], mouth, hat: {dx,dy,rot}, under(c,J), mid(c,J), over(c,J),
 *      nubOver: ['L'|'R'] nubs drawn over the body (reaching across) }
 * J (joints) passed to prop hooks: nub centres in the frog's local space after body transform.
 */
function drawFrog(c, P) {
  const pal = PAL[P.who];
  const view = P.view ?? 'front';
  const side = view === 'side';
  const back = view === 'back';
  const legs = P.legs ?? [{}, {}, {}, {}];
  const bob = P.bob ?? 0;
  const tilt = P.tilt ?? 0;

  // body frame: the upper body rides on the legs; tilt pivots at the body's bottom centre
  const fx = side ? 26 : 0; // face shift in 3/4
  const bw = side ? 96 : 104;
  const legX = side ? [-64, -24, 22, 62] : [-68, -26, 26, 68];
  const nubLc = side ? [-100, -93] : [-111, -93];
  const nubRc = side ? [108, -93] : [111, -93];
  const nL = P.nubL ?? {};
  const nR = P.nubR ?? {};
  const J = {
    L: [nubLc[0] + (nL.dx ?? 0), nubLc[1] + (nL.dy ?? 0)],
    R: [nubRc[0] + (nR.dx ?? 0), nubRc[1] + (nR.dy ?? 0)],
    fx,
    view,
  };
  if (back) {
    // seen from behind, left and right swap on screen
    const t = J.L;
    J.L = J.R;
    J.R = t;
  }

  c.save();
  c.globalAlpha = P.alpha ?? 1;
  c.scale(P.sx ?? 1, P.sy ?? 1);

  // legs (from the ground up to under the body)
  const legCol = pal;
  for (let i = 0; i < 4; i++) {
    const L = legs[i] ?? {};
    const lx = legX[i] + (L.dx ?? 0);
    const top = -44 + bob;
    const bot = -(L.lift ?? 0);
    c.save();
    c.translate(lx, top);
    c.rotate(rad(L.rot ?? 0));
    const h = Math.max(14, bot - top);
    const far = side && (i === 0 || i === 2);
    paint(c, () => rrect(c, -10, 0, 20, h, 6), far ? { base: pal.sh, sh: pal.sh, lt: pal.base } : legCol, { sx: 3, sy: 0 });
    c.restore();
  }

  c.save();
  c.translate(0, bob);
  c.translate(0, -36);
  c.rotate(rad(tilt));
  c.translate(0, 36);

  if (P.under) P.under(c, J);

  // nubs behind the body
  const nubCol = pal.nub ?? pal;
  const drawNub = (which) => {
    const [x, y] = J[which];
    const n = (which === 'L') !== back ? nL : nR;
    c.save();
    c.translate(x, y);
    c.rotate(rad(n.rot ?? 0));
    paint(c, () => rrect(c, -17, -15, 34, 30, 8), nubCol, { sx: 4, sy: 4 });
    c.restore();
  };
  const over = P.nubOver ?? [];
  if (!over.includes('L')) drawNub('L');
  if (!over.includes('R')) drawNub('R');

  // eye bulges sit behind the body's top edge
  const eyeX = side ? [fx - 46, fx + 50] : [-50, 50];
  const eyeR = side ? [34, 38] : [38, 38];
  for (let i = 0; i < 2; i++) {
    paint(c, () => circ(c, eyeX[i], -170, eyeR[i]), pal, { hl: [eyeX[i] - 14, -192, 26], sx: 5, sy: 5 });
  }

  // body
  const bodyPath = () => rrect(c, -bw, -170, bw * 2, 134, 20);
  paint(c, bodyPath, pal, { hl: [-bw * 0.45 + fx, -150, 90], sx: 10, sy: 12 });
  // marks on the skin (from the rig)
  c.save();
  c.globalAlpha *= 0.7;
  if (back) {
    // a few darker spots on the back
    c.fillStyle = hexA(pal.sh, 0.6);
    ell(c, -40, -120, 16, 10, 0.3);
    c.fill();
    ell(c, 30, -95, 12, 8, -0.2);
    c.fill();
    ell(c, 58, -140, 9, 6, 0);
    c.fill();
  } else {
    line(c, [60 + fx * 0.3, -60, 78 + fx * 0.3, -74], pal.mark, 3);
    line(c, [70 + fx * 0.3, -52, 88 + fx * 0.3, -66], pal.mark, 3);
    line(c, [-86 + fx * 0.5, -58, -74 + fx * 0.5, -68], pal.mark, 3);
  }
  c.restore();

  if (!back) face(c, P, pal, eyeX, side, fx);

  if (P.mid) P.mid(c, J);
  if (over.includes('L')) drawNub('L');
  if (over.includes('R')) drawNub('R');

  hat(c, P, pal, fx, back, side);

  if (P.over) P.over(c, J);
  c.restore();
  c.restore();
  return J;
}

function face(c, P, pal, eyeX, side, fx) {
  const eyes = P.eyes ?? 'open';
  const look = P.look ?? [0, 0];
  const er = side ? [24, 27] : [27, 27];
  // eye whites
  if (eyes !== 'closed' && eyes !== 'happy' && eyes !== 'blink') {
    for (let i = 0; i < 2; i++) {
      const x = eyeX[i];
      paint(c, () => circ(c, x, -176, er[i]), { base: '#fbf8f0', sh: '#ddd5c4', lt: '#ffffff' }, { lw: 4, sx: 3, sy: 4 });
      const px = x + look[0] + (side ? 5 : 0);
      const py = -176 + look[1];
      c.fillStyle = INK;
      if (eyes === 'wow') {
        circ(c, px, py, 8);
        c.fill();
      } else if (eyes === 'dizzy') {
        c.beginPath();
        for (let a = 0; a < 12; a += 0.25) {
          const r = 2 + a * 1.6;
          const xx = x + Math.cos(a + i) * r;
          const yy = -176 + Math.sin(a + i) * r;
          if (a === 0) c.moveTo(xx, yy);
          else c.lineTo(xx, yy);
        }
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.stroke();
      } else if (eyes === 'x') {
        line(c, [x - 11, -187, x + 11, -165], INK, 5);
        line(c, [x + 11, -187, x - 11, -165], INK, 5);
      } else {
        rrect(c, px - 6, py - 13.5, 12, 27, 6);
        c.fill();
        // a catch-light
        c.fillStyle = 'rgba(255,255,255,0.9)';
        circ(c, px - 1.5, py - 7, 2.6);
        c.fill();
        c.fillStyle = INK;
      }
      if (eyes === 'half' || eyes === 'squint' || (eyes === 'aim' && i === 0) || eyes === 'angry') {
        // a lid comes down over the top of the eye
        c.save();
        circ(c, x, -176, er[i] - 1);
        c.clip();
        const lidY = eyes === 'half' ? -178 : eyes === 'angry' ? -182 : -174;
        c.fillStyle = pal.base;
        c.beginPath();
        if (eyes === 'angry') {
          const s = i === 0 ? 1 : -1;
          c.moveTo(x - 40, lidY - 10 * s);
          c.lineTo(x + 40, lidY + 10 * s);
          c.lineTo(x + 40, -220);
          c.lineTo(x - 40, -220);
        } else {
          c.rect(x - 40, -220, 80, 220 + lidY);
        }
        c.fill();
        c.restore();
        c.beginPath();
        if (eyes === 'angry') {
          const s = i === 0 ? 1 : -1;
          c.moveTo(x - 24, lidY - 7 * s);
          c.lineTo(x + 24, lidY + 7 * s);
        } else {
          c.moveTo(x - er[i] + 2, lidY);
          c.lineTo(x + er[i] - 2, lidY);
        }
        c.strokeStyle = INK;
        c.lineWidth = 5;
        c.stroke();
      }
    }
  } else {
    for (let i = 0; i < 2; i++) {
      const x = eyeX[i];
      if (eyes === 'happy') quad(c, x - 19, -168, x, -196, x + 19, -168, INK, 6);
      else quad(c, x - 18, -176, x, -162, x + 18, -176, INK, 6);
    }
  }

  // cheeks
  const ck = side ? [fx - 62, fx + 70] : [-72, 72];
  c.fillStyle = 'rgba(240,154,138,0.85)';
  ell(c, ck[0], -96, side ? 10 : 13, 7);
  c.fill();
  ell(c, ck[1], -96, 13, 7);
  c.fill();

  if (pal.beard) {
    const k = side ? 0.9 : 1;
    c.save();
    c.translate(fx, 0);
    c.scale(k, 1);
    paint(
      c,
      () => {
        c.beginPath();
        c.moveTo(-90, -118);
        c.quadraticCurveTo(-94, -44, 0, -34);
        c.quadraticCurveTo(94, -44, 90, -118);
        c.quadraticCurveTo(64, -84, 0, -78);
        c.quadraticCurveTo(-64, -84, -90, -118);
        c.closePath();
      },
      { base: '#3b2a22', sh: '#2c1f19', lt: '#6a4c3c' },
      { hl: [-30, -70, 40], sx: 4, sy: 5 }
    );
    quad(c, -50, -60, 0, -46, 50, -60, '#5a4034', 4);
    c.restore();
  }

  mouth(c, P.mouth ?? 'smile', fx, side ? 0.88 : 1);
}

function mouth(c, m, fx, k) {
  c.save();
  c.translate(fx, 0);
  c.scale(k, 1);
  if (m === 'smile') quad(c, -46, -104, 0, -72, 46, -104, INK, 6);
  else if (m === 'small') quad(c, -22, -100, 0, -88, 22, -100, INK, 6);
  else if (m === 'flat') line(c, [-30, -96, 30, -96], INK, 6);
  else if (m === 'worry') quad(c, -30, -90, 0, -104, 30, -90, INK, 6);
  else if (m === 'wide' || m === 'shout') {
    const deep = m === 'shout' ? -40 : -50;
    c.beginPath();
    c.moveTo(-46, -106);
    c.quadraticCurveTo(0, deep, 46, -106);
    c.closePath();
    c.fillStyle = '#c8413a';
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = '#e8786e';
    ell(c, 0, -66, 20, 10);
    c.fill();
    c.restore();
    c.beginPath();
    c.moveTo(-46, -106);
    c.quadraticCurveTo(0, deep, 46, -106);
    c.closePath();
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.lineJoin = 'round';
    c.stroke();
  } else if (m === 'o') {
    ell(c, 0, -92, 13, 16);
    c.fillStyle = '#c8413a';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 5;
    c.stroke();
  } else if (m === 'grit') {
    rrect(c, -34, -106, 68, 22, 9);
    c.fillStyle = '#fbf8f0';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 5;
    c.stroke();
    line(c, [-34, -95, 34, -95], INK, 3);
    for (const x of [-17, 0, 17]) line(c, [x, -106, x, -84], INK, 3);
  }
  c.restore();
}

function hat(c, P, pal, fx, back, side) {
  const h = P.hat ?? {};
  if (P.noHat) return;
  c.save();
  c.translate(h.dx ?? 0, h.dy ?? 0);
  c.rotate(rad(h.rot ?? 0));
  if (pal.hat === 'beret') {
    // tilted over the left eye
    // in 3/4 the beret sits down on the far eye bulge instead of floating between the two
    const bx = back ? 52 : side ? -20 : -52;
    c.save();
    c.translate(bx, side ? -204 : -214);
    c.rotate(rad(back ? 14 : -14));
    const navy = { base: '#2f3552', sh: '#1d2138', lt: '#5a6496' };
    paint(c, () => circ(c, 0, -18, 6.5), navy, { lw: 3.5, sx: 2, sy: 2 });
    paint(c, () => ell(c, 0, 0, 42.5, 14.7), navy, { lw: 4, hl: [-14, -6, 20], sx: 4, sy: 4 });
    quad(c, -30, -4, -8, -12, 18, -10, '#4a5280', 3);
    c.restore();
  } else if (pal.hat === 'peci') {
    const px = fx * 0.8;
    c.save();
    c.translate(px, 0);
    paint(
      c,
      () => {
        c.beginPath();
        c.moveTo(-62, -204);
        c.lineTo(-50, -246);
        c.quadraticCurveTo(0, -256, 50, -246);
        c.lineTo(62, -204);
        c.quadraticCurveTo(0, -192, -62, -204);
        c.closePath();
      },
      { base: '#2a2f36', sh: '#1a1d22', lt: '#56606c' },
      { hl: [-24, -238, 30], sx: 6, sy: 4 }
    );
    if (!back) quad(c, -58, -214, 0, -202, 58, -214, '#4a5560', 4);
    c.restore();
  }
  c.restore();
}

// --- props --------------------------------------------------------------------------------------------------------
const WOOD = { base: '#9a6232', sh: '#6a3f1c', lt: '#c88a50' };
const STEEL = { base: '#c9ced6', sh: '#8a909c', lt: '#ffffff' };
const BRASS = { base: '#d9a441', sh: '#9c6d1c', lt: '#ffe08a' };

function flame(c, x, y, s = 1, ang = 0, seed = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.scale(s, s);
  const w = 1 + 0.12 * Math.sin(seed * 2.3);
  c.beginPath();
  c.moveTo(0, 10);
  c.quadraticCurveTo(-13 * w, 2, -6, -12);
  c.quadraticCurveTo(-2, -24, 2, -34 * w);
  c.quadraticCurveTo(10, -18, 12, -4);
  c.quadraticCurveTo(12, 10, 0, 10);
  c.closePath();
  const g = c.createLinearGradient(0, 10, 0, -34);
  g.addColorStop(0, '#e8481c');
  g.addColorStop(0.5, '#ff9a2a');
  g.addColorStop(1, '#ffe27a');
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = '#8a2a10';
  c.lineWidth = 2.5;
  c.stroke();
  c.fillStyle = '#fff3b0';
  ell(c, 1, -2, 4, 7);
  c.fill();
  c.restore();
}

/** A bow held at (gx, gy), drawn to pull 0..1 with the string hand at (hx, hy). ang tilts the bow. */
function bow(c, gx, gy, ang, hx, hy, opts = {}) {
  c.save();
  c.translate(gx, gy);
  c.rotate(ang);
  const L = 100;
  const bend = 34;
  const tipT = [6, -L];
  const tipB = [6, L];
  // string first (behind the wood), through the hand point given in world coords
  c.restore();
  const tr = (p) => {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    return [gx + p[0] * ca - p[1] * sa, gy + p[0] * sa + p[1] * ca];
  };
  const T = tr(tipT);
  const Bt = tr(tipB);
  c.beginPath();
  c.moveTo(T[0], T[1]);
  if (hx != null) c.lineTo(hx, hy);
  c.lineTo(Bt[0], Bt[1]);
  c.strokeStyle = '#f3ead2';
  c.lineWidth = 2.6;
  c.stroke();
  if (opts.twang) {
    c.globalAlpha *= 0.45;
    for (const o of [-7, 7]) {
      c.beginPath();
      c.moveTo(T[0], T[1]);
      c.quadraticCurveTo(lerp(T[0], Bt[0], 0.5) + o, lerp(T[1], Bt[1], 0.5), Bt[0], Bt[1]);
      c.stroke();
    }
    c.globalAlpha /= 0.45;
  }
  c.save();
  c.translate(gx, gy);
  c.rotate(ang);
  const limb = () => {
    c.beginPath();
    c.moveTo(tipT[0], tipT[1]);
    c.quadraticCurveTo(bend + 14, -L * 0.55, 10, -10);
    c.lineTo(10, 10);
    c.quadraticCurveTo(bend + 14, L * 0.55, tipB[0], tipB[1]);
    c.lineTo(tipB[0] - 2, tipB[1] - 6);
    c.quadraticCurveTo(bend + 4, L * 0.5, 0, 10);
    c.lineTo(0, -10);
    c.quadraticCurveTo(bend + 4, -L * 0.5, tipT[0] - 2, tipT[1] + 6);
    c.closePath();
  };
  paint(c, limb, WOOD, { lw: 4, sx: 2, sy: 2 });
  // leather grip
  paint(c, () => rrect(c, -2, -16, 14, 32, 4), { base: '#6b3a22', sh: '#4a2614', lt: '#9a5a38' }, { lw: 3.5, sx: 2, sy: 2 });
  c.restore();
}

function arrow(c, x0, y0, x1, y1, seed = 0) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  c.save();
  c.translate(x0, y0);
  c.rotate(a);
  const len = Math.hypot(x1 - x0, y1 - y0);
  // fletching
  c.fillStyle = '#e7dcc4';
  c.strokeStyle = INK;
  c.lineWidth = 2.5;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(2, 0);
    c.lineTo(-6, s * 9);
    c.lineTo(20, s * 2);
    c.closePath();
    c.fillStyle = '#c0392b';
    c.fill();
    c.stroke();
  }
  // shaft
  rrect(c, 0, -2.6, len, 5.2, 2.6);
  c.fillStyle = '#b07a42';
  c.fill();
  c.lineWidth = 2.5;
  c.stroke();
  // rag head with the flame
  c.fillStyle = '#efe3c6';
  rrect(c, len - 4, -5, 14, 10, 4);
  c.fill();
  c.stroke();
  c.restore();
  flame(c, x1 + Math.cos(a) * 8, y1 + Math.sin(a) * 8, 0.8, a + Math.PI / 2, seed);
}

function quiver(c, x, y, ang = -0.35) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  // feathers sticking out
  for (let i = 0; i < 3; i++) {
    const ox = -12 + i * 12;
    line(c, [ox, -50, ox, -78 - i * 4], '#b07a42', 4);
    c.fillStyle = '#c0392b';
    c.strokeStyle = INK;
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(ox, -76 - i * 4);
    c.lineTo(ox - 7, -92 - i * 4);
    c.lineTo(ox + 7, -92 - i * 4);
    c.closePath();
    c.fill();
    c.stroke();
  }
  paint(c, () => rrect(c, -22, -56, 44, 96, 10), { base: '#8a4a28', sh: '#5e2e16', lt: '#b8744a' }, { lw: 4, hl: [-10, -40, 24] });
  line(c, [-22, -40, 22, -40], '#d9a441', 4);
  line(c, [-22, 20, 22, 20], '#d9a441', 4);
  c.restore();
}

/** Round shield with the flame mark, centred at (x, y). face: front (painted face) or back (wooden back). */
function shield(c, x, y, r = 52, tilt = 0, faceSide = 'front', squash = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(squash, 1);
  if (faceSide === 'back') {
    paint(c, () => circ(c, 0, 0, r), WOOD, { hl: [-r * 0.4, -r * 0.4, r * 0.7], sx: 6, sy: 6 });
    line(c, [-r * 0.85, -r * 0.3, r * 0.85, -r * 0.3], '#6a3f1c', 4);
    line(c, [-r * 0.85, r * 0.3, r * 0.85, r * 0.3], '#6a3f1c', 4);
    paint(c, () => rrect(c, -8, -r * 0.5, 16, r, 5), { base: '#5a3420', sh: '#3a2010', lt: '#8a5a38' }, { lw: 3.5 });
    c.restore();
    return;
  }
  paint(c, () => circ(c, 0, 0, r), { base: '#a0612c', sh: '#6e3c16', lt: '#d49052' }, { hl: [-r * 0.4, -r * 0.45, r * 0.6], sx: 6, sy: 6 });
  paint(c, () => circ(c, 0, 0, r * 0.78), { base: '#a83a22', sh: '#741f10', lt: '#d8624a' }, { hl: [-r * 0.3, -r * 0.35, r * 0.6], sx: 5, sy: 5, lw: 4 });
  // studs
  c.fillStyle = '#e8c070';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    circ(c, Math.cos(a) * r * 0.89, Math.sin(a) * r * 0.89, 3.2);
    c.fill();
  }
  flame(c, 0, r * 0.25, r / 40, 0, 1);
  c.restore();
}

function sword(c, x, y, ang, len = 92) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  // ang 0 = blade pointing up
  paint(
    c,
    () => {
      c.beginPath();
      c.moveTo(-8, -10);
      c.lineTo(-8, -len + 14);
      c.lineTo(0, -len);
      c.lineTo(8, -len + 14);
      c.lineTo(8, -10);
      c.closePath();
    },
    STEEL,
    { lw: 4, hl: [-4, -len * 0.6, 16], sx: 3, sy: 0 }
  );
  line(c, [0, -14, 0, -len + 18], '#9aa0ac', 2.5);
  paint(c, () => rrect(c, -20, -14, 40, 9, 4), BRASS, { lw: 3.5, sx: 2, sy: 2 });
  paint(c, () => rrect(c, -5, -6, 10, 26, 4), { base: '#5a3420', sh: '#3a2010', lt: '#8a5a38' }, { lw: 3.5, sx: 2, sy: 2 });
  paint(c, () => circ(c, 0, 24, 6), BRASS, { lw: 3, sx: 1, sy: 1 });
  c.restore();
}

function swoosh(c, cx, cy, r, a0, a1, w = 26, col = '255,236,190') {
  c.save();
  const n = 18;
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    c.beginPath();
    c.arc(cx, cy, r, lerp(a0, a1, t0), lerp(a0, a1, t1), a1 < a0);
    c.strokeStyle = `rgba(${col},${0.08 + 0.6 * t1})`;
    c.lineWidth = w * (0.3 + 0.7 * t1);
    c.lineCap = 'round';
    c.stroke();
  }
  c.restore();
}

function lantern(c, x, y, sw = 0, lit = 1) {
  // hangs from the hand at (x, y), swinging by sw radians
  c.save();
  c.translate(x, y);
  c.rotate(sw);
  c.scale(1.45, 1.45);
  line(c, [0, 0, 0, 14], INK, 4);
  c.beginPath();
  c.arc(0, 18, 9, Math.PI, 0);
  c.strokeStyle = INK;
  c.lineWidth = 4;
  c.stroke();
  paint(c, () => rrect(c, -18, 22, 36, 9, 3), { base: '#3a3a40', sh: '#222226', lt: '#6a6a74' }, { lw: 3.5, sx: 1, sy: 1 });
  // glass
  const glass = () => rrect(c, -15, 30, 30, 36, 5);
  glass();
  const g = c.createRadialGradient(0, 50, 2, 0, 48, 24);
  g.addColorStop(0, lit ? '#fffbe0' : '#6a5a40');
  g.addColorStop(0.45, lit ? '#ffd45a' : '#4a3e2c');
  g.addColorStop(1, lit ? '#f08a20' : '#2a241c');
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 4;
  c.stroke();
  line(c, [0, 30, 0, 66], '#3a3a40', 3);
  if (lit) flame(c, 0, 58, 0.45, 0, 2);
  paint(c, () => rrect(c, -18, 64, 36, 9, 3), { base: '#3a3a40', sh: '#222226', lt: '#6a6a74' }, { lw: 3.5, sx: 1, sy: 1 });
  c.restore();
}

function pitchfork(c, x, y, ang, len = 330, grip = 0.32) {
  // held at (x, y), ang 0 = tines up; grip is where along the shaft (from the bottom) the hand is
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  const bot = len * grip;
  const top = -len * (1 - grip);
  paint(c, () => rrect(c, -6, top + 40, 12, bot - top - 40, 5), WOOD, { lw: 4, sx: 2, sy: 0 });
  // the head
  const iron = { base: '#6c6f78', sh: '#44464e', lt: '#a4a8b4' };
  paint(c, () => rrect(c, -26, top + 34, 52, 10, 4), iron, { lw: 3.5, sx: 1, sy: 2 });
  for (const ox of [-22, 0, 22]) {
    paint(
      c,
      () => {
        c.beginPath();
        c.moveTo(ox - 4, top + 36);
        c.lineTo(ox - 3.5, top + 6);
        c.lineTo(ox, top - 2);
        c.lineTo(ox + 3.5, top + 6);
        c.lineTo(ox + 4, top + 36);
        c.closePath();
      },
      iron,
      { lw: 3, sx: 1, sy: 0 }
    );
  }
  c.restore();
}

function stars(c, x, y, ph, n = 4) {
  for (let i = 0; i < n; i++) {
    const a = ph + (i / n) * Math.PI * 2;
    const sx = x + Math.cos(a) * 62;
    const sy = y + Math.sin(a) * 16;
    c.save();
    c.translate(sx, sy);
    c.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 4.5 : 11;
      const aa = (k / 10) * Math.PI * 2 - Math.PI / 2;
      c.lineTo(Math.cos(aa) * r, Math.sin(aa) * r);
    }
    c.closePath();
    c.fillStyle = '#ffd43a';
    c.fill();
    c.strokeStyle = '#8a5a10';
    c.lineWidth = 2.5;
    c.stroke();
    c.restore();
  }
}

function puff(c, x, y, s, a) {
  c.save();
  c.globalAlpha *= a;
  c.strokeStyle = '#d8d0c0';
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x, y);
  c.bezierCurveTo(x - 14 * s, y - 20 * s, x + 14 * s, y - 34 * s, x, y - 54 * s);
  c.stroke();
  c.restore();
}

/** Paper grain over whatever is already drawn (only where there is paint). */
function grain(c, w, h, seed) {
  const img = c.getImageData(0, 0, w, h);
  const d = img.data;
  let s = seed * 9301 + 49297;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const n = ((s >> 8) & 255) / 255 - 0.5;
    const k = 1 + n * 0.09;
    d[i] = Math.min(255, d[i] * k);
    d[i + 1] = Math.min(255, d[i + 1] * k);
    d[i + 2] = Math.min(255, d[i + 2] * k);
  }
  c.putImageData(img, 0, 0);
}

window.KODOK = { drawFrog, paint, bow, arrow, quiver, shield, sword, swoosh, lantern, pitchfork, stars, puff, flame, grain, line, quad, rad, lerp, INK };
