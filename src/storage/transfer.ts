import { newId } from '../model/factory';
import { CharacterImportError, parseCharacter } from '../model/migrate';
import type { Character, Snapshot } from '../model/schema';
import type { CharacterRepo } from './repo';

/** Формат файла экспорта. Отдельная версия от схемы персонажа: она описывает обёртку. */
export const EXPORT_FORMAT = 'char-sheet-5e';
export const EXPORT_FORMAT_VERSION = 1;

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  formatVersion: number;
  exportedAt: string;
  characters: Character[];
  snapshots?: Snapshot[];
}

export async function exportCharacters(
  repo: CharacterRepo,
  ids: string[],
  opts: { withSnapshots?: boolean } = {},
): Promise<ExportFile> {
  const characters: Character[] = [];
  const snapshots: Snapshot[] = [];
  for (const id of ids) {
    const c = await repo.get(id);
    if (!c) continue;
    characters.push(c);
    if (opts.withSnapshots) snapshots.push(...(await repo.snapshots(id)));
  }
  return {
    format: EXPORT_FORMAT,
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    characters,
    ...(opts.withSnapshots ? { snapshots } : {}),
  };
}

/** Безопасное имя файла: «Эйра Стальное Сердце» → «Эйра-Стальное-Сердце.json». */
export function exportFileName(characters: Pick<Character, 'info'>[]): string {
  const date = new Date().toISOString().slice(0, 10);
  if (characters.length !== 1) return `characters-${date}.json`;
  const name = characters[0]!.info.name.trim().replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-');
  return `${name || 'character'}.json`;
}

export interface ParsedImport {
  characters: Character[];
  snapshots: Snapshot[];
  /** Персонажи, которые не удалось прочитать: номер в файле и причина. */
  errors: { index: number; name?: string; message: string }[];
}

/**
 * Разбирает файл экспорта или одиночного персонажа.
 * Битая запись не мешает импортировать остальные.
 */
export function parseImport(text: string): ParsedImport {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new CharacterImportError('Файл не является JSON');
  }
  if (typeof data !== 'object' || data === null) throw new CharacterImportError('Пустой или неверный файл');

  const obj = data as Record<string, unknown>;
  let rawChars: unknown[];
  let rawSnaps: unknown[] = [];
  if (obj.format === EXPORT_FORMAT) {
    if (typeof obj.formatVersion === 'number' && obj.formatVersion > EXPORT_FORMAT_VERSION) {
      throw new CharacterImportError('Файл создан более новой версией приложения, обновите приложение');
    }
    rawChars = Array.isArray(obj.characters) ? obj.characters : [];
    rawSnaps = Array.isArray(obj.snapshots) ? obj.snapshots : [];
  } else if ('schemaVersion' in obj) {
    rawChars = [obj];
  } else {
    throw new CharacterImportError('Это не файл персонажа');
  }

  const result: ParsedImport = { characters: [], snapshots: [], errors: [] };
  rawChars.forEach((raw, index) => {
    try {
      result.characters.push(parseCharacter(raw));
    } catch (e) {
      const name = (raw as { info?: { name?: unknown } })?.info?.name;
      result.errors.push({ index, name: typeof name === 'string' ? name : undefined, message: (e as Error).message });
    }
  });
  const ids = new Set(result.characters.map((c) => c.id));
  for (const s of rawSnaps) {
    const snap = s as Snapshot;
    if (!snap || typeof snap !== 'object' || !ids.has(snap.characterId)) continue;
    try {
      result.snapshots.push({ ...snap, data: parseCharacter(snap.data) });
    } catch {
      // Битый снимок пропускаем молча: сам персонаж важнее.
    }
  }
  if (result.characters.length === 0 && result.errors.length === 0) {
    throw new CharacterImportError('В файле нет персонажей');
  }
  return result;
}

/** Что делать, если персонаж с таким id уже есть: заменить (со снимком) или добавить копию. */
export type ConflictMode = 'replace' | 'copy';

export interface ImportOutcome {
  id: string;
  name: string;
  action: 'added' | 'replaced' | 'copied';
}

export async function applyImport(
  repo: CharacterRepo,
  parsed: ParsedImport,
  onConflict: (existing: Character, incoming: Character) => ConflictMode | Promise<ConflictMode>,
): Promise<ImportOutcome[]> {
  const out: ImportOutcome[] = [];
  for (const incoming of parsed.characters) {
    const existing = await repo.get(incoming.id);
    const snaps = parsed.snapshots.filter((s) => s.characterId === incoming.id);
    if (!existing) {
      await repo.save(incoming);
      for (const s of snaps) await repo.db.snapshots.put(s);
      out.push({ id: incoming.id, name: incoming.info.name, action: 'added' });
      continue;
    }
    const mode = await onConflict(existing, incoming);
    if (mode === 'replace') {
      await repo.snapshot(existing, 'Перед импортом', true);
      const { deletedAt: _, ...rest } = incoming;
      await repo.save(rest);
      out.push({ id: incoming.id, name: incoming.info.name, action: 'replaced' });
    } else {
      const t = new Date().toISOString();
      const copy: Character = { ...incoming, id: newId(), createdAt: t, updatedAt: t };
      delete copy.deletedAt;
      await repo.save(copy);
      for (const s of snaps) await repo.db.snapshots.put({ ...s, id: newId(), characterId: copy.id, data: { ...s.data, id: copy.id } });
      out.push({ id: copy.id, name: copy.info.name, action: 'copied' });
    }
  }
  return out;
}
