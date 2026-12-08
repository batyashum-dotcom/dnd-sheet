import { Character, CURRENT_SCHEMA_VERSION } from './schema';

type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;

/**
 * migrations[n] переводит данные из версии n в n+1.
 * Добавляя поле без default или меняя формат — повысьте CURRENT_SCHEMA_VERSION
 * и добавьте миграцию сюда.
 */
const migrations: Record<number, Migration> = {};

export class CharacterImportError extends Error {}

/** Проверяет и мигрирует данные персонажа из JSON (импорт, IndexedDB). */
export function parseCharacter(input: unknown): Character {
  if (typeof input !== 'object' || input === null) {
    throw new CharacterImportError('Ожидался объект персонажа');
  }
  let raw = { ...(input as Record<string, unknown>) };
  let version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 0;
  if (version > CURRENT_SCHEMA_VERSION) {
    throw new CharacterImportError(
      `Файл создан более новой версией приложения (схема ${version}), обновите приложение`,
    );
  }
  while (version < CURRENT_SCHEMA_VERSION) {
    const step = migrations[version];
    if (!step) throw new CharacterImportError(`Нет миграции со схемы ${version}`);
    raw = step(raw);
    version += 1;
    raw.schemaVersion = version;
  }
  const result = Character.safeParse(raw);
  if (!result.success) {
    throw new CharacterImportError(`Неверный формат персонажа: ${result.error.message}`);
  }
  return result.data;
}
