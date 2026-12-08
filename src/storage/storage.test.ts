import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createCharacter } from '../model/factory';
import { CharacterImportError } from '../model/migrate';
import { SheetDb } from './db';
import { CharacterRepo, MAX_AUTO_SNAPSHOTS } from './repo';
import { applyImport, exportCharacters, exportFileName, parseImport } from './transfer';

let repo: CharacterRepo;
let n = 0;
beforeEach(() => {
  repo = new CharacterRepo(new SheetDb(`test-${++n}`));
});

const make = (name: string, updatedAt = new Date().toISOString()) => ({ ...createCharacter('2024', name), updatedAt });

describe('CharacterRepo', () => {
  it('сохраняет и читает персонажа без потерь', async () => {
    const c = make('Арвен');
    await repo.save(c);
    expect(await repo.get(c.id)).toEqual(c);
  });

  it('список: сначала недавно изменённые, без удалённых', async () => {
    await repo.save(make('Старый', '2026-01-01T00:00:00.000Z'));
    const fresh = make('Новый', '2026-06-01T00:00:00.000Z');
    await repo.save(fresh);
    const gone = make('Удалённый');
    await repo.save(gone);
    await repo.remove(gone.id);
    expect((await repo.list()).map((s) => s.name)).toEqual(['Новый', 'Старый']);
    expect((await repo.trash()).map((s) => s.name)).toEqual(['Удалённый']);
  });

  it('корзина: восстановление и окончательное удаление со снимками', async () => {
    const c = make('Гимли');
    await repo.save(c);
    await repo.snapshot(c, 'ручной', false);
    await repo.remove(c.id);
    await repo.restore(c.id);
    expect((await repo.get(c.id))?.deletedAt).toBeUndefined();
    await repo.purge(c.id);
    expect(await repo.get(c.id)).toBeUndefined();
    expect(await repo.snapshots(c.id)).toEqual([]);
  });

  it('корзина очищается через 30 дней', async () => {
    const c = make('Боромир');
    await repo.save({ ...c, deletedAt: '2026-01-01T00:00:00.000Z' });
    expect(await repo.purgeExpired(new Date('2026-01-20T00:00:00Z'))).toBe(0);
    expect(await repo.purgeExpired(new Date('2026-02-05T00:00:00Z'))).toBe(1);
    expect(await repo.get(c.id)).toBeUndefined();
  });

  it('дубликат получает новый id и пометку в имени', async () => {
    const c = make('Леголас');
    await repo.save(c);
    const copy = await repo.duplicate(c.id);
    expect(copy.id).not.toBe(c.id);
    expect(copy.info.name).toBe('Леголас (копия)');
    expect(await repo.list()).toHaveLength(2);
  });

  it(`хранит не больше ${MAX_AUTO_SNAPSHOTS} автоснимков, ручные не трогает`, async () => {
    const c = make('Фродо');
    await repo.save(c);
    await repo.snapshot(c, 'ручной', false);
    for (let i = 0; i < MAX_AUTO_SNAPSHOTS + 5; i++) await repo.snapshot(c, `авто ${i}`, true);
    const snaps = await repo.snapshots(c.id);
    expect(snaps.filter((s) => s.auto)).toHaveLength(MAX_AUTO_SNAPSHOTS);
    expect(snaps.filter((s) => !s.auto)).toHaveLength(1);
  });

  it('восстановление снимка обратимо', async () => {
    const c = make('Сэм');
    await repo.save(c);
    const snap = await repo.snapshot(c, 'до', false);
    await repo.save({ ...c, info: { ...c.info, name: 'Сэмвайз' } });
    const restored = await repo.restoreSnapshot(snap.id);
    expect(restored.info.name).toBe('Сэм');
    const auto = (await repo.snapshots(c.id)).find((s) => s.auto);
    expect(auto?.data.info.name).toBe('Сэмвайз');
  });

  it('битая запись в базе даёт понятную ошибку при чтении', async () => {
    await repo.db.characters.put({ id: 'bad', schemaVersion: 1 } as never);
    await expect(repo.get('bad')).rejects.toThrow(CharacterImportError);
  });
});

describe('экспорт и импорт', () => {
  it('round-trip: экспорт → импорт в пустую базу', async () => {
    const c = make('Арагорн');
    await repo.save(c);
    await repo.snapshot(c, 'ручной', false);
    const file = await exportCharacters(repo, [c.id], { withSnapshots: true });

    const other = new CharacterRepo(new SheetDb(`test-${++n}`));
    const outcome = await applyImport(other, parseImport(JSON.stringify(file)), () => 'copy');
    expect(outcome).toEqual([{ id: c.id, name: 'Арагорн', action: 'added' }]);
    expect(await other.get(c.id)).toEqual(c);
    expect(await other.snapshots(c.id)).toHaveLength(1);
  });

  it('портрет входит в экспорт и в карточку списка', async () => {
    const c = make('Леголас');
    c.info.portrait = 'data:image/webp;base64,UklGRg==';
    await repo.save(c);
    const file = await exportCharacters(repo, [c.id]);
    const other = new CharacterRepo(new SheetDb(`test-${++n}`));
    await applyImport(other, parseImport(JSON.stringify(file)), () => 'copy');
    expect((await other.get(c.id))?.info.portrait).toBe(c.info.portrait);
    expect((await other.list())[0]?.portrait).toBe(c.info.portrait);
  });

  it('принимает одиночного персонажа без обёртки', () => {
    const c = make('Гэндальф');
    expect(parseImport(JSON.stringify(c)).characters[0]?.id).toBe(c.id);
  });

  it('конфликт id: replace делает снимок, copy создаёт нового', async () => {
    const c = make('Пиппин');
    await repo.save(c);
    const incoming = JSON.stringify({ ...c, info: { ...c.info, name: 'Перегрин' } });

    const [replaced] = await applyImport(repo, parseImport(incoming), () => 'replace');
    expect(replaced?.action).toBe('replaced');
    expect((await repo.get(c.id))?.info.name).toBe('Перегрин');
    expect((await repo.snapshots(c.id))[0]?.data.info.name).toBe('Пиппин');

    const [copied] = await applyImport(repo, parseImport(incoming), () => 'copy');
    expect(copied?.action).toBe('copied');
    expect(copied?.id).not.toBe(c.id);
    expect(await repo.list()).toHaveLength(2);
  });

  it('битый персонаж в файле не мешает остальным', () => {
    const good = make('Мерри');
    const parsed = parseImport(JSON.stringify({
      format: 'char-sheet-5e', formatVersion: 1, exportedAt: '', characters: [good, { schemaVersion: 1, info: { name: 'Битый' } }],
    }));
    expect(parsed.characters).toHaveLength(1);
    expect(parsed.errors).toMatchObject([{ index: 1, name: 'Битый' }]);
  });

  it.each([
    ['не JSON', 'not json', /не является JSON/],
    ['чужой JSON', '{"hello": 1}', /не файл персонажа/],
    ['новая версия формата', '{"format":"char-sheet-5e","formatVersion":9,"characters":[]}', /более новой/],
    ['пустой экспорт', '{"format":"char-sheet-5e","formatVersion":1,"characters":[]}', /нет персонажей/],
  ])('отклоняет: %s', (_, text, msg) => {
    expect(() => parseImport(text)).toThrow(msg);
  });

  it('имя файла экспорта', () => {
    expect(exportFileName([{ info: { name: 'Эйра: Сердце/Сталь', size: 'medium' } }])).toBe('Эйра-СердцеСталь.json');
    expect(exportFileName([])).toMatch(/^characters-\d{4}-\d{2}-\d{2}\.json$/);
  });
});
