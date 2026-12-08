import { newId } from '../model/factory';
import { parseCharacter } from '../model/migrate';
import type { Character, Snapshot } from '../model/schema';
import { SheetDb } from './db';

/** Сколько автоснимков хранить на персонажа (ручные не удаляются). */
export const MAX_AUTO_SNAPSHOTS = 20;
/** Через сколько дней персонаж в корзине удаляется навсегда. */
export const TRASH_RETENTION_DAYS = 30;

const now = () => new Date().toISOString();

/** Персонаж как его хранит и показывает список. */
export interface CharacterSummary {
  id: string;
  name: string;
  baseEdition: Character['baseEdition'];
  classes: { name: Character['classes'][number]['entry']['name']; level: number; edition: Character['baseEdition'] }[];
  updatedAt: string;
  deletedAt?: string;
  portrait?: string;
  /** Ключ SRD первого класса — для значка, если портрета нет. */
  classKey?: string;
}

const summarize = (c: Character): CharacterSummary => ({
  id: c.id,
  name: c.info.name,
  baseEdition: c.baseEdition,
  classes: c.classes.map((cl) => ({ name: cl.entry.name, level: cl.level, edition: cl.entry.edition })),
  updatedAt: c.updatedAt,
  deletedAt: c.deletedAt,
  portrait: c.info.portrait,
  classKey: c.classes[0]?.entry.ref?.id,
});

/**
 * Доступ к персонажам и снимкам. Всё, что читается из базы, проходит
 * через parseCharacter: так старые записи мигрируют, а битые не роняют приложение.
 */
export class CharacterRepo {
  constructor(readonly db: SheetDb = new SheetDb()) {}

  /** Активные персонажи, сначала недавно изменённые. Заодно чистит просроченную корзину. */
  async list(): Promise<CharacterSummary[]> {
    await this.purgeExpired();
    const all = await this.db.characters.toArray();
    return all
      .filter((c) => !c.deletedAt)
      .map((c) => summarize(c))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async trash(): Promise<CharacterSummary[]> {
    const all = await this.db.characters.toArray();
    return all
      .filter((c) => c.deletedAt)
      .map((c) => summarize(c))
      .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''));
  }

  async get(id: string): Promise<Character | undefined> {
    const raw = await this.db.characters.get(id);
    return raw ? parseCharacter(raw) : undefined;
  }

  /** Сохраняет как есть (updatedAt выставляет вызывающий — стор при каждой правке). */
  async save(c: Character): Promise<void> {
    await this.db.characters.put(c);
  }

  async duplicate(id: string, nameSuffix = ' (копия)'): Promise<Character> {
    const src = await this.get(id);
    if (!src) throw new Error(`Персонаж ${id} не найден`);
    const t = now();
    const copy: Character = { ...structuredClone(src), id: newId(), createdAt: t, updatedAt: t, info: { ...src.info, name: src.info.name + nameSuffix } };
    delete copy.deletedAt;
    await this.save(copy);
    return copy;
  }

  /** В корзину (мягкое удаление — нужно и для будущей синхронизации). */
  async remove(id: string): Promise<void> {
    const t = now();
    await this.db.characters.update(id, { deletedAt: t, updatedAt: t });
  }

  async restore(id: string): Promise<void> {
    const c = await this.get(id);
    if (!c) return;
    const { deletedAt: _, ...rest } = c;
    await this.db.characters.put({ ...rest, updatedAt: now() });
  }

  /** Удалить навсегда вместе со снимками. */
  async purge(id: string): Promise<void> {
    await this.db.transaction('rw', this.db.characters, this.db.snapshots, async () => {
      await this.db.characters.delete(id);
      await this.db.snapshots.where('characterId').equals(id).delete();
    });
  }

  async purgeExpired(at: Date = new Date()): Promise<number> {
    const cutoff = new Date(at.getTime() - TRASH_RETENTION_DAYS * 86_400_000).toISOString();
    const expired = (await this.db.characters.toArray()).filter((c) => c.deletedAt && c.deletedAt < cutoff);
    for (const c of expired) await this.purge(c.id);
    return expired.length;
  }

  // --- Снимки ---

  async snapshot(c: Character, label: string, auto: boolean): Promise<Snapshot> {
    const snap: Snapshot = { id: newId(), characterId: c.id, createdAt: now(), label, auto, data: structuredClone(c) };
    await this.db.snapshots.add(snap);
    if (auto) {
      const autos = (await this.db.snapshots.where('characterId').equals(c.id).toArray())
        .filter((s) => s.auto)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
      await this.db.snapshots.bulkDelete(autos.slice(MAX_AUTO_SNAPSHOTS).map((s) => s.id));
    }
    return snap;
  }

  async snapshots(characterId: string): Promise<Snapshot[]> {
    return (await this.db.snapshots.where('characterId').equals(characterId).toArray())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /** Восстановить снимок. Текущее состояние перед этим само сохраняется снимком — откат обратим. */
  async restoreSnapshot(snapshotId: string): Promise<Character> {
    const snap = await this.db.snapshots.get(snapshotId);
    if (!snap) throw new Error('Снимок не найден');
    const current = await this.get(snap.characterId);
    if (current) await this.snapshot(current, 'Перед восстановлением снимка', true);
    const restored = { ...parseCharacter(snap.data), updatedAt: now() };
    await this.save(restored);
    return restored;
  }
}
