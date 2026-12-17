// Deny Everything: The Cat on the Keyboard
// ----------------------------------------
// One frame, caught in the act: a huge blue-grey cat is sprawled across an
// oversized keyboard at night, one paw still buried in the keys, the other
// raised in a shrug, tail pressing the spacebar, a loose keycap stuck to
// its forehead and a crooked halo floating overhead. Behind it, the monitor
// glows mint with the gibberish it has just typed. The face stares straight
// at the viewer: wide innocent eyes, raised brows, tiny "o" mouth.
// It was definitely not the cat.
//
// Flat editorial cartoon, limited palette (indigo / mint / cream / grey /
// yellow / pink), thick dark outlines, big silhouettes that read at
// thumbnail size. Rendered procedurally: Node built-ins only, own PNG
// encoder, 2x supersampling, fully deterministic.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
const SS = 2;
const SW = W * SS;
const SH = H * SS;
const pixels = new Uint8Array(SW * SH * 4);

// ------------------------------------------------------------------ colour
const INK = [20, 18, 43, 255];
const WALL_TOP = [36, 32, 82, 255];
const WALL_BOT = [14, 16, 42, 255];
const DESK = [25, 23, 60, 255];
const TEAL = [16, 92, 96, 255];
const MINT = [172, 255, 224, 255];
const MINT_DEEP = [64, 214, 186, 255];
const SCREEN_INK = [18, 74, 84, 255];
const CREAM = [255, 240, 205, 255];
const KEY_GREY = [198, 207, 226, 255];
const BOARD = [54, 60, 108, 255];
const BOARD_IN = [40, 44, 90, 255];
const FUR = [141, 157, 186, 255];
const FUR_DARK = [84, 100, 140, 255];
const FUR_LIGHT = [176, 190, 214, 255];
const BELLY = [234, 240, 250, 255];
const YELLOW = [255, 209, 63, 255];
const PINK = [255, 143, 171, 255];
const PINK_DEEP = [232, 96, 138, 255];
const WHITE = [255, 255, 255, 255];

// -------------------------------------------------------------- raster core
function blend(sx, sy, c) {
  if (sx < 0 || sy < 0 || sx >= SW || sy >= SH) return;
  const i = (sy * SW + sx) * 4;
  const a = c[3] / 255;
  if (a >= 1) {
    pixels[i] = c[0]; pixels[i + 1] = c[1]; pixels[i + 2] = c[2];
  } else if (a > 0) {
    pixels[i] = Math.round(c[0] * a + pixels[i] * (1 - a));
    pixels[i + 1] = Math.round(c[1] * a + pixels[i + 1] * (1 - a));
    pixels[i + 2] = Math.round(c[2] * a + pixels[i + 2] * (1 - a));
  }
  pixels[i + 3] = 255;
}

function paint(x0, y0, x1, y1, shade) {
  const sx0 = Math.max(0, Math.floor(x0 * SS));
  const sy0 = Math.max(0, Math.floor(y0 * SS));
  const sx1 = Math.min(SW - 1, Math.ceil(x1 * SS));
  const sy1 = Math.min(SH - 1, Math.ceil(y1 * SS));
  for (let sy = sy0; sy <= sy1; sy++) {
    const y = (sy + 0.5) / SS;
    for (let sx = sx0; sx <= sx1; sx++) {
      const c = shade((sx + 0.5) / SS, y);
      if (c) blend(sx, sy, c);
    }
  }
}

// Fill where sdf <= 0; the band within outlineW of the edge becomes ink.
function shape(x0, y0, x1, y1, sdf, colour, outlineW = 0) {
  paint(x0, y0, x1, y1, (x, y) => {
    const d = sdf(x, y);
    if (d > 0) return null;
    return outlineW > 0 && d > -outlineW ? INK : colour;
  });
}

function local(x, y, cx, cy, deg) {
  const t = (deg * Math.PI) / 180;
  const dx = x - cx, dy = y - cy;
  return [dx * Math.cos(t) + dy * Math.sin(t),
          -dx * Math.sin(t) + dy * Math.cos(t)];
}

