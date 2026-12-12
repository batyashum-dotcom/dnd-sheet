import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CLASS_CATALOG, type ClassDef, type ClassKey } from '../content/classes';
import { classFeaturesAt, type Srd, type SrdFeature } from '../content/srd';
import { ABILITIES, SKILLS, type Ability, type CharacterClass, type Edition, type Localized, type Size, type Skill } from '../model/schema';
import {
  POINT_BUY_BUDGET, POINT_BUY_COST, STANDARD_ARRAY, abilitiesComplete, abilityModifier, backgroundAbilities, backgroundOf,
  buildCharacter, canRaise, classSkillOptions, featNoteRu, pickedSpells, spellChoices, type SpellPick, deriveSheet, emptyScores, finalScores, fixedSkills, missingChoices,
  newDraft, originBonuses, originChoices, originTraitIds, pointBuySpent, speciesOf, subspeciesOf, unusedStandard,
  type AbilityMethod, type ChoiceSlot, type CreationDraft,
} from '../rules';
import { sheetHref } from './router';
import { SpellFacts } from './SrdPicker';
import { SrdText } from './SrdText';
import { useSheet } from './store';
import { useSrd } from './useSrd';

/**
 * Мастер создания персонажа: шесть шагов, любой можно пропустить.
 * Черновик живёт в sessionStorage — перезагрузка страницы его не теряет.
 */
const STEPS = ['start', 'class', 'origin', 'abilities', 'skills', 'spells', 'summary'] as const;
type Step = (typeof STEPS)[number];
const DRAFT_KEY = 'sheet.createDraft';
const HIT_DICE = [6, 8, 10, 12] as const;
type Patch = (p: Partial<CreationDraft> | ((x: CreationDraft) => Partial<CreationDraft>)) => void;
const REPEATABLE_FEATS = ['magic-initiate', 'skilled'];

function loadDraft(): { draft: CreationDraft; step: Step } {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (raw) {
      const v = JSON.parse(raw) as { draft: CreationDraft; step: Step };
      if (v.draft?.edition && STEPS.includes(v.step)) return v;
    }
  } catch { /* испорченный черновик — начнём заново */ }
  return { draft: newDraft('2024'), step: 'start' };
}

const sign = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);
const toggle = <T,>(list: T[], v: T, on: boolean) => (on ? [...list, v] : list.filter((x) => x !== v));

export function CreateWizard() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l?: Localized) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  const createFrom = useSheet((s) => s.createFrom);
  const initial = useMemo(loadDraft, []);
  const [d, setD] = useState<CreationDraft>(initial.draft);
  const [step, setStep] = useState<Step>(initial.step);
  const [busy, setBusy] = useState(false);
  const srdRaw = useSrd(d.edition);
  const srd = srdRaw?.edition === d.edition ? srdRaw : undefined;

  useEffect(() => {
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ draft: d, step })); } catch { /* приватный режим */ }
  }, [d, step]);
  useEffect(() => { window.scrollTo(0, 0); }, [step]);

  const patch: Patch = (p) => setD((x) => ({ ...x, ...(typeof p === 'function' ? p(x) : p) }));
  const i = STEPS.indexOf(step);
  const go = (s: Step) => setStep(s);

  const def: ClassDef | undefined = d.cls?.kind === 'catalog' ? CLASS_CATALOG[d.edition].find((c) => c.key === (d.cls as { key: ClassKey }).key) : undefined;
  const missing = missingChoices(d, srd);

  const finish = async () => {
    setBusy(true);
    const c = buildCharacter(d, srd, lang);
    const id = await createFrom(c);
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ничего */ }
    location.hash = sheetHref(id);
  };
  const cancel = () => {
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ничего */ }
    location.hash = '#/';
  };

  const stepDone: Record<Step, boolean> = {
    start: true,
    class: Boolean(d.cls),
    origin: Boolean(d.speciesId || d.customSpecies?.trim()) && Boolean(d.backgroundId || d.customBackground?.trim())
      && missing.choices.every((k) => originChoices(d, srd).find((x) => x.key === k)?.kind === 'skill'),
    abilities: abilitiesComplete(d),
    skills: missing.classSkills === 0 && missing.choices.filter((k) => originChoices(d, srd).find((x) => x.key === k)?.kind === 'skill').length === 0,
    spells: missing.spells.length === 0,
    summary: false,
  };

  return (
    <main className="sheet create-wizard">
      <header className="frame head">
        <div className="row wrap">
          <button className="link" onClick={cancel}>← {t('list.title')}</button>
          <h1 className="grow">{t('create.title')}</h1>
        </div>
        <ol className="steps" aria-label={t('create.steps')}>
          {STEPS.map((s, n) => (
            <li key={s}>
              <button type="button" className={`step${s === step ? ' current' : ''}${stepDone[s] && n < i ? ' done' : ''}`}
                aria-current={s === step ? 'step' : undefined} onClick={() => go(s)}>
                <span className="step-n">{stepDone[s] && s !== step && s !== 'summary' ? '✓' : n + 1}</span>
                <span className="step-name">{t(`create.step.${s}`)}</span>
              </button>
            </li>
          ))}
        </ol>
      </header>

      <section className="frame create-step" aria-labelledby="create-step-title">
        <h2 id="create-step-title">{t(`create.step.${step}`)}</h2>
        {step === 'start' && <StartStep d={d} setD={setD} />}
        {step === 'class' && <ClassStep d={d} patch={patch} srd={srd} def={def} loc={loc} />}
        {step === 'origin' && <OriginStep d={d} patch={patch} srd={srd} loc={loc} />}
        {step === 'abilities' && <AbilitiesStep d={d} patch={patch} srd={srd} def={def} />}
        {step === 'skills' && <SkillsStep d={d} patch={patch} srd={srd} loc={loc} />}
        {step === 'spells' && <SpellsStep d={d} patch={patch} srd={srd} loc={loc} />}
        {step === 'summary' && <SummaryStep d={d} srd={srd} loc={loc} go={go} />}
      </section>

      <nav className="frame create-nav row">
        {i > 0 ? <button onClick={() => go(STEPS[i - 1]!)}>← {t('create.back')}</button> : <button onClick={cancel}>{t('list.cancel')}</button>}
        <span className="grow" />
        {step === 'summary'
          ? <button className="primary" disabled={busy} onClick={() => void finish()}>{t('create.finish')}</button>
          : <button className="primary" onClick={() => go(STEPS[i + 1]!)}>{t('create.next')} →</button>}
      </nav>
    </main>
  );
}

