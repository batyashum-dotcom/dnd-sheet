import { useSettings } from './settings';
import type { Srd } from '../content/srd';
import { produce, type Draft } from 'immer';
import { create } from 'zustand';
import { demoCharacter } from '../content/demo';
import { createCharacter } from '../model/factory';
import { Character as CharacterSchema, type Character, type Edition, type Snapshot } from '../model/schema';
import { applyLevelUp, damageCharacter, healCharacter, longRestFull, shortRestWithRolls, type LevelUpChoice } from '../rules';
import { CharacterRepo, type CharacterSummary } from '../storage/repo';
import {
  applyImport, exportCharacters, exportFileName, parseImport,
  type ConflictMode, type ImportOutcome, type ParsedImport,
} from '../storage/transfer';
import { emptyHistory, record, redo as redoStep, undo as undoStep, type History } from './history';

/** Задержка автосохранения после последней правки (спецификация: ≤500 мс). */
export const AUTOSAVE_DELAY = 400;
const SEEDED_KEY = 'char-sheet:seeded';

export const repo = new CharacterRepo();

type SaveState = 'saved' | 'pending' | 'error';

/** Действие в игре: отдельный шаг отмены + тост «Отменить». key/params — ключ перевода. */
export interface ActionInfo {
  key: string;
  params?: Record<string, string | number>;
}

export interface Toast extends ActionInfo {
  id: number;
}

interface SheetState {
  ready: boolean;
  list: CharacterSummary[];
  trash: CharacterSummary[];
  current: Character | null;
  saveState: SaveState;
  error: string | null;
  history: History<Character>;
  toast: Toast | null;

  init: () => Promise<void>;
  refresh: () => Promise<void>;
  open: (id: string) => Promise<void>;
  close: () => Promise<void>;
  create: (edition: Edition, name: string) => Promise<string>;
  /** Сохранить персонажа из мастера создания. */
  createFrom: (c: Character) => Promise<string>;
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

  /** action задан — это действие в игре (отдельный шаг + тост); иначе правка редактора (сливается по полю). */
  update: (fn: (c: Character) => Character, action?: ActionInfo) => void;
  /** Правка через черновик immer: mutate((d) => { d.info.name = 'X' }). */
  mutate: (recipe: (d: Draft<Character>) => void, action?: ActionInfo) => void;
  undo: () => void;
  redo: () => void;
  dismissToast: () => void;
  snapshots: () => Promise<Snapshot[]>;
  takeSnapshot: (label: string) => Promise<void>;
  restoreSnapshot: (snapshotId: string) => Promise<void>;
  /** Мастер уровня: автоснимок, затем повышение отдельным шагом отмены. */
  levelUp: (choice: LevelUpChoice, lang: 'ru' | 'en', srd?: Srd, speciesSrd?: Srd) => Promise<void>;
  /** Смена базовой редакции: сначала автоснимок (§4.16). */
  changeEdition: (edition: Edition) => Promise<void>;
  damage: (n: number) => void;
  heal: (n: number) => void;
  setExhaustion: (level: number) => void;
  /** Короткий отдых; rolls — броски Костей хитов по размеру кости. */
  shortRest: (rolls?: Record<number, number[]>) => void;
  longRest: (regain?: Record<string, number | 'all'>) => void;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let initPromise: Promise<void> | undefined;
let toastSeq = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** Сколько висит тост «Отменить». */
export const TOAST_MS = 6000;

export const useSheet = create<SheetState>((set, get) => {
  /** Правка текущего персонажа: обновляет updatedAt и откладывает запись в базу. */
  const scheduleSave = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void get().flush(), AUTOSAVE_DELAY);
  };

  const showToast = (action: ActionInfo) => {
    clearTimeout(toastTimer);
    set({ toast: { ...action, id: ++toastSeq } });
    toastTimer = setTimeout(() => set({ toast: null }), TOAST_MS);
  };

  /** Заменить текущего персонажа результатом отмены/повтора/восстановления. */
  const replaceCurrent = (value: Character, history: History<Character>) => {
    set({ current: { ...value, updatedAt: new Date().toISOString() }, history, saveState: 'pending', error: null, toast: null });
    scheduleSave();
  };

  const edit = (fn: (c: Character) => Character, action?: ActionInfo) => {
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
    const history = record(get().history, c, next, Date.now(), !action);
    if (history === get().history) return; // ничего не изменилось
    set({ current: next, history, saveState: 'pending', error: null });
    if (action) showToast(action);
    scheduleSave();
  };