function ellipse(cx, cy, rx, ry, deg, colour, outlineW = 0) {
  const r = Math.max(rx, ry) + 5;
  shape(cx - r, cy - r, cx + r, cy + r, (x, y) => {
    const [lx, ly] = local(x, y, cx, cy, deg);
    return (Math.hypot(lx / rx, ly / ry) - 1) * Math.min(rx, ry);
  }, colour, outlineW);
}
const disc = (cx, cy, r, colour, outlineW = 0) =>
  ellipse(cx, cy, r, r, 0, colour, outlineW);

function rrect(cx, cy, w, h, rad, deg, colour, outlineW = 0) {
  const r = Math.hypot(w, h) / 2 + 5;
  shape(cx - r, cy - r, cx + r, cy + r, (x, y) => {
    const [lx, ly] = local(x, y, cx, cy, deg);
    const qx = Math.abs(lx) - (w / 2 - rad);
    const qy = Math.abs(ly) - (h / 2 - rad);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
      Math.min(Math.max(qx, qy), 0) - rad;
  }, colour, outlineW);
}

function segDist(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1,
    ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}

function stroke(x1, y1, x2, y2, width, colour, outlineW = 0) {
  const pad = width / 2 + 5;
  const box = [Math.min(x1, x2) - pad, Math.min(y1, y2) - pad,
               Math.max(x1, x2) + pad, Math.max(y1, y2) + pad];
  if (outlineW > 0) {
    shape(...box, (x, y) => segDist(x, y, x1, y1, x2, y2) - width / 2, INK);
    const inner = Math.max(1, width - outlineW * 2);
    shape(...box, (x, y) => segDist(x, y, x1, y1, x2, y2) - inner / 2, colour);
  } else {
    shape(...box, (x, y) => segDist(x, y, x1, y1, x2, y2) - width / 2, colour);
  }
}

function path(points, width, colour, outlineW = 0) {
  for (let i = 0; i < points.length - 1; i++) {
    stroke(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1],
           width, colour, outlineW);
  }
}

function polygon(points, colour, outlineW = 0) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  shape(Math.min(...xs) - 5, Math.min(...ys) - 5,
        Math.max(...xs) + 5, Math.max(...ys) + 5, (x, y) => {
    let inside = false;
    let edge = Infinity;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if ((yi > y) !== (yj > y) &&
          x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      edge = Math.min(edge, segDist(x, y, xi, yi, xj, yj));
    }
    return inside ? -edge : edge;
  }, colour, outlineW);
}

// Elliptical ring segment; angles in degrees in the ellipse frame
// (0 = right, 90 = bottom, 180 = left, 270 = top).
function ring(cx, cy, rx, ry, deg, width, colour, a0 = 0, a1 = 360) {
  const r = Math.max(rx, ry) + width + 5;
  shape(cx - r, cy - r, cx + r, cy + r, (x, y) => {
    const [lx, ly] = local(x, y, cx, cy, deg);
    let ang = (Math.atan2(ly / ry, lx / rx) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    if (a1 - a0 < 360 && (ang < a0 || ang > a1)) return 1;
    return Math.abs(Math.hypot(lx / rx, ly / ry) - 1) * Math.min(rx, ry) -
      width / 2;
  }, colour);
}

// --------------------------------------------------------------- pixel font
// Hand-made 5x7 glyphs for the on-screen gibberish and keycap letters.
const GLYPHS = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "01010", "00100", "00100", "00100", "01010", "10001"],
  Y: ["10001", "01010", "00100", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  ";": ["00000", "00100", "00100", "00000", "00100", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function pixelText(text, x, y, scale, colour) {
  let cx = x;
  for (const ch of text.toUpperCase()) {
    const glyph = GLYPHS[ch] || GLYPHS[" "];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === "1") {
          rrect(cx + (col + 0.5) * scale, y + (row + 0.5) * scale,
                scale, scale, scale * 0.22, 0, colour);
        }
      }
    }
    cx += 6 * scale;
  }
}

// One loose / flying keycap with a letter on it.
function keycap(cx, cy, size, deg, colour, letter) {
  rrect(cx, cy + size * 0.14, size, size * 0.82, size * 0.2, deg, FUR_DARK, 7);
  rrect(cx, cy, size, size * 0.82, size * 0.2, deg, colour, 7);
  const s = size / 13;
  pixelText(letter, cx - 2.5 * s, cy - 3.5 * s, s, INK);
}

