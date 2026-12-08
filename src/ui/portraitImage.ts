/**
 * Портрет (§4.2): обрезка до квадрата, сжатие до ≤ 200 КБ, запасной вариант — инициалы.
 * Чистые функции отделены от работы с canvas, чтобы их можно было проверить тестами.
 */

export const PORTRAIT_MAX_BYTES = 200 * 1024;
export const PORTRAIT_SIZES = [512, 384, 256] as const;

export interface CropRect { sx: number; sy: number; side: number }

/**
 * Квадрат в координатах исходной картинки. zoom ≥ 1 (1 — максимальный квадрат),
 * cx, cy — центр в долях ширины/высоты (0.5 — середина). Квадрат не выходит за края.
 */
export function cropRect(w: number, h: number, zoom: number, cx: number, cy: number): CropRect {
  const side = Math.min(w, h) / Math.max(1, zoom);
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return {
    side,
    sx: clamp(cx * w - side / 2, 0, w - side),
    sy: clamp(cy * h - side / 2, 0, h - side),
  };
}

/** Центр (доли) после сдвига на dx, dy экранных пикселей предпросмотра шириной view. */
export function panCenter(
  w: number, h: number, zoom: number, cx: number, cy: number, dx: number, dy: number, view: number,
): { cx: number; cy: number } {
  const r = cropRect(w, h, zoom, cx, cy);
  const scale = r.side / view; // пикселей исходника на пиксель экрана
  // Тянем картинку вправо — окно обрезки сдвигается влево.
  const nx = r.sx + r.side / 2 - dx * scale;
  const ny = r.sy + r.side / 2 - dy * scale;
  const c = cropRect(w, h, zoom, nx / w, ny / h);
  return { cx: (c.sx + c.side / 2) / w, cy: (c.sy + c.side / 2) / h };
}

/** Размер данных data URL в байтах (без заголовка). */
export const dataUrlBytes = (url: string): number => {
  const b64 = url.slice(url.indexOf(',') + 1);
  return Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
};

/** Инициалы: две первые буквы слов имени, или первая буква, или «?». */
export function initials(name: string): string {
  // Слова, начинающиеся с буквы или цифры: «Торин (копия)» → «ТК», а не «Т(».
  const words = name.trim().split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+/u, '')).filter(Boolean);
  const letters = (words.length > 1 ? [words[0]!, words[1]!] : words).map((w) => [...w][0] ?? '');
  return letters.join('').toUpperCase() || '?';
}

/** Оттенок фона инициалов — стабильный для имени, в тёплой гамме пергамента. */
export function portraitHue(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) % 360;
  return 10 + (h % 50); // 10…60: от красно-коричневого до охры
}

/** Значок класса (текстовые символы, без эмодзи — одинаково на всех устройствах). */
export const CLASS_GLYPH: Record<string, string> = {
  barbarian: '⚒', bard: '♪', cleric: '✚', druid: '❦', fighter: '⚔', monk: '☯',
  paladin: '⛨', ranger: '➶', rogue: '†', sorcerer: '✦', warlock: '☾', wizard: '✧',
};

/**
 * Сжать квадрат из картинки до ≤ maxBytes: сначала WebP, потом JPEG,
 * снижая качество и размер. Работает в браузере (canvas).
 */
export async function encodePortrait(
  source: CanvasImageSource, rect: CropRect, maxBytes = PORTRAIT_MAX_BYTES,
): Promise<string> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  let last = '';
  for (const size of PORTRAIT_SIZES) {
    canvas.width = canvas.height = size;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, rect.sx, rect.sy, rect.side, rect.side, 0, 0, size, size);
    for (const type of ['image/webp', 'image/jpeg']) {
      for (const q of [0.85, 0.75, 0.6, 0.45]) {
        const url = canvas.toDataURL(type, q);
        if (!url.startsWith(`data:${type}`)) break; // браузер не умеет этот формат
        last = url;
        if (dataUrlBytes(url) <= maxBytes) return url;
      }
    }
  }
  return last;
}
