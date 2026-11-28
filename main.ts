// The World — front page for Saturday 28 November 2026.
//
// A tiny, self-contained newspaper renderer. It paints a 1024x1024
// front page into an RGB buffer, encodes the buffer as PNG with
// node:zlib, and writes <output-dir>/entry.png. No network access,
// no randomness, no third-party packages — only the Node standard
// library. Running it twice produces a byte-identical file.
//
// Usage: node main.ts [output-dir]
//   output-dir defaults to $MAKEFUN_OUTPUT_DIR, then to /output.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------- page
const PAGE_W = 1024;
const PAGE_H = 1024;
const MARGIN = 36;
const CONTENT_W = PAGE_W - MARGIN * 2;

// ---------------------------------------------------------------- palette
type RGB = [number, number, number];
const PAPER: RGB = [248, 244, 232];
const INK: RGB = [22, 20, 18];
const GREY: RGB = [105, 98, 88];
const RED: RGB = [150, 26, 22];
const WHITE: RGB = [250, 247, 240];

// ---------------------------------------------------------------- crc32
const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(kind: string, data: Buffer): Buffer {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(kind, "ascii"), data]);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([head, body, tail]);
}

function encodePng(width: number, height: number, rgb: Uint8Array): Buffer {
  const stride = 1 + width * 3;
  const raw = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0; // filter: none
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * stride + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8 bits per channel
  ihdr[9] = 2; // truecolour RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- canvas
class Sheet {
  width: number;
  height: number;
  pixels: Uint8Array;

  constructor(width: number, height: number, background: RGB) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8Array(width * height * 3);
    for (let i = 0; i < width * height; i += 1) {
      this.pixels[i * 3] = background[0];
      this.pixels[i * 3 + 1] = background[1];
      this.pixels[i * 3 + 2] = background[2];
    }
  }

  dot(x: number, y: number, colour: RGB): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const o = (y * this.width + x) * 3;
    this.pixels[o] = colour[0];
    this.pixels[o + 1] = colour[1];
    this.pixels[o + 2] = colour[2];
  }

  rect(x: number, y: number, w: number, h: number, colour: RGB): void {
    for (let yy = y; yy < y + h; yy += 1) {
      for (let xx = x; xx < x + w; xx += 1) this.dot(xx, yy, colour);
    }
  }

  hline(x: number, y: number, w: number, colour: RGB, thick = 1): void {
    this.rect(x, y, w, thick, colour);
  }

  vline(x: number, y: number, h: number, colour: RGB, thick = 1): void {
    this.rect(x, y, thick, h, colour);
  }

  // Bresenham segment, drawn with a square brush of side `thick`.
  line(x0: number, y0: number, x1: number, y1: number, colour: RGB, thick = 1): void {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    const half = Math.floor(thick / 2);
    for (;;) {
      for (let oy = -half; oy < thick - half; oy += 1) {
        for (let ox = -half; ox < thick - half; ox += 1) {
          this.dot(x + ox, y + oy, colour);
        }
      }
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }

  // Outline of a polygon given as [x, y] vertices, closed.
  outline(points: Array<[number, number]>, colour: RGB, thick = 1): void {
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      this.line(a[0], a[1], b[0], b[1], colour, thick);
    }
  }

  // Small filled disc, used for map markers.
  disc(cx: number, cy: number, r: number, colour: RGB): void {
    for (let yy = cy - r; yy <= cy + r; yy += 1) {
      for (let xx = cx - r; xx <= cx + r; xx += 1) {
        const ddx = xx - cx;
        const ddy = yy - cy;
        if (ddx * ddx + ddy * ddy <= r * r) this.dot(xx, yy, colour);
      }
    }
  }

  toPng(): Buffer {
    return encodePng(this.width, this.height, this.pixels);
  }
}

// ---------------------------------------------------------------- single-stroke type
//
// Every glyph lives on a 5-wide by 9-tall grid (x 0..4, y 0..8).
// Capitals run from y=0 to the baseline y=7; lower-case bodies sit
// between y=3 and y=7, ascenders reach y=0, descenders y=8.
// A glyph is a list of strokes separated by ";", each stroke a list
// of "x,y" points joined by straight segments.