// ==================================================================== scene
// Night wall, seeded dust stars, desk plane.
let seed = 20261217;
const rand = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
paint(0, 0, W, H, (x, y) => {
  const t = Math.min(1, y / H);
  return [0, 1, 2].map((i) =>
    Math.round(WALL_TOP[i] + (WALL_BOT[i] - WALL_TOP[i]) * t)).concat(255);
});
for (let i = 0; i < 80; i++) {
  disc(rand() * W, rand() * 660, 1.5 + rand() * 3,
       [190, 212, 255, 60 + Math.floor(rand() * 100)]);
}
polygon([[-20, 778], [1044, 706], [1044, 1044], [-20, 1044]], DESK);
stroke(-20, 778, 1044, 706, 7, [54, 50, 114, 255]);

// Monitor glow washing over the desk and toward the cat's face.
ellipse(300, 330, 400, 310, -8, [120, 255, 215, 42]);
polygon([[500, 170], [790, 310], [740, 580], [500, 510]], [140, 255, 220, 30]);

// ------------------------------------------------- monitor (back-left)
polygon([[248, 528], [348, 528], [386, 650], [212, 650]], TEAL, 8);
rrect(298, 656, 248, 34, 16, 0, TEAL, 8);
rrect(298, 322, 520, 440, 34, -2, TEAL, 10);
rrect(298, 314, 456, 366, 22, -2, MINT, 7);
rrect(298, 314, 456, 366, 22, -2, [255, 255, 255, 34]);
for (let i = 0; i < 9; i++) {
  stroke(92, 172 + i * 40, 504, 156 + i * 40, 5, [90, 230, 200, 55]);
}
disc(116, 164, 11, PINK, 5);
disc(150, 162, 11, YELLOW, 5);
disc(184, 160, 11, MINT_DEEP, 5);
// The evidence: huge gibberish, legible even as a thumbnail.
pixelText("ASDFJKL;", 100, 200, 7, INK);
pixelText("ZZZZXXXX", 100, 276, 7, SCREEN_INK);
pixelText("MEOWMEOW", 100, 352, 7, INK);
pixelText("PPPP!!!!", 100, 428, 7, SCREEN_INK);
rrect(450, 456, 30, 50, 5, 0, INK); // cursor block
// Paw print smudged on the glass.
ellipse(468, 236, 26, 20, -18, [22, 110, 110, 150]);
for (const [px, py] of [[436, 210], [460, 200], [486, 204], [504, 220]]) {
  ellipse(px, py, 11, 14, 0, [22, 110, 110, 150]);
}

// ------------------------------------------- oversized keyboard (front)
// Tilted diagonally across the foreground; the cat is sitting on it.
const KB = { cx: 512, cy: 868, deg: -5 };
const kbPoint = (lx, ly) => {
  const t = (KB.deg * Math.PI) / 180;
  return [KB.cx + lx * Math.cos(t) - ly * Math.sin(t),
          KB.cy + lx * Math.sin(t) + ly * Math.cos(t)];
};
ellipse(512, 986, 500, 62, -3, [8, 8, 26, 110]); // contact shadow
rrect(KB.cx, KB.cy + 16, 1036, 312, 44, KB.deg, INK);
rrect(KB.cx, KB.cy, 1036, 312, 44, KB.deg, BOARD, 10);
rrect(KB.cx, KB.cy - 4, 986, 268, 34, KB.deg, BOARD_IN, 6);

const KEY_LETTERS = "QWERTYUIOPASDFGHJKLZXCVBNM";
let letterIndex = 0;
const missing = new Set(["-330,-98", "220,-98", "-110,30", "330,30"]);
for (const ly of [-98, -34, 30]) {
  for (let lx = -440; lx <= 440; lx += 110) {
    const [x, y] = kbPoint(lx, ly);
    if (missing.has(lx + "," + ly)) {
      // empty socket where a keycap has been launched
      rrect(x, y, 92, 54, 14, KB.deg, [26, 28, 66, 255], 6);
      continue;
    }
    const accent = (lx + ly) % 330 === 0;
    const colour = accent ? YELLOW : ((lx / 110 + ly) % 2 === 0 ? CREAM : KEY_GREY);
    rrect(x, y + 7, 92, 54, 14, KB.deg, FUR_DARK, 6);
    rrect(x, y, 92, 54, 14, KB.deg, colour, 6);
    const letter = KEY_LETTERS[letterIndex++ % KEY_LETTERS.length];
    if (GLYPHS[letter]) pixelText(letter, x - 7.5, y - 10.5, 3, INK);
  }
}
// Bottom row: a few keys, then the long spacebar the tail is pressing.
for (const lx of [-440, -330, -220]) {
  const [x, y] = kbPoint(lx, 96);
  rrect(x, y + 7, 92, 54, 14, KB.deg, FUR_DARK, 6);
  rrect(x, y, 92, 54, 14, KB.deg, KEY_GREY, 6);
}
{
  const [x, y] = kbPoint(175, 102); // spacebar, sunk under the tail
  rrect(x, y + 8, 560, 56, 20, KB.deg, FUR_DARK, 7);
  rrect(x, y, 560, 56, 20, KB.deg, CREAM, 7);
  stroke(x - 210, y - 18, x + 210, y - 54, 9, PINK);
}