  return {
    ready: false,
    list: [],
    trash: [],
    current: null,
    saveState: 'saved',
    error: null,
    history: emptyHistory(),
    toast: null,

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
        set({ current: c ?? null, error: c ? null : 'Персонаж не найден', history: emptyHistory(), toast: null });
      } catch (e) {
        set({ current: null, error: (e as Error).message });
      }
    },

    close: async () => {
      await get().flush();
      set({ current: null, error: null, history: emptyHistory(), toast: null });
      await get().refresh();
    },

    create: async (edition, name) => {
      const c = createCharacter(edition, name.trim());
      await repo.save(c);
      await get().refresh();
      return c.id;
    },

    createFrom: async (c) => {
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
      // Резервная копия — только если выгружены все персонажи (§4.14).
      const all = await repo.list();
      if (all.every((x) => ids.includes(x.id))) useSettings.getState().markExported();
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
    mutate: (recipe, action) => edit((c) => produce(c, recipe), action),
    undo: () => {
      const { current, history } = get();
      const r = current && undoStep(history, current);
      if (r) replaceCurrent(r.value, r.history);
    },
    redo: () => {
      const { current, history } = get();
      const r = current && redoStep(history, current);
      if (r) replaceCurrent(r.value, r.history);
    },
    dismissToast: () => {
      clearTimeout(toastTimer);
      set({ toast: null });
    },
    snapshots: async () => {
      const c = get().current;
      return c ? repo.snapshots(c.id) : [];
    },
    takeSnapshot: async (label) => {
      await get().flush();
      const c = get().current;
      if (c) await repo.snapshot(c, label, false);
    },
    restoreSnapshot: async (snapshotId) => {
      await get().flush();
      const before = get().current;
      const restored = await repo.restoreSnapshot(snapshotId);
      // Восстановление — тоже шаг истории: его можно отменить кнопкой, а не только через снимок.
      const history = before ? record(get().history, before, restored, Date.now(), false) : emptyHistory<Character>();
      // Старый тост относится к действию до восстановления — его «Отменить» сделало бы не то.
      clearTimeout(toastTimer);
      set({ current: restored, history, saveState: 'saved', error: null, toast: null });
    },
    changeEdition: async (edition) => {
      const c = get().current;
      if (!c || c.baseEdition === edition) return;
      await get().flush();
      await repo.snapshot(c, `Перед сменой редакции ${c.baseEdition} → ${edition}`, true);
      edit((x) => ({ ...x, baseEdition: edition }));
    },
    levelUp: async (choice, lang, srd, speciesSrd) => {
      await get().flush();
      const c = get().current;
      if (!c) return;
      const next = applyLevelUp(c, choice, lang, srd, speciesSrd);
      const total = next.classes.reduce((sum, cl) => sum + cl.level, 0);
      await repo.snapshot(c, lang === 'ru' ? `Перед повышением до ${total} уровня` : `Before leveling up to ${total}`, true);
      edit(() => next, { key: 'toast.levelUp', params: { level: total } });
    },
    damage: (n) => {
      const c = get().current;
      if (!c) return;
      const r = damageCharacter(c, n);
      // Урон по концентрирующемуся персонажу (даже во временные хиты) — подсказка Сл спасброска;
      // при падении до 0 — что случилось с персонажем и концентрацией.
      const action: ActionInfo =
        r.outcome === 'dead' ? { key: 'toast.damageDead', params: { n } }
        : r.outcome === 'failure' ? { key: 'toast.damageFailure', params: { n, failures: r.character.hp.deathSaves.failures } }
        : r.outcome === 'down' ? (r.concentrationLost
          ? { key: 'toast.damageDownConc', params: { n, spell: r.concentrationLost } }
          : { key: 'toast.damageDown', params: { n } })
        : r.concentrationDC !== undefined ? { key: 'toast.damageConc', params: { n, dc: r.concentrationDC } }
        : { key: 'toast.damage', params: { n } };
      edit(() => r.character, action);
    },
    heal: (n) => edit((c) => healCharacter(c, n), { key: 'toast.heal', params: { n } }),
    setExhaustion: (level) =>
      edit((c) => ({
        ...c,
        conditions: [
          ...c.conditions.filter((x) => x.id !== 'exhaustion'),
          ...(level > 0 ? [{ id: 'exhaustion' as const, level: Math.min(6, level) }] : []),
        ],
      }), { key: 'toast.exhaustion', params: { level: Math.max(0, Math.min(6, level)) } }),
    shortRest: (rolls = {}) => {
      const n = Object.values(rolls).flat().length;
      edit((c) => shortRestWithRolls(c, rolls), n ? { key: 'toast.shortRestDice', params: { n } } : { key: 'toast.shortRest' });
    },
    longRest: (regain) => edit((c) => longRestFull(c, regain), { key: 'toast.longRest' }),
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