const GLYPH_SRC: Record<string, string> = {
  A: "0,7 2,0 4,7;1,4 3,4",
  B: "0,0 0,7;0,0 3,0 4,1 4,3 3,4 0,4;0,4 3,4 4,5 4,6 3,7 0,7",
  C: "4,1 3,0 1,0 0,1 0,6 1,7 3,7 4,6",
  D: "0,0 0,7;0,0 3,0 4,1 4,6 3,7 0,7",
  E: "0,0 0,7;0,0 4,0;0,3 3,3;0,7 4,7",
  F: "0,0 0,7;0,0 4,0;0,3 3,3",
  G: "4,1 3,0 1,0 0,1 0,6 1,7 3,7 4,6 4,4 2,4",
  H: "0,0 0,7;4,0 4,7;0,3 4,3",
  I: "0,0 4,0;2,0 2,7;0,7 4,7",
  J: "1,0 4,0;4,0 4,6 3,7 1,7 0,6",
  K: "0,0 0,7;4,0 0,3 4,7",
  L: "0,0 0,7;0,7 4,7",
  M: "0,7 0,0 2,3 4,0 4,7",
  N: "0,7 0,0 4,7 4,0",
  O: "1,0 3,0 4,1 4,6 3,7 1,7 0,6 0,1 1,0",
  P: "0,0 0,7;0,0 3,0 4,1 4,3 3,4 0,4",
  Q: "1,0 3,0 4,1 4,6 3,7 1,7 0,6 0,1 1,0;2,5 4,7",
  R: "0,0 0,7;0,0 3,0 4,1 4,3 3,4 0,4;2,4 4,7",
  S: "4,1 3,0 1,0 0,1 0,3 1,4 3,4 4,5 4,6 3,7 1,7 0,6",
  T: "0,0 4,0;2,0 2,7",
  U: "0,0 0,6 1,7 3,7 4,6 4,0",
  V: "0,0 2,7 4,0",
  W: "0,0 1,7 2,3 3,7 4,0",
  X: "0,0 4,7;4,0 0,7",
  Y: "0,0 2,3 4,0;2,3 2,7",
  Z: "0,0 4,0 0,7 4,7",
  "0": "1,0 3,0 4,1 4,6 3,7 1,7 0,6 0,1 1,0",
  "1": "1,1 2,0 2,7;0,7 4,7",
  "2": "0,1 1,0 3,0 4,1 4,3 0,7 4,7",
  "3": "0,0 3,0 4,1 4,3 3,4;2,4 3,4 4,5 4,6 3,7 0,7",
  "4": "0,0 0,4 4,4;3,0 3,7",
  "5": "4,0 0,0 0,3 3,3 4,4 4,6 3,7 0,7",
  "6": "4,1 3,0 1,0 0,1 0,6 1,7 3,7 4,6 4,4 3,3 0,3",
  "7": "0,0 4,0 2,7",
  "8": "1,0 3,0 4,1 4,3 3,4 1,4 0,3 0,1 1,0;1,4 3,4 4,5 4,6 3,7 1,7 0,6 0,5 1,4",
  "9": "1,0 3,0 4,1 4,3 3,4 1,4 0,3 0,1 1,0;4,3 4,7",
  a: "1,3 3,3 4,4 4,6 3,7 1,7 0,6 0,4 1,3;4,3 4,7",
  b: "0,0 0,7;0,4 1,3 3,3 4,4 4,6 3,7 0,7",
  c: "4,4 3,3 1,3 0,4 0,6 1,7 3,7 4,6",
  d: "4,0 4,7;4,4 3,3 1,3 0,4 0,6 1,7 3,7 4,6",
  e: "4,5 3,3 1,3 0,4 0,6 1,7 3,7 4,6 4,4 0,4",
  f: "3,1 2,0 1,1 1,7;0,4 3,4",
  g: "1,3 3,3 4,4 4,6 3,7 1,7 0,6 0,4 1,3;4,3 4,8 2,8 1,7",
  h: "0,0 0,7;0,4 1,3 3,3 4,4 4,7",
  i: "2,3 2,7;1,1 2,1",
  j: "2,3 2,8 1,8 0,7;1,1 2,1",
  k: "0,0 0,7;4,3 1,5 4,7",
  l: "2,0 2,7",
  m: "0,3 0,7;0,3 1,3 2,4 2,7;2,4 3,3 4,4 4,7",
  n: "0,3 0,7;0,3 1,3 3,3 4,4 4,7",
  o: "1,3 3,3 4,4 4,6 3,7 1,7 0,6 0,4 1,3",
  p: "0,3 0,8;0,4 1,3 3,3 4,4 4,6 3,7 0,7",
  q: "4,3 4,8;4,4 3,3 1,3 0,4 0,6 1,7 3,7 4,6",
  r: "0,3 0,7;0,4 1,3 3,3 4,4",
  s: "4,4 3,3 1,3 0,4 1,5 3,5 4,6 3,7 1,7 0,6",
  t: "2,0 2,7;0,3 3,3;2,7 3,7",
  u: "0,3 0,6 1,7 3,7 4,6 4,3",
  v: "0,3 2,7 4,3",
  w: "0,3 1,7 2,4 3,7 4,3",
  x: "0,3 4,7;4,3 0,7",
  y: "0,3 2,6 4,3;2,6 2,8 1,8 0,7",
  z: "0,3 4,3 0,7 4,7",
  " ": "",
  ".": "1,6 2,6;1,7 2,7",
  ",": "1,6 2,6;1,7 2,7;2,7 1,8",
  ":": "1,1 2,1;1,2 2,2;1,6 2,6;1,7 2,7",
  ";": "1,1 2,1;1,2 2,2;1,6 2,6;1,7 2,7;2,7 1,8",
  "'": "2,1 1,3",
  '"': "1,1 0,3;3,1 2,3",
  "-": "0,4 4,4",
  "(": "3,0 2,1 2,6 3,7",
  ")": "1,0 2,1 2,6 1,7",
  "/": "4,7 0,0",
  "%": "4,7 0,0;1,1 2,1 2,2 1,2 1,1;3,5 4,5 4,6 3,6 3,5",
  "+": "2,1 2,6;0,3 4,3",
  "=": "0,3 4,3;0,5 4,5",
  "?": "1,0 3,0 4,1 4,3 3,4 2,4 2,5;1,7 2,7",
  "!": "2,0 2,5;1,7 2,7",
  "•": "1,3 3,3;1,4 3,4;1,5 3,5",
  "&": "3,0 1,0 0,1 0,3 1,4 3,4 4,5 4,6 3,7 1,7 0,6;0,4 4,0",
};

