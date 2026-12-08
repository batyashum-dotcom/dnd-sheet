/**
 * Иконки PWA без сторонних библиотек: золотая кость d20 на тёмно-коричневом фоне.
 * Рисуем через функции расстояния со сглаживанием (4×4 подвыборки), PNG собираем вручную (zlib).
 *
 * Запуск: node scripts/make-icons.ts  → public/icon-*.png, apple-touch-icon.png, favicon.svg
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const BG = [0x3a, 0x27, 0x16] as const;
const GOLD = [0xd4, 0xa9, 0x4a] as const;
const LINE = [0x5b, 0x3a, 0x1e] as const;

type P = [number, number];

/** Вершины d20 в единицах «радиуса»: шестиугольник с острым верхом и внутренний треугольник. */
function d20(r: number): { hex: P[]; tri: P[]; lines: [P, P][] } {
  const hex: P[] = [-90, -30, 30, 90, 150, 210].map((a) => [r * Math.cos((a * Math.PI) / 180), r * Math.sin((a * Math.PI) / 180)]);
  const k = 0.42 * r; // вершина треугольника ниже верхних углов шестиугольника (−0.5r)
  const tri: P[] = [[0, -k], [-k * 0.866, k * 0.5], [k * 0.866, k * 0.5]];
  const [t, l, rr] = tri as [P, P, P];
  const h = (i: number) => hex[i]!;
  const lines: [P, P][] = [
    [t, l], [l, rr], [rr, t],
    [t, h(0)], [t, h(1)], [t, h(5)],
    [l, h(4)], [l, h(5)], [l, h(3)],
    [rr, h(2)], [rr, h(1)], [rr, h(3)],
  ];
  return { hex, tri, lines };
}

function inPolygon([x, y]: P, poly: P[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!, [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToSegment([px, py]: P, [ax, ay]: P, [bx, by]: P): number {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Цвет точки (координаты от −0.5 до 0.5) или null — прозрачно. */
function shade(p: P, maskable: boolean): readonly [number, number, number] | null {
  const [x, y] = p;
  if (!maskable) {
    // Скруглённый квадрат: радиус угла 22 %.
    const rc = 0.22, half = 0.5;
    const qx = Math.abs(x) - (half - rc), qy = Math.abs(y) - (half - rc);
    if (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) > rc) return null;
  }
  // Maskable: значимое — в центральном круге 80 %, поэтому кость меньше.
  const { hex, lines } = d20(maskable ? 0.3 : 0.36);
  if (!inPolygon(p, hex)) return BG;
  const w = maskable ? 0.012 : 0.014;
  if (lines.some(([a, b]) => distToSegment(p, a, b) < w)) return LINE;
  return GOLD;
}

function render(size: number, maskable: boolean): Buffer {
  const S = 4;
  const px = Buffer.alloc(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sj = 0; sj < S; sj++) {
        for (let si = 0; si < S; si++) {
          const c = shade([(i + (si + 0.5) / S) / size - 0.5, (j + (sj + 0.5) / S) / size - 0.5], maskable);
          if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
        }
      }
      const o = (j * size + i) * 4;
      if (a) { px[o] = r / a; px[o + 1] = g / a; px[o + 2] = b / a; }
      px[o + 3] = Math.round((a / (S * S)) * 255);
    }
  }
  return png(size, px);
}

// ——— PNG ———
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf: Buffer) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size: number, rgba: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 бит, RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ——— SVG (favicon) — та же геометрия в векторе ———
function svg(): string {
  const { hex, lines } = d20(0.36);
  const f = ([x, y]: P) => `${((x + 0.5) * 64).toFixed(2)},${((y + 0.5) * 64).toFixed(2)}`;
  const hexPts = hex.map(f).join(' ');
  const ln = lines.map(([a, b]) => `M${f(a)}L${f(b)}`).join('');
  const hexColor = (c: readonly number[]) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${hexColor(BG)}"/><polygon points="${hexPts}" fill="${hexColor(GOLD)}"/><path d="${ln}" stroke="${hexColor(LINE)}" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>\n`;
}

mkdirSync(OUT, { recursive: true });
const files: [string, Buffer | string][] = [
  ['icon-192.png', render(192, false)],
  ['icon-512.png', render(512, false)],
  ['icon-maskable-512.png', render(512, true)],
  ['apple-touch-icon.png', render(180, true)], // iOS скругляет сам — фон на весь квадрат
  ['favicon.svg', svg()],
];
for (const [name, data] of files) {
  writeFileSync(join(OUT, name), data);
  console.log(name, typeof data === 'string' ? data.length : data.length, 'байт');
}