// Mouse trapped under the cat's belly, cord looping away.
ring(352, 828, 74, 44, -14, 8, INK);
ring(352, 828, 74, 44, -14, 4, MINT_DEEP);
ellipse(438, 792, 82, 52, -16, KEY_GREY, 9);
ellipse(414, 778, 40, 34, -16, CREAM, 7);
stroke(404, 756, 428, 792, 10, PINK_DEEP, 4);

// ------------------------------------------------------------------- cat
// Body sprawled centre-right, swallowing most of the keyboard.
ellipse(700, 664, 262, 248, -4, FUR, 11);
ellipse(700, 700, 158, 172, 0, BELLY, 0);
// flank stripes
for (const [x1, y1, x2, y2] of [
  [478, 596, 540, 622], [472, 664, 538, 682], [924, 590, 862, 620],
  [932, 662, 866, 680],
]) stroke(x1, y1, x2, y2, 17, FUR_DARK);
// hind paw flopped over the front edge of the board
ellipse(884, 856, 96, 54, 14, FUR, 10);
for (const dx of [-38, 0, 38]) {
  stroke(884 + dx, 824, 892 + dx, 862, 8, INK);
}

// Ears, pinned slightly back in alarm, then the huge head.
polygon([[528, 292], [556, 128], [656, 202]], FUR, 11);
polygon([[752, 196], [862, 120], [884, 290]], FUR, 11);
polygon([[562, 258], [580, 166], [632, 214]], PINK, 7);
polygon([[784, 210], [840, 160], [850, 256]], PINK, 7);
ellipse(702, 362, 212, 202, 0, FUR, 11);
// screen light catching the left side of the face
ellipse(566, 372, 92, 158, 12, [150, 255, 222, 66]);
// forehead + cheek stripes
stroke(700, 178, 700, 226, 15, FUR_DARK);
stroke(748, 188, 740, 232, 15, FUR_DARK);
stroke(512, 402, 574, 416, 14, FUR_DARK);
stroke(518, 452, 578, 452, 14, FUR_DARK);
stroke(892, 402, 830, 416, 14, FUR_DARK);
stroke(886, 452, 826, 452, 14, FUR_DARK);
// blush
ellipse(566, 478, 44, 26, -10, [255, 143, 171, 120]);
ellipse(838, 478, 44, 26, 10, [255, 143, 171, 120]);

// The denial face: enormous round eyes locked on the viewer.
ellipse(626, 360, 60, 74, 0, WHITE, 9);
ellipse(778, 360, 60, 74, 0, WHITE, 9);
disc(626, 368, 30, INK);
disc(778, 368, 30, INK);
disc(614, 354, 11, WHITE);
disc(766, 354, 11, WHITE);
disc(638, 382, 6, WHITE);
disc(790, 382, 6, WHITE);
// brows hoisted high
ring(626, 292, 56, 34, 0, 11, INK, 185, 355);
ring(778, 292, 56, 34, 0, 11, INK, 185, 355);
// nose and the tiny guilty "o"
polygon([[678, 438], [726, 438], [702, 466]], PINK_DEEP, 7);
ellipse(702, 502, 19, 25, 0, INK, 0);
ellipse(702, 506, 10, 15, 0, PINK_DEEP, 0);
// tense whiskers
for (const [x1, y1, x2, y2] of [
  [600, 452, 472, 430], [598, 482, 478, 488], [606, 510, 500, 542],
  [804, 452, 932, 430], [806, 482, 926, 488], [798, 510, 904, 542],
]) stroke(x1, y1, x2, y2, 7, BELLY);
// one nervous sweat drop
polygon([[918, 300], [944, 356], [892, 356]], MINT_DEEP, 7);
disc(918, 348, 24, MINT_DEEP, 7);
disc(908, 340, 7, WHITE);