type Point = [number, number];
type Stroke = Point[];

function parseGlyph(src: string): Stroke[] {
  if (src === "") return [];
  return src.split(";").map((stroke) =>
    stroke
      .trim()
      .split(/\s+/)
      .map((pair) => {
        const parts = pair.split(",");
        return [Number(parts[0]), Number(parts[1])] as Point;
      }),
  );
}

const GLYPHS: Record<string, Stroke[]> = {};
for (const ch of Object.keys(GLYPH_SRC)) GLYPHS[ch] = parseGlyph(GLYPH_SRC[ch]);

const CHAR_ADVANCE = 6; // grid units per character
const LINE_HEIGHT = 10; // grid units per line

function textWidthPx(text: string, scale: number): number {
  return text.length * CHAR_ADVANCE * scale;
}

function drawGlyph(
  sheet: Sheet,
  ch: string,
  x: number,
  y: number,
  scale: number,
  colour: RGB,
  thick: number,
): void {
  const glyph = GLYPHS[ch] ?? GLYPHS["?"];
  for (const stroke of glyph) {
    for (let i = 0; i + 1 < stroke.length; i += 1) {
      const a = stroke[i];
      const b = stroke[i + 1];
      sheet.line(x + a[0] * scale, y + a[1] * scale, x + b[0] * scale, y + b[1] * scale, colour, thick);
    }
  }
}

function drawText(
  sheet: Sheet,
  text: string,
  x: number,
  y: number,
  scale: number,
  colour: RGB,
  thick: number,
): void {
  let cx = x;
  for (const ch of text) {
    drawGlyph(sheet, ch, cx, y, scale, colour, thick);
    cx += CHAR_ADVANCE * scale;
  }
}

function drawTextCentred(
  sheet: Sheet,
  text: string,
  centreX: number,
  y: number,
  scale: number,
  colour: RGB,
  thick: number,
): void {
  drawText(sheet, text, centreX - Math.floor(textWidthPx(text, scale) / 2), y, scale, colour, thick);
}

function drawTextRight(
  sheet: Sheet,
  text: string,
  rightX: number,
  y: number,
  scale: number,
  colour: RGB,
  thick: number,
): void {
  drawText(sheet, text, rightX - textWidthPx(text, scale), y, scale, colour, thick);
}

function wrapText(text: string, scale: number, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const trial = current === "" ? word : current + " " + word;
    if (textWidthPx(trial, scale) <= maxWidth || current === "") {
      current = trial;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current !== "") lines.push(current);
  return lines;
}