// ——— Шаг 1: начало ———

function StartStep({ d, setD }: { d: CreationDraft; setD: (f: (x: CreationDraft) => CreationDraft) => void }) {
  const { t } = useTranslation();
  const create = useSheet((s) => s.create);
  const setEdition = (e: Edition) => setD((x) => (x.edition === e ? x : {
    // Справочники редакций разные: выборы из SRD сбрасываем, своё и характеристики оставляем.
    ...newDraft(e, x.method), name: x.name, level: x.level, scores: x.scores,
    ...(x.cls?.kind === 'custom' ? { cls: x.cls } : x.cls ? { cls: x.cls } : {}),
    ...(x.customSpecies ? { customSpecies: x.customSpecies } : {}),
    ...(x.customBackground ? { customBackground: x.customBackground } : {}),
  }));
  const blank = async () => {
    const id = await create(d.edition, d.name);
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ничего */ }
    location.hash = sheetHref(id);
  };
  return (
    <>
      <p className="muted">{t('create.intro')}</p>
      <label className="field">
        <span>{t('list.name')}</span>
        <input autoFocus value={d.name} onChange={(e) => setD((x) => ({ ...x, name: e.target.value }))} placeholder={t('list.unnamed')} />
      </label>
      <fieldset>
        <legend>{t('list.baseEdition')}</legend>
        <div className="choice-cards">
          {(['2024', '2014'] as const).map((ed) => (
            <label key={ed} className={`choice-card${d.edition === ed ? ' selected' : ''}`}>
              <input type="radio" name="c-edition" checked={d.edition === ed} onChange={() => setEdition(ed)} />
              <strong>{t(`create.edition${ed}`)}</strong>
              <span className="muted small">{t(`create.edition${ed}Hint`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="field short">
        <span>{t('create.level')}</span>
        <select value={d.level} onChange={(e) => setD((x) => ({ ...x, level: Number(e.target.value) }))}>
          {Array.from({ length: 20 }, (_, n) => n + 1).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <p className="muted small">{t('create.levelHint')}</p>
      <p className="small">
        {t('create.blankHint')} <button className="link" onClick={() => void blank()}>{t('create.blank')}</button>
      </p>
    </>
  );
}

// ——— Шаг 2: класс ———

function ClassStep({ d, patch, srd, def, loc }: {
  d: CreationDraft; patch: Patch; srd?: Srd; def?: ClassDef; loc: (l?: Localized) => string;
}) {
  const { t } = useTranslation();
  const custom = d.cls?.kind === 'custom' ? d.cls : undefined;
  const pickClass = (key: ClassKey) => patch({ cls: { kind: 'catalog', key }, subclassId: undefined, skipFeatures: [], classSkills: [] });
  const subs = srd && def ? srd.subclasses.filter((s) => s.cls === def.key) : [];
  const subDue = def ? d.level >= def.subclassLevel : false;
  const features: SrdFeature[] = [];
  if (srd && def) for (let l = 1; l <= d.level; l++) features.push(...classFeaturesAt(srd, def.key, l, subDue ? d.subclassId : undefined));
  const ab = (a: Ability) => t(`abbr.${a}`);

  return (
    <>
      <p className="muted">{t('create.classIntro')}</p>
      <div className="choice-cards classes">
        {CLASS_CATALOG[d.edition].map((c) => (
          <label key={c.key} className={`choice-card${def?.key === c.key ? ' selected' : ''}`}>
            <input type="radio" name="c-class" checked={def?.key === c.key} onChange={() => pickClass(c.key)} />
            <strong>{loc(c.name)}</strong>
            <span className="small">d{c.hitDie} · {c.multiclassReq.map((v) => v.map(ab).join('+')).join(` ${t('create.or')} `)}</span>
            <span className="muted small">{t('create.saves')}: {c.saves.map(ab).join(', ')}{c.spellcasting ? ` · ✦ ${t('create.caster')}` : ''}</span>
          </label>
        ))}
        <label className={`choice-card${custom ? ' selected' : ''}`}>
          <input type="radio" name="c-class" checked={Boolean(custom)} onChange={() => patch({ cls: { kind: 'custom', name: '', hitDie: 8 }, subclassId: undefined, skipFeatures: [], classSkills: [] })} />
          <strong>{t('create.customClass')}</strong>
          <span className="muted small">{t('create.customClassHint')}</span>
        </label>
      </div>

      {custom && (
        <div className="grid">
          <label className="field"><span>{t('levelUp.customName')}</span>
            <input value={custom.name} onChange={(e) => patch({ cls: { ...custom, name: e.target.value } })} />
          </label>
          <label className="field"><span>{t('edit.hitDie')}</span>
            <select value={custom.hitDie} onChange={(e) => patch({ cls: { ...custom, hitDie: Number(e.target.value) as CharacterClass['hitDie'] } })}>
              {HIT_DICE.map((h) => <option key={h} value={h}>d{h}</option>)}
            </select>
          </label>
        </div>
      )}

      {def && (
        <div className="summary">
          <h3>{t('create.classGets', { name: loc(def.name) })}</h3>
          <ul className="list">
            <li>{t('edit.hitDie')} <span className="stat">d{def.hitDie}</span></li>
            <li>{t('create.saves')} <span className="stat">{def.saves.map((a) => t(`ability.${a}`)).join(', ')}</span></li>
            {def.start.armor.length > 0 && <li>{t('create.armor')} <span className="stat">{def.start.armor.map((a) => t(`armor.${a}`)).join(', ')}</span></li>}
            <li>{t('create.weapons')} <span className="stat">{def.start.weapons.map((w) => (typeof w === 'string' ? t(`weaponCat.${w}`) : loc(w))).join(', ')}</span></li>
            {def.spellcasting && <li>{t('create.spellAbility')} <span className="stat">{t(`ability.${def.spellcasting.ability}`)}</span></li>}
          </ul>

          {subDue && (
            <label className="field">
              <span>{t('edit.subclass')} ({t('create.fromLevel', { level: def.subclassLevel })})</span>
              <select value={d.subclassId ?? ''} onChange={(e) => patch({ subclassId: e.target.value || undefined })}>
                <option value="">{t('create.subclassLater')}</option>
                {subs.map((s) => <option key={s.id} value={s.id}>{loc(s.name)}</option>)}
              </select>
            </label>
          )}

          {!srd && <p className="muted small">{t('srd.loading')}</p>}
          {features.length > 0 && (
            <>
              <h3>{t('create.features')}</h3>
              <ul className="list features-gain">
                {features.map((f) => (
                  <li key={f.id}>
                    <label className="check">
                      <input type="checkbox" checked={!d.skipFeatures.includes(f.id)}
                        onChange={(e) => { const on = !e.target.checked; patch((x) => ({ skipFeatures: toggle(x.skipFeatures, f.id, on) })); }} />
                      <span>{loc(f.name)} <em className="muted small">{t('create.atLevel', { level: f.level })}{f.sub ? ` · ${t('levelUp.fromSubclass')}` : ''}</em></span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="muted small">{t('create.featuresHint')}</p>
            </>
          )}
          {d.level >= 4 && <p className="muted small">{t('create.asiLater')}</p>}
        </div>
      )}
    </>
  );
}

// ——— Шаг 3: происхождение ———

function OriginStep({ d, patch, srd, loc }: {
  d: CreationDraft; patch: Patch; srd?: Srd; loc: (l?: Localized) => string;
}) {
  const { t, i18n } = useTranslation();
  if (!srd) return <p className="muted">{t('srd.loading')}</p>;
  const o = srd.origins;
  const sp = speciesOf(d, srd);
  const sub = subspeciesOf(d, srd);
  const subs = sp ? o.subspecies.filter((s) => s.parent === sp.id) : [];
  const bg = backgroundOf(d, srd);
  const speciesWord = t(d.edition === '2014' ? 'edit.race' : 'edit.species');
  const choices = originChoices(d, srd).filter((c) => c.kind !== 'skill');
  const traitIds = originTraitIds(d, srd);
  const feat = bg?.feat ? o.feats.find((f) => f.id === bg.feat) : undefined;

  return (
    <>
      <fieldset>
        <legend>{speciesWord}</legend>
        <div className="choice-cards compact">
          {o.species.map((s) => (
            <label key={s.id} className={`choice-card${d.speciesId === s.id ? ' selected' : ''}`}>
              <input type="radio" name="c-species" checked={d.speciesId === s.id}
                onChange={() => patch({ speciesId: s.id, subspeciesId: undefined, customSpecies: undefined, size: undefined, speciesBonusPicks: [], choices: {} })} />
              <strong>{loc(s.name)}</strong>
              <span className="muted small">{t('speed.walk')} {s.speed} · {s.sizes.map((z) => t(`size.${z}`)).join('/')}</span>
            </label>
          ))}
          <label className={`choice-card${!d.speciesId && d.customSpecies !== undefined ? ' selected' : ''}`}>
            <input type="radio" name="c-species" checked={!d.speciesId && d.customSpecies !== undefined}
              onChange={() => patch({ speciesId: undefined, subspeciesId: undefined, customSpecies: '', speciesBonusPicks: [] })} />
            <strong>{t('create.other')}</strong>
            <span className="muted small">{t('create.otherHint')}</span>
          </label>
        </div>
        {!d.speciesId && d.customSpecies !== undefined && (
          <div className="grid">
            <label className="field"><span>{speciesWord}</span>
              <input value={d.customSpecies} onChange={(e) => patch({ customSpecies: e.target.value })} />
            </label>
            <label className="field"><span>{t('edit.size')}</span>
              <select value={d.size ?? 'medium'} onChange={(e) => patch({ size: e.target.value as Size })}>
                {(['small', 'medium'] as const).map((z) => <option key={z} value={z}>{t(`size.${z}`)}</option>)}
              </select>
            </label>
          </div>
        )}
        {sp && subs.length > 0 && (
          <label className="field">
            <span>{t(d.edition === '2014' ? 'create.subrace' : 'create.subspecies')}</span>
            <select value={d.subspeciesId ?? ''} onChange={(e) => patch({ subspeciesId: e.target.value || undefined, choices: {} })}>
              <option value="">—</option>
              {subs.map((s) => <option key={s.id} value={s.id}>{loc(s.name)}</option>)}
            </select>
          </label>
        )}
        {sp && sp.sizes.length > 1 && (
          <label className="field short"><span>{t('edit.size')}</span>
            <select value={d.size ?? 'medium'} onChange={(e) => patch({ size: e.target.value as Size })}>
              {sp.sizes.map((z) => <option key={z} value={z}>{t(`size.${z}`)}</option>)}
            </select>
          </label>
        )}
        {sp && (
          <div className="summary">
            <h3>{t('create.traits')}</h3>
            {sub?.text && <p className="small">{loc(sub.text)}</p>}
            <ul className="list origin-traits">
              {traitIds.map((id) => {
                const tr = o.traits[id]!;
                return (
                  <li key={id}>
                    {tr.text.en ? (
                      <details><summary>{loc(tr.name)}</summary><SrdText text={loc(tr.text)} /></details>
                    ) : <span>✦ {loc(tr.name)} <em className="muted small">({t('create.spell')})</em></span>}
                  </li>
                );
              })}
            </ul>
            {d.edition === '2014' && <p className="muted small">{t('create.bonusesOnAbilities')}</p>}
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend>{t('edit.background')}</legend>
        <div className="choice-cards compact">
          {o.backgrounds.map((b) => (
            <label key={b.id} className={`choice-card${d.backgroundId === b.id ? ' selected' : ''}`}>
              <input type="radio" name="c-bg" checked={d.backgroundId === b.id}
                onChange={() => patch({ backgroundId: b.id, customBackground: undefined, bgBonus: { mode: 'twoOne' } })} />
              <strong>{loc(b.name)}</strong>
              <span className="muted small">{b.skills.map((s) => t(`skill.${s}`)).join(', ')}</span>
            </label>
          ))}
          <label className={`choice-card${!d.backgroundId && d.customBackground !== undefined ? ' selected' : ''}`}>
            <input type="radio" name="c-bg" checked={!d.backgroundId && d.customBackground !== undefined}
              onChange={() => patch({ backgroundId: undefined, customBackground: '', bgBonus: { mode: 'twoOne' } })} />
            <strong>{t('create.other')}</strong>
            <span className="muted small">{t('create.otherBgHint')}</span>
          </label>
        </div>
        {!d.backgroundId && d.customBackground !== undefined && (
          <label className="field"><span>{t('edit.background')}</span>
            <input value={d.customBackground} onChange={(e) => patch({ customBackground: e.target.value })} />
          </label>
        )}
        {d.edition === '2014' && o.backgrounds.length < 3 && <p className="muted small">{t('create.fewBackgrounds')}</p>}
        {bg && (
          <div className="summary">
            <ul className="list">
              <li>{t('create.skills')} <span className="stat">{bg.skills.map((s) => t(`skill.${s}`)).join(', ')}</span></li>
              {bg.tools.length > 0 && <li>{t('edit.tools')} <span className="stat">{bg.tools.map((x) => loc(o.profNames[x])).join(', ')}</span></li>}
              {bg.abilities && <li>{t('create.bgAbilities')} <span className="stat">{bg.abilities.map((a) => t(`abbr.${a}`)).join(', ')}</span></li>}
            </ul>
            {feat && (
              <details><summary>{t('create.originFeat')}: {loc(feat.name)}{bg.featNote ? ` (${i18n.language === 'ru' ? featNoteRu(bg.featNote) : bg.featNote})` : ''}</summary><SrdText text={loc(feat.text)} /></details>
            )}
            {bg.feature && (
              <details><summary>{loc(bg.feature.name)}</summary><SrdText text={loc(bg.feature.text)} /></details>
            )}
          </div>
        )}
      </fieldset>

      {choices.length > 0 && (
        <fieldset>
          <legend>{t('create.choices')}</legend>
          {choices.map((c) => (
            <ChoicePicker key={c.key} slot={c} d={d} patch={patch} srd={srd} loc={loc}
              // Черту предыстории второй раз не берут (кроме повторяемых).
              taken={c.kind === 'feat' && bg?.feat && !REPEATABLE_FEATS.includes(bg.feat) ? [bg.feat] : []} />
          ))}
        </fieldset>
      )}
    </>
  );
}

/** Выбор N из списка: чипы-флажки со счётчиком. */
function ChoicePicker({ slot, d, patch, srd, loc, taken = [] }: {
  slot: ChoiceSlot; d: CreationDraft; patch: Patch; srd: Srd; loc: (l?: Localized) => string; taken?: string[];
}) {
  const { t } = useTranslation();
  const chosen = d.choices[slot.key] ?? [];
  const label = (id: string) =>
    slot.kind === 'skill' ? t(`skill.${id}`)
    : slot.kind === 'language' ? loc(srd.origins.languages[id])
    : slot.kind === 'tool' ? loc(srd.origins.profNames[id]) || id
    : loc(srd.origins.feats.find((f) => f.id === id)?.name);
  return (
    <div className="choice-group">
      <p className="small"><strong>{loc(slot.label)}</strong>: {t(`create.choose.${slot.kind}`, { count: slot.choose })} <span className="muted">({chosen.length}/{slot.choose})</span></p>
      <div className="chips">
        {slot.from.map((id) => {
          const on = chosen.includes(id);
          const already = taken.includes(id);
          return (
            <label key={id} className={`chip${on ? ' on' : ''}`}>
              <input type="checkbox" checked={on || already} disabled={already || (!on && chosen.length >= slot.choose)}
                onChange={(e) => { const on = e.target.checked; patch((x) => ({ choices: { ...x.choices, [slot.key]: toggle(x.choices[slot.key] ?? [], id, on).slice(0, slot.choose) } })); }} />
              {label(id)}
            </label>
          );
        })}
      </div>
    </div>
  );
}

// ——— Шаг 4: характеристики ———

function AbilitiesStep({ d, patch, srd, def }: { d: CreationDraft; patch: Patch; srd?: Srd; def?: ClassDef }) {
  const { t } = useTranslation();
  const bonuses = originBonuses(d, srd);
  const final = finalScores(d, srd);
  const spent = pointBuySpent(d.scores);
  const left = unusedStandard(d.scores);
  const sp = speciesOf(d, srd);
  const important = new Set<Ability>([...(def?.multiclassReq.flat() ?? []), ...(def?.spellcasting ? [def.spellcasting.ability] : [])]);
  const setMethod = (m: AbilityMethod) => patch({ method: m, scores: emptyScores(m) });
  const setScore = (a: Ability, v: number | null | ((old: number | null) => number)) =>
    patch((x) => ({ scores: { ...x.scores, [a]: typeof v === 'function' ? v(x.scores[a]) : v } }));
  const bgAbilities = backgroundAbilities(d, srd);
  const hasBg = Boolean(d.backgroundId || d.customBackground?.trim());

  return (
    <>
      <div className="row wrap" role="radiogroup" aria-label={t('create.method')}>
        {(['standard', 'pointBuy'] as const).map((m) => (
          <label key={m} className={`chip${d.method === m ? ' on' : ''}`}>
            <input type="radio" name="c-method" checked={d.method === m} onChange={() => setMethod(m)} /> {t(`create.method.${m}`)}
          </label>
        ))}
      </div>
      <p className="muted small">
        {d.method === 'standard' ? t('create.standardHint', { values: STANDARD_ARRAY.join(', ') }) : t('create.pointBuyHint', { budget: POINT_BUY_BUDGET })}
      </p>
      {d.method === 'pointBuy' && (
        <p className={spent > POINT_BUY_BUDGET ? 'warn' : 'stat'}>{t('create.pointsLeft', { left: POINT_BUY_BUDGET - spent, budget: POINT_BUY_BUDGET })}</p>
      )}
      {def && <p className="small">★ {t('create.important', { list: [
        def.multiclassReq.map((v) => v.map((a) => t(`ability.${a}`)).join(` ${t('create.and')} `)).join(` ${t('create.or')} `),
        ...(def.spellcasting && !def.multiclassReq.flat().includes(def.spellcasting.ability) ? [t(`ability.${def.spellcasting.ability}`)] : []),
      ].join(', ') })}</p>}

      <table className="ability-table">
        <thead>
          <tr><th>{t('create.ability')}</th><th>{t('create.base')}</th><th>{t('create.bonus')}</th><th>{t('create.total')}</th><th>{t('create.mod')}</th></tr>
        </thead>
        <tbody>
          {ABILITIES.map((a) => {
            const v = d.scores[a];
            const bonus = bonuses.filter((b) => b.ability === a).reduce((s, b) => s + b.value, 0);
            return (
              <tr key={a} className={important.has(a) ? 'important' : ''}>
                <th scope="row">{important.has(a) ? '★ ' : ''}{t(`ability.${a}`)}</th>
                <td>
                  {d.method === 'standard' ? (
                    <select value={v ?? ''} onChange={(e) => setScore(a, e.target.value ? Number(e.target.value) : null)} aria-label={t(`ability.${a}`)}>
                      <option value="">—</option>
                      {[...new Set([...(v !== null ? [v] : []), ...left])].sort((x, y) => y - x).map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  ) : (
                    <span className="stepper">
                      <button type="button" disabled={(v ?? 8) <= 8} onClick={() => setScore(a, (old) => Math.max(8, (old ?? 8) - 1))} aria-label={`${t(`ability.${a}`)} −1`}>−</button>
                      <span className="stat">{v ?? 8}</span>
                      <button type="button" disabled={!canRaise(d.scores, a)} onClick={() => patch((x) => (canRaise(x.scores, a) ? { scores: { ...x.scores, [a]: (x.scores[a] ?? 8) + 1 } } : {}))} aria-label={`${t(`ability.${a}`)} +1`}>+</button>
                      <span className="muted small">{POINT_BUY_COST[v ?? 8]}</span>
                    </span>
                  )}
                </td>
                <td className="stat">{bonus ? sign(bonus) : ''}</td>
                <td className="stat">{v === null && d.method === 'standard' ? '—' : final[a]}</td>
                <td className="stat">{v === null && d.method === 'standard' ? '' : sign(abilityModifier(final[a]))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {d.edition === '2014' && sp && (
        <div className="summary">
          <h3>{t('create.speciesBonus')}</h3>
          <p className="small">{bonuses.filter((b) => b.source === 'species').map((b) => `${t(`abbr.${b.ability}`)} ${sign(b.value)}`).join(', ') || '—'}</p>
          {sp.bonusChoice && (
            <div className="choice-group">
              <p className="small">{t('create.pickAbilities', { count: sp.bonusChoice.choose, amount: sp.bonusChoice.amount })} <span className="muted">({d.speciesBonusPicks.length}/{sp.bonusChoice.choose})</span></p>
              <div className="chips">
                {sp.bonusChoice.from.map((a) => {
                  const on = d.speciesBonusPicks.includes(a);
                  return (
                    <label key={a} className={`chip${on ? ' on' : ''}`}>
                      <input type="checkbox" checked={on} disabled={!on && d.speciesBonusPicks.length >= sp.bonusChoice!.choose}
                        onChange={(e) => { const on = e.target.checked; patch((x) => ({ speciesBonusPicks: toggle(x.speciesBonusPicks, a, on) })); }} />
                      {t(`ability.${a}`)}
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
      {d.edition === '2014' && !sp && <p className="muted small">{t('create.noSpeciesBonus')}</p>}

      {d.edition === '2024' && (
        <div className="summary">
          <h3>{t('create.bgBonus')}</h3>
          {!hasBg ? <p className="muted small">{t('create.noBgBonus')}</p> : (
            <>
              <div className="row wrap">
                <label className={`chip${d.bgBonus.mode === 'twoOne' ? ' on' : ''}`}>
                  <input type="radio" name="c-bgmode" checked={d.bgBonus.mode === 'twoOne'} onChange={() => patch({ bgBonus: { mode: 'twoOne' } })} /> +2 / +1
                </label>
                <label className={`chip${d.bgBonus.mode === 'oneOneOne' ? ' on' : ''}`}>
                  <input type="radio" name="c-bgmode" checked={d.bgBonus.mode === 'oneOneOne'} onChange={() => patch({ bgBonus: { mode: 'oneOneOne' } })} /> +1 / +1 / +1
                </label>
              </div>
              {d.bgBonus.mode === 'twoOne' ? (
                <div className="grid">
                  {(['plus2', 'plus1'] as const).map((k) => {
                    const bb = d.bgBonus as { mode: 'twoOne'; plus2?: Ability; plus1?: Ability };
                    const other = k === 'plus2' ? bb.plus1 : bb.plus2;
                    return (
                      <label key={k} className="field"><span>{k === 'plus2' ? '+2' : '+1'}</span>
                        <select value={bb[k] ?? ''} onChange={(e) => patch({ bgBonus: { ...bb, [k]: (e.target.value || undefined) as Ability | undefined } })}>
                          <option value="">—</option>
                          {bgAbilities.filter((a) => a !== other).map((a) => <option key={a} value={a}>{t(`ability.${a}`)}</option>)}
                        </select>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="small">{bgAbilities.slice(0, 3).map((a) => `${t(`ability.${a}`)} +1`).join(', ')}</p>
              )}
              {bgAbilities.length > 3 && d.bgBonus.mode === 'oneOneOne' && <p className="muted small">{t('create.customBgBonus')}</p>}
            </>
          )}
        </div>
      )}
    </>
  );
}

// ——— Шаг 5: навыки ———

function SkillsStep({ d, patch, srd, loc }: { d: CreationDraft; patch: Patch; srd?: Srd; loc: (l?: Localized) => string }) {
  const { t } = useTranslation();
  const fixed = fixedSkills(d, srd);
  const opts = classSkillOptions(d, srd);
  const traitSlots = originChoices(d, srd).filter((c) => c.kind === 'skill');
  const traitPicked = traitSlots.flatMap((s) => d.choices[s.key] ?? []);
  const takenForClass = [...fixed, ...traitPicked];

  return (
    <>
      {fixed.length > 0 && (
        <p className="small">{t('create.skillsFixed')}: <strong>{fixed.map((s) => t(`skill.${s}`)).join(', ')}</strong></p>
      )}
      {opts ? (
        <div className="choice-group">
          <p className="small"><strong>{t('create.classSkills')}</strong>: {t('create.choose.skill', { count: opts.choose })} <span className="muted">({d.classSkills.length}/{opts.choose})</span></p>
          <div className="chips">
            {opts.from.map((s) => {
              const on = d.classSkills.includes(s);
              const already = takenForClass.includes(s);
              return (
                <label key={s} className={`chip${on ? ' on' : ''}${already ? ' have' : ''}`} title={already ? t('create.alreadyHave') : undefined}>
                  <input type="checkbox" checked={on || already} disabled={already || (!on && d.classSkills.length >= opts.choose)}
                    onChange={(e) => { const on = e.target.checked; patch((x) => ({ classSkills: toggle(x.classSkills, s, on).slice(0, opts.choose) })); }} />
                  {t(`skill.${s}`)}
                </label>
              );
            })}
          </div>
          {opts.from.some((s) => takenForClass.includes(s)) && <p className="muted small">{t('create.duplicateSkill')}</p>}
        </div>
      ) : (
        <p className="muted small">{d.cls ? t('create.customClassSkills') : t('create.noClassYet')}</p>
      )}
      {srd && traitSlots.map((slot) => (
        <ChoicePicker key={slot.key} slot={slot} d={d} patch={patch} srd={srd} loc={loc} taken={[...fixed, ...d.classSkills]} />
      ))}
      <p className="muted small">{t('create.skillsHint')}</p>
    </>
  );
}

// ——— Шаг 6: заклинания ———

function SpellsStep({ d, patch, srd, loc }: { d: CreationDraft; patch: Patch; srd?: Srd; loc: (l?: Localized) => string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const picks = useMemo(() => spellChoices(d, srd, finalScores(d, srd), lang), [d, srd, lang]);
  const built = useMemo(() => (srd ? buildCharacter(d, srd, lang) : undefined), [d, srd, lang]);
  if (!srd) return <p className="muted">{t('srd.loading')}</p>;
  const pickedKeys = new Set(picks.flatMap((p) => pickedSpells(d, p)));
  // Заклинания, которые дают раса и предыстория без выбора.
  const fixed = (built?.spells ?? []).filter((x) => x.alwaysPrepared && !pickedKeys.has(x.entry.ref?.id ?? ''));
  return (
    <>
      {picks.length === 0 && <p className="muted">{d.cls ? t('create.spells.none') : t('create.noClassYet')}</p>}
      {fixed.length > 0 && <p className="small">{t('create.spells.fixed')}: <strong>{fixed.map((x) => loc(x.entry.name)).join(', ')}</strong></p>}
      {picks.map((p) => <SpellPickGroup key={p.key} p={p} d={d} patch={patch} srd={srd} loc={loc} taken={picks.filter((o) => o.key !== p.key).flatMap((o) => pickedSpells(d, o))} />)}
      {picks.length > 0 && <p className="muted small">{t('create.spells.hint')}</p>}
    </>
  );
}

function SpellPickGroup({ p, d, patch, srd, loc, taken }: {
  p: SpellPick; d: CreationDraft; patch: Patch; srd: Srd; loc: (l?: Localized) => string; taken: string[];
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const chosen = pickedSpells(d, p);
  const full = chosen.length >= p.choose;
  const setList = (ids: string[]) => patch((x) => ({ spells: { ...x.spells, [p.key]: ids } }));
  const q = query.trim().toLowerCase();
  const shown = p.from.filter((id) => {
    if (!q) return true;
    const s = srd.byId.spells.get(id)!;
    return [s.name.ru, s.name.en].some((n) => n?.toLowerCase().includes(q));
  });
  const levels = [...new Set(shown.map((id) => srd.byId.spells.get(id)!.level))];
  const title = p.cantrips ? t('create.spells.cantrips') : p.maxLevel > 1 ? t('create.spells.upTo', { max: p.maxLevel }) : t('create.spells.level1');

  return (
    <div className="choice-group spell-pick">
      <h3>{loc(p.label)} · {title} <span className="muted small">({chosen.length}/{p.choose})</span></h3>
      {p.prepared !== undefined && <p className="small">{t('create.spells.book', { count: p.choose, prepared: Math.min(p.prepared, p.choose) })}</p>}
      {p.listChoice && (
        <div className="chips" role="radiogroup" aria-label={t('create.spells.pickList')}>
          <span className="small">{t('create.spells.pickList')}:</span>
          {p.listChoice.options.map((k) => {
            const on = d.spells?.[p.listChoice!.key]?.[0] === k;
            const def = CLASS_CATALOG[d.edition].find((x) => x.key === k)!;
            return (
              <label key={k} className={`chip${on ? ' on' : ''}`}>
                <input type="radio" name={p.listChoice!.key} checked={on}
                  onChange={() => patch((x) => ({ spells: { ...x.spells, [p.listChoice!.key]: [k] } }))} />
                {loc(def.name)}
              </label>
            );
          })}
        </div>
      )}
      {p.listChoice && !p.lists.length ? null : (
        <>
          {p.from.length > 12 && (
            <input type="search" className="spell-search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder={t('create.spells.search')} aria-label={t('create.spells.search')} />
          )}
          {chosen.length > 0 && (
            <p className="small">{t('create.spells.chosen')}: {chosen.map((id) => loc(srd.byId.spells.get(id)?.name)).join(', ')}</p>
          )}
          <div className="spell-pick-list">
            {levels.map((lvl) => (
              <div key={lvl}>
                {!p.cantrips && <h4>{t('sheet.slotLevel', { level: lvl })}</h4>}
                <ul className="list">
                  {shown.filter((id) => srd.byId.spells.get(id)!.level === lvl).map((id) => {
                    const s = srd.byId.spells.get(id)!;
                    const on = chosen.includes(id);
                    const elsewhere = taken.includes(id);
                    return (
                      <li key={id} className="spell-option">
                        <label className="check grow">
                          <input type="checkbox" checked={on} disabled={elsewhere || (!on && full)}
                            onChange={(e) => setList(e.target.checked ? [...chosen, id] : chosen.filter((x) => x !== id))} />
                          <span>{loc(s.name)}{s.concentration && <em className="tag" title={t('srd.conc')}>{t('srd.concTag')}</em>}{s.ritual && <em className="tag" title={t('srd.ritual')}>{t('srd.ritualTag')}</em>}
                            {elsewhere && <span className="muted small"> · {t('create.spells.elsewhere')}</span>}</span>
                        </label>
                        <button type="button" className="link small" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
                          {open === id ? '▲' : t('create.spells.about')}
                        </button>
                        {open === id && (
                          <div className="srd-detail wide">
                            <SpellFacts s={s} />
                            <SrdText text={loc(s.text)} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {shown.length === 0 && <p className="muted small">{t('create.spells.nothing')}</p>}
          </div>
        </>
      )}
    </div>
  );
}

// ——— Шаг 7: итог ———

function SummaryStep({ d, srd, loc, go }: { d: CreationDraft; srd?: Srd; loc: (l?: Localized) => string; go: (s: Step) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const c = useMemo(() => buildCharacter(d, srd, lang), [d, srd, lang]);
  const s = useMemo(() => deriveSheet(c), [c]);
  const missing = missingChoices(d, srd);
  const warn: { text: string; step: Step }[] = [];
  if (!d.cls) warn.push({ text: t('create.warnClass'), step: 'class' });
  if (!c.info.species) warn.push({ text: t('create.warnSpecies'), step: 'origin' });
  if (!c.info.background) warn.push({ text: t('create.warnBackground'), step: 'origin' });
  if (!abilitiesComplete(d)) warn.push({ text: t(d.method === 'standard' ? 'create.warnStandard' : 'create.warnPoints'), step: 'abilities' });
  if (missing.classSkills) warn.push({ text: t('create.warnClassSkills', { count: missing.classSkills }), step: 'skills' });
  for (const key of missing.choices) {
    const slot = originChoices(d, srd).find((x) => x.key === key)!;
    warn.push({ text: `${loc(slot.label)}: ${t(`create.choose.${slot.kind}`, { count: slot.choose })}`, step: slot.kind === 'skill' ? 'skills' : 'origin' });
  }
  if (missing.spells.length) {
    const picks = spellChoices(d, srd, finalScores(d, srd), lang);
    for (const key of missing.spells) {
      const p = picks.find((x) => x.key === key)!;
      const left = Math.min(p.choose, p.from.length) - pickedSpells(d, p).length;
      warn.push({ text: `${loc(p.label)}: ${p.listChoice && !p.lists.length ? t('create.spells.pickList') : t(p.cantrips ? 'create.spells.leftCantrips' : 'create.spells.leftSpells', { count: left })}`, step: 'spells' });
    }
  }
  const skills = (SKILLS as readonly Skill[]).filter((k) => c.proficiencies.skills[k]);
  const line = (label: string, value: ReactNode) => <li>{label} <span className="stat">{value}</span></li>;

  return (
    <>
      {warn.length > 0 && (
        <div className="warn-box">
          <strong>{t('create.notFinished')}</strong>
          <ul>{warn.map((w, n) => <li key={n}>{w.text} <button className="link" onClick={() => go(w.step)}>{t('create.fix')}</button></li>)}</ul>
          <span className="small">{t('create.canFinishAnyway')}</span>
        </div>
      )}
      <div className="summary">
        <h3>{c.info.name || t('list.unnamed')}</h3>
        <p className="small">
          {[c.classes.map((x) => `${loc(x.entry.name)} ${x.level}${x.subclass ? ` (${loc(x.subclass.name)})` : ''}`).join(' / '), loc(c.info.species?.name), loc(c.info.background?.name)].filter(Boolean).join(' · ')}
          {' '}<em className="ed">{d.edition}</em>
        </p>
        <ul className="list">
          {line(t('sheet.hp'), s.hp.max.value)}
          {line(t('sheet.ac'), s.armorClass.value)}
          {line(t('sheet.initiative'), sign(s.initiative.value))}
          {line(t('sheet.speed'), `${c.movement.walk} ${t('create.ft')}`)}
          {line(t('sheet.pb'), `+${s.proficiencyBonus}`)}
        </ul>
        <div className="ability-summary">
          {ABILITIES.map((a) => (
            <div key={a} className="ab"><span className="small">{t(`abbr.${a}`)}</span><strong>{sign(s.abilities[a].modifier)}</strong><span className="muted small">{s.abilities[a].value}</span></div>
          ))}
        </div>
        <ul className="list">
          {line(t('create.saves'), c.proficiencies.saves.map((a) => t(`ability.${a}`)).join(', ') || '—')}
          {line(t('create.skills'), skills.map((k) => t(`skill.${k}`)).join(', ') || '—')}
          {c.proficiencies.languages.length > 0 && line(t('edit.languages'), c.proficiencies.languages.join(', '))}
          {c.proficiencies.tools.length > 0 && line(t('edit.tools'), c.proficiencies.tools.map((x) => x.name).join(', '))}
        </ul>
        {c.features.length > 0 && (
          <>
            <h3>{t('sheet.features')}</h3>
            <p className="small">{c.features.map((f) => loc(f.entry.name)).join(' · ')}</p>
          </>
        )}
        {c.spells.length > 0 && <p className="small">✦ {c.spells.map((x) => loc(x.entry.name)).join(', ')}</p>}
      </div>
      <p className="muted small">{t('create.afterHint')}</p>
    </>
  );
}