// Crooked halo, floating askew: pure innocence, obviously.
ring(702, 100, 152, 39, -9, 30, INK);
ring(702, 100, 152, 39, -9, 19, YELLOW);
ring(702, 92, 152, 39, -9, 6, [255, 240, 170, 255], 190, 340);

// Keycap stuck to the forehead — the twist that gives it away.
keycap(606, 222, 82, -18, CREAM, "Q");
stroke(560, 262, 586, 282, 6, INK);
stroke(648, 258, 636, 284, 6, INK);

// Front paw planted squarely in the keys, still pressing.
stroke(616, 640, 548, 806, 118, FUR, 11);
for (const [lx, ly] of [[-55, 30], [55, 30]]) {
  const [x, y] = kbPoint(lx, ly + 10); // keys squashed flat underneath
  rrect(x, y, 92, 40, 14, KB.deg, YELLOW, 6);
}
ellipse(540, 846, 102, 60, -8, FUR, 11);
ellipse(540, 846, 102, 60, -8, [255, 255, 255, 26]);
for (const dx of [-52, -18, 18, 52]) {
  stroke(540 + dx, 806, 534 + dx, 850, 9, INK);
}
ellipse(540, 884, 46, 20, 0, PINK, 6);

// Other front paw raised, open, in a full "wasn't me" shrug.
stroke(862, 636, 934, 540, 104, FUR, 11);
for (const [tx, ty] of [[906, 438], [952, 420], [992, 448]]) {
  disc(tx, ty, 34, FUR, 9);
}
ellipse(950, 492, 66, 80, 12, FUR, 11);
ellipse(950, 512, 34, 42, 12, PINK, 7);
for (const [tx, ty] of [[908, 452], [952, 436], [990, 460]]) {
  ellipse(tx, ty, 15, 19, 0, PINK, 6);
}

// Tail curling round to hold the spacebar down — second gag.
path([[918, 748], [982, 836], [946, 922], [862, 946], [806, 930]],
     74, FUR, 11);
stroke(962, 806, 928, 838, 16, FUR_DARK);
stroke(952, 886, 912, 900, 16, FUR_DARK);
ellipse(798, 928, 52, 36, -12, FUR_LIGHT, 10);
stroke(772, 908, 788, 944, 9, FUR_DARK);

// Launched keycaps and motion arcs.
keycap(196, 664, 78, -24, CREAM, "Z");
keycap(332, 606, 68, 18, KEY_GREY, "X");
keycap(958, 238, 66, 26, YELLOW, "P");
keycap(120, 888, 84, 12, KEY_GREY, "M");
ring(196, 664, 74, 74, 0, 8, MINT_DEEP, 300, 40);
ring(332, 606, 62, 62, 0, 8, MINT_DEEP, 290, 30);
ring(958, 238, 60, 60, 0, 8, YELLOW, 120, 230);
// impact stars where the paw landed
for (const [sx, sy] of [[408, 788], [676, 780], [452, 724]]) {
  stroke(sx - 22, sy, sx + 22, sy, 9, YELLOW);
  stroke(sx, sy - 22, sx, sy + 22, 9, YELLOW);
  disc(sx, sy, 8, CREAM);
}

// -------------------------------------------------------------- PNG encoder
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function encodePng() {
  const raw = new Uint8Array(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    const row = y * (1 + W * 4);
    raw[row] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = ((y * SS + dy) * SW + x * SS + dx) * 4;
          r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2];
        }
      }
      const o = row + 1 + x * 4;
      raw[o] = Math.round(r / (SS * SS));
      raw[o + 1] = Math.round(g / (SS * SS));
      raw[o + 2] = Math.round(b / (SS * SS));
      raw[o + 3] = 255;
    }
  }
  const ihdr = new Uint8Array(13);
  const hv = new DataView(ihdr.buffer);
  hv.setUint32(0, W);
  hv.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type: RGBA
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ];
  const png = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let off = 0;
  for (const p of parts) { png.set(p, off); off += p.length; }
  return png;
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), encodePng());