function drawParagraph(
  sheet: Sheet,
  text: string,
  x: number,
  y: number,
  scale: number,
  maxWidth: number,
  colour: RGB,
  thick: number,
): number {
  const lines = wrapText(text, scale, maxWidth);
  for (let i = 0; i < lines.length; i += 1) {
    drawText(sheet, lines[i], x, y + i * LINE_HEIGHT * scale, scale, colour, thick);
  }
  return lines.length;
}

// ---------------------------------------------------------------- front page
const LEAD_BODY =
  "ASADABAD, Kunar. An explosion at a depot storing explosives beside a secondary school " +
  "killed seven students and injured about 100 people on Saturday, officials said. They " +
  "blamed negligence at the depot. The blast struck while pupils were in class. Rescue teams " +
  "pulled the wounded from the rubble, and hospitals in the province treated the injured. " +
  "Authorities have opened an inquiry into how explosives came to be stored beside a school.";

const DRONE_BODY =
  "Russia said it shot down 1,246 Ukrainian drones overnight, a record claim that could not " +
  "be verified. Kyiv proposed a Black Sea ceasefire.";

const GAZA_BODY =
  "Israeli strikes killed two Medecins Sans Frontieres staff outside a clinic in Gaza City. " +
  "Seventeen MSF staff have now been killed in Gaza.";

const VICTORIA_BODY =
  "The Liberals won a landslide in Victoria, ending 12 years of Labor rule. Jess Wilson " +
  "becomes the first woman elected premier.";

const TAIWAN_LINES = [
  "Taiwan voted in local elections in 22 cities and counties and a nuclear power",
  "referendum, as China sent 33 fighter jets and eight warships to the island.",
];

// Schematic outline of Afghanistan, drawn inside the map box.
const AFGHAN_OUTLINE: Array<[number, number]> = [
  [694, 385],
  [719, 345],
  [764, 335],
  [814, 330],
  [854, 340],
  [889, 333],
  [924, 345],
  [959, 353],
  [969, 370],
  [944, 377],
  [919, 387],
  [909, 415],
  [889, 455],
  [869, 490],
  [834, 510],
  [784, 505],
  [744, 480],
  [714, 445],
  [692, 415],
];

function drawMap(sheet: Sheet): void {
  const boxX = 664;
  const boxY = 295;
  const boxW = 324;
  const boxH = 240;
  // Frame.
  sheet.rect(boxX, boxY, boxW, 2, INK);
  sheet.rect(boxX, boxY + boxH - 2, boxW, 2, INK);
  sheet.rect(boxX, boxY, 2, boxH, INK);
  sheet.rect(boxX + boxW - 2, boxY, 2, boxH, INK);
  // Country outline.
  sheet.outline(AFGHAN_OUTLINE, INK, 2);
  // Kunar, in the east: a red marker with its label above it.
  sheet.disc(925, 400, 5, RED);
  sheet.disc(925, 400, 9, RED);
  sheet.disc(925, 400, 6, PAPER);
  sheet.disc(925, 400, 3, RED);
  drawText(sheet, "KUNAR", 880, 362, 2, RED, 1);
  // Kabul.
  sheet.disc(845, 430, 3, INK);
  drawText(sheet, "KABUL", 815, 440, 2, INK, 1);
  // Country name, lower middle.
  drawText(sheet, "AFGHANISTAN", 742, 458, 2, GREY, 1);
  // North arrow, top right.
  drawText(sheet, "N", 956, 302, 2, INK, 1);
  sheet.line(961, 318, 961, 334, INK, 1);
  sheet.line(956, 324, 961, 318, INK, 1);
  sheet.line(966, 324, 961, 318, INK, 1);
  // Caption under the frame.
  drawTextCentred(sheet, "KUNAR, AFGHANISTAN", boxX + boxW / 2, 541, 2, INK, 1);
}

function drawPanel(
  sheet: Sheet,
  x: number,
  width: number,
  label: string,
  headline: string,
  body: string,
): void {
  drawText(sheet, label, x, 571, 2, RED, 1);
  drawParagraph(sheet, headline, x, 591, 3, width, INK, 2);
  drawParagraph(sheet, body, x, 657, 2, width, INK, 1);
}

