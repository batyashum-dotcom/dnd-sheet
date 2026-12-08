import Dexie, { type EntityTable } from 'dexie';
import type { Character, Snapshot } from '../model/schema';

/** Локальная база (IndexedDB). Индексы updatedAt/deletedAt — задел под синхронизацию v2. */
export class SheetDb extends Dexie {
  characters!: EntityTable<Character, 'id'>;
  snapshots!: EntityTable<Snapshot, 'id'>;

  constructor(name = 'char-sheet') {
    super(name);
    this.version(1).stores({
      characters: 'id, updatedAt, deletedAt',
      snapshots: 'id, characterId, createdAt',
    });
  }
}
