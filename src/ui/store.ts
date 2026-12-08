import { produce, type Draft } from 'immer';
import { create } from 'zustand';
import { demoCharacter } from '../content/demo';
import { createCharacter } from '../model/factory';
import { Character as CharacterSchema, type Character, type Edition } from '../model/schema';
import { applyDamage, applyHealing, deriveSheet, longRest, shortRest } from '../rules';
import { CharacterRepo, type CharacterSummary } from '../storage/repo';
import {
  applyImport, exportCharacters, exportFileName, parseImport,
  type ConflictMode, type ImportOutcome, type ParsedImport,
} from '../storage/transfer';

/** Задержка автосохранения после последней правки (спецификация: ≤500 мс). */
export const AUTOSAVE_DELAY = 400;
const SEEDED_KEY = 'char-sheet:seeded';

export const repo = new CharacterRepo();

type SaveState = 'saved' | 'pending' | 'error';

interface SheetState {
  ready: boolean;
  list: CharacterSummary[];
  trash: CharacterSummary[];
  current: Character | null;
  saveState: SaveState;
  error: string | null;

  init: () => Promise<void>;
  refresh: () => Promise<void>;
  open: (id: string) => Promise<void>;
  close: () => Promise<void>;
  create: (edition: Edition, name: string) => Promise<string>;
  duplicate: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  purge: (id: string) => Promise<void>;
  exportFile: (ids: string[]) => Promise<{ name: string; json: string }>;
  importFile: (
    text: string,
    onConflict: (existing: Character, incoming: Character) => ConflictMode | Promise<ConflictMode>,
  ) => Promise<{ outcome: ImportOutcome[]; errors: ParsedImport['errors'] }>;
  /** Сохранить немедленно (уход со страницы, закрытие листа). */
  flush: () => Promise<void>;

  update: (fn: (c: Character) => Character) => void;
  /** Правка через черновик immer: mutate((d) => { d.info.name = 'X' }). */
  mutate: (recipe: (d: Draft<Character>) => void) => void;
  /** Смена базовой редакции: сначала автоснимок (§4.16). */
  changeEdition: (edition: Edition) => Promise<void>;
  damage: (n: number) => void;
  heal: (n: number) => void;
  setExhaustion: (level: number) => void;
  shortRest: () => void;
  longRest: () => void;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let initPromise: Promise<void> | undefined;

export const useSheet = create<SheetState>((set, get) => {
  /** Правка текущего персонажа: обновляет updatedAt и откладывает запись в базу. */
  const edit = (fn: (c: Character) => Character) => {
    const c = get().current;
    if (!c) return;
    const next = { ...fn(c), updatedAt: new Date().toISOString() };
    // Не пускаем в базу то, что потом не прочитается: персонаж стал бы «неоткрываемым».
    const check = CharacterSchema.safeParse(next);
    if (!check.success) {
      console.warn('Правка отклонена: данные не проходят схему', check.error.issues);
      set({ error: `Некорректное значение: ${check.error.issues[0]?.path.join('.')}` });
      return;
    }
    set({ current: next, saveState: 'pending', error: null });
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void get().flush(), AUTOSAVE_DELAY);
  };

  return {
    ready: false,
    list: [],
    trash: [],
    current: null,
    saveState: 'saved',
    error: null,

    // Один общий промис: повторный вызов (StrictMode, две вкладки одного компонента)
    // не создаст второго демо-персонажа.
    init: () =>
      (initPromise ??= (async () => {
        // Демо-персонаж создаётся один раз, при самом первом запуске.
        if (!localStorage.getItem(SEEDED_KEY)) {
          localStorage.setItem(SEEDED_KEY, '1');
          if ((await repo.list()).length === 0) await repo.save(demoCharacter());
        }
        await get().refresh();
        set({ ready: true });
      })()),

    refresh: async () => {
      const [list, trash] = await Promise.all([repo.list(), repo.trash()]);
      set({ list, trash });
    },

    open: async (id) => {
      await get().flush();
      try {
        const c = await repo.get(id);
        set({ current: c ?? null, error: c ? null : 'Персонаж не найден' });
      } catch (e) {
        set({ current: null, error: (e as Error).message });
      }
    },

    close: async () => {
      await get().flush();
      set({ current: null, error: null });
      await get().refresh();
    },

    create: async (edition, name) => {
      const c = createCharacter(edition, name.trim());
      await repo.save(c);
      await get().refresh();
      return c.id;
    },

    duplicate: async (id) => {
      await get().flush();
      await repo.duplicate(id);
      await get().refresh();
    },

    remove: async (id) => {
      await repo.remove(id);
      await get().refresh();
    },

    restore: async (id) => {
      await repo.restore(id);
      await get().refresh();
    },

    purge: async (id) => {
      await repo.purge(id);
      await get().refresh();
    },

    exportFile: async (ids) => {
      await get().flush();
      const file = await exportCharacters(repo, ids);
      return { name: exportFileName(file.characters), json: JSON.stringify(file, null, 2) };
    },

    importFile: async (text, onConflict) => {
      const parsed = parseImport(text);
      const outcome = await applyImport(repo, parsed, onConflict);
      await get().refresh();
      return { outcome, errors: parsed.errors };
    },

    flush: async () => {
      clearTimeout(saveTimer);
      const { current, saveState } = get();
      if (!current || saveState !== 'pending') return;
      try {
        await repo.save(current);
        // Пока писали, могла прийти новая правка — тогда остаёмся в 'pending'.
        if (get().current === current) set({ saveState: 'saved' });
      } catch (e) {
        set({ saveState: 'error', error: `Не удалось сохранить: ${(e as Error).message}` });
      }
    },

    update: edit,
    mutate: (recipe) => edit((c) => produce(c, recipe)),
    changeEdition: async (edition) => {
      const c = get().current;
      if (!c || c.baseEdition === edition) return;
      await get().flush();
      await repo.snapshot(c, `Перед сменой редакции ${c.baseEdition} → ${edition}`, true);
      edit((x) => ({ ...x, baseEdition: edition }));
    },
    damage: (n) => edit((c) => ({ ...c, hp: { ...c.hp, ...applyDamage(c.hp, n) } })),
    heal: (n) => edit((c) => ({ ...c, hp: { ...c.hp, ...applyHealing(c.hp, n, deriveSheet(c).hp.max.value) } })),
    setExhaustion: (level) =>
      edit((c) => ({
        ...c,
        conditions: [
          ...c.conditions.filter((x) => x.id !== 'exhaustion'),
          ...(level > 0 ? [{ id: 'exhaustion' as const, level: Math.min(6, level) }] : []),
        ],
      })),
    shortRest: () => edit((c) => shortRest(c)),
    // Максимум считаем ПОСЛЕ отдыха: снятие уровня истощения 2014 может вернуть половину хитов.
    longRest: () =>
      edit((c) => {
        const rested = longRest(c, 0);
        return { ...rested, hp: { ...rested.hp, current: deriveSheet(rested).hp.max.value } };
      }),
  };
});

// Не теряем последнюю правку при закрытии вкладки или сворачивании PWA.
if (typeof window !== 'undefined') {
  const flush = () => void useSheet.getState().flush();
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}