function renderPage(): Sheet {
  const sheet = new Sheet(PAGE_W, PAGE_H, PAPER);

  // Top line: date, section, issue number.
  drawText(sheet, "SATURDAY, 28 NOVEMBER 2026", MARGIN, 8, 2, INK, 1);
  drawTextCentred(sheet, "FRONT PAGE", PAGE_W / 2, 8, 2, INK, 1);
  drawTextRight(sheet, "No. 332", PAGE_W - MARGIN, 8, 2, INK, 1);

  // Masthead.
  drawTextCentred(sheet, "THE WORLD", PAGE_W / 2, 30, 15, INK, 4);
  sheet.hline(MARGIN, 141, CONTENT_W, INK, 3);
  sheet.hline(MARGIN, 147, CONTENT_W, INK, 1);

  // Kicker listing the stories on the page.
  drawTextCentred(sheet, "AFGHANISTAN • UKRAINE • GAZA • VICTORIA • TAIWAN", PAGE_W / 2, 153, 2, INK, 1);

  // Lead headline, two lines.
  drawTextCentred(sheet, "BLAST AT AFGHAN DEPOT", PAGE_W / 2, 172, 7, INK, 3);
  drawTextCentred(sheet, "KILLS 7 STUDENTS", PAGE_W / 2, 228, 7, INK, 3);
  sheet.hline(MARGIN, 285, CONTENT_W, INK, 2);

  // Lead story, left column.
  drawParagraph(sheet, LEAD_BODY, MARGIN, 295, 2, 604, INK, 1);
  // Casualty box under the lead story.
  sheet.rect(MARGIN, 503, 604, 2, INK);
  sheet.rect(MARGIN, 543, 604, 2, INK);
  sheet.rect(MARGIN, 503, 2, 42, INK);
  sheet.rect(MARGIN + 602, 503, 2, 42, INK);
  drawTextCentred(sheet, "7 STUDENTS KILLED  •  ABOUT 100 INJURED", MARGIN + 302, 517, 2, RED, 1);

  // Map, right column.
  drawMap(sheet);

  sheet.hline(MARGIN, 563, CONTENT_W, INK, 2);

  // Three story panels.
  drawPanel(sheet, 36, 304, "RUSSIA-UKRAINE", "RECORD DRONE CLAIM BY MOSCOW", DRONE_BODY);
  drawPanel(sheet, 360, 304, "GAZA", "TWO MSF STAFF KILLED IN GAZA", GAZA_BODY);
  drawPanel(sheet, 684, 304, "VICTORIA", "LIBERALS SWEEP VICTORIA", VICTORIA_BODY);
  sheet.vline(350, 571, 206, GREY, 1);
  sheet.vline(674, 571, 206, GREY, 1);

  sheet.hline(MARGIN, 785, CONTENT_W, INK, 2);

  // Also today: four short items in two rows.
  drawText(sheet, "ALSO TODAY", MARGIN, 793, 2, RED, 1);
  drawText(sheet, "GERMANY: 556BN EURO BUDGET FOR 2027", MARGIN, 813, 2, INK, 1);
  drawText(sheet, "SPAIN: BY-ELECTION ON SUNDAY", 518, 813, 2, INK, 1);
  drawText(sheet, "PERU: HELICOPTER CRASH KILLS EIGHT", MARGIN, 837, 2, INK, 1);
  drawText(sheet, "SAUDI DOWNS HOUTHI MISSILE OVER RIYADH", 518, 837, 2, INK, 1);

  sheet.hline(MARGIN, 861, CONTENT_W, INK, 2);

  // Taiwan, full width.
  drawText(sheet, "TAIWAN VOTES AS CHINA SENDS 33 JETS", MARGIN, 869, 3, INK, 2);
  drawText(sheet, TAIWAN_LINES[0], MARGIN, 905, 2, INK, 1);
  drawText(sheet, TAIWAN_LINES[1], MARGIN, 925, 2, INK, 1);

  // By the numbers: a black band with the day's figures.
  sheet.rect(MARGIN, 953, CONTENT_W, 50, INK);
  drawText(sheet, "BY THE NUMBERS", 52, 968, 2, WHITE, 1);
  drawText(sheet, "7 • 100 • 1,246 • 123 • 33", 314, 962, 4, WHITE, 2);

  return sheet;
}

// ---------------------------------------------------------------- entry point
function main(): void {
  const outDir = process.argv[2] ?? process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const png = renderPage().toPng();
  const outPath = join(outDir, "entry.png");
  writeFileSync(outPath, png);
  console.log(`wrote ${outPath} (${PAGE_W}x${PAGE_H}, ${png.length} bytes)`);
}

main();
