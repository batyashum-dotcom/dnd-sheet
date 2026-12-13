import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CLASS_CATALOG, type ClassDef, type ClassKey } from '../content/classes';
import { classFeaturesAt, EXTRA_SOURCES, originsFor, type Srd, type SrdFeature, type StartGroup, type StartOption } from '../content/srd';
import { ABILITIES, SKILLS, type Ability, type CharacterClass, type Edition, type Localized, type Size, type Skill } from '../model/schema';
import {
  POINT_BUY_BUDGET, POINT_BUY_COST, STANDARD_ARRAY, abilitiesComplete, abilityModifier, backgroundAbilities, backgroundOf,
  buildCharacter, canRaise, creationClassChoices, missingClassPicks, classSkillOptions, featNoteRu, pickedSpells, spellChoices, deriveSheet, emptyScores, finalScores, fixedSkills, missingChoices,
  newDraft, speciesBonusChoice, categoryName, currentPicks, missingStartPicks, startGroups, originBonuses, originChoices, originTraitIds, pointBuySpent, speciesOf, subspeciesOf, unusedStandard,
  type AbilityMethod, type ChoiceSlot, type CreationDraft, type GroupPicks, type StartEquipPicks,
} from '../rules';
import { sheetHref } from './router';
import { ClassChoicesFields } from './ClassChoicesFields';
import { SpellPickGroup } from './SpellPickGroup';
import { SrdText } from './SrdText';
import { SubclassSelect } from './SubclassSelect';
import { useSettings } from './settings';
import { useSheet } from './store';
import { useSrd } from './useSrd';

/**
 * Мастер создания персонажа: шесть шагов, любой можно пропустить.
 * Черновик живёт в sessionStorage — перезагрузка страницы его не теряет.
 */
const STEPS = ['start', 'class', 'origin', 'abilities', 'skills', 'spells', 'equipment', 'summary'] as const;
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
    equipment: (() => {
      if (!d.equipment) return true;
      const key = d.cls?.kind === 'catalog' ? d.cls.key : undefined;
      const p = currentPicks(d.equipment, key, d.backgroundId);
      return (p.classGold === undefined ? missingStartPicks(startGroups(srd, 'classes', key), p.cls) : 0)
        + missingStartPicks(startGroups(srd, 'backgrounds', d.backgroundId), p.bg) === 0;
    })(),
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
        {step === 'equipment' && <EquipmentStep d={d} patch={patch} srd={srd} loc={loc} />}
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
              <SubclassSelect srd={srd} cls={def.key} value={d.subclassId ?? ''} label={t('edit.subclass')}
                onChange={(id) => patch({ subclassId: id || undefined })} empty={{ text: t('create.subclassLater') }} />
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
          <CreationClassChoices d={d} patch={patch} srd={srd} loc={loc} kind="fightingStyle" />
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
  const extra = useSettings((x) => x.extraSources);
  if (!srd) return <p className="muted">{t('srd.loading')}</p>;
  // Списки — без дополнительных источников, если они выключены; выбранное остаётся.
  const o = originsFor(srd.origins, extra);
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
              {s.src && <span className="src-tag">{EXTRA_SOURCES[s.src].name}</span>}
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
            <select value={d.subspeciesId ?? ''} onChange={(e) => patch({ subspeciesId: e.target.value || undefined, choices: {}, speciesBonusPicks: [] })}>
              <option value="">—</option>
              {subs.map((s) => <option key={s.id} value={s.id}>{loc(s.name)}{s.src && !sp.src ? ` · ${EXTRA_SOURCES[s.src].name}` : ''}</option>)}
            </select>
          </label>
        )}
        {(sp?.src || sub?.src) && (
          <>
            {sp?.text && loc(sp.text) && <details><summary className="small">{loc(sp.name)}</summary><SrdText text={loc(sp.text)} /></details>}
            {sub?.src && sub.text && loc(sub.text) && <details><summary className="small">{loc(sub.name)}</summary><SrdText text={loc(sub.text)} /></details>}
            <p className="muted small">{EXTRA_SOURCES[(sub?.src ?? sp?.src)!].name} · {EXTRA_SOURCES[(sub?.src ?? sp?.src)!].publisher} · OGL 1.0a</p>
            {sp?.src && sp.sizes.length > 1 && <p className="muted small">{t('create.extraSpeciesHint')}</p>}
          </>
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
              {b.src && <span className="src-tag">{EXTRA_SOURCES[b.src].name}</span>}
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
            {bg.text && loc(bg.text) && (
              <details><summary>{t('create.description')}</summary><SrdText text={loc(bg.text)} /></details>
            )}
            {bg.src && <p className="muted small">{EXTRA_SOURCES[bg.src].name} · {EXTRA_SOURCES[bg.src].publisher} · OGL 1.0a</p>}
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
  const bc = speciesBonusChoice(d, srd);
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
          {bc && (
            <div className="choice-group">
              <p className="small">{t('create.pickAbilities', { count: bc.choose, amount: bc.amount })} <span className="muted">({d.speciesBonusPicks.length}/{bc.choose})</span></p>
              <div className="chips">
                {bc.from.map((a) => {
                  const on = d.speciesBonusPicks.includes(a);
                  return (
                    <label key={a} className={`chip${on ? ' on' : ''}`}>
                      <input type="checkbox" checked={on} disabled={!on && d.speciesBonusPicks.length >= bc.choose}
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
      <CreationClassChoices d={d} patch={patch} srd={srd} loc={loc} kind="expertise" />
      <p className="muted small">{t('create.skillsHint')}</p>
    </>
  );
}

// ——— Шаг 6: заклинания ———

/** Боевой стиль или компетентность при создании, по уровням класса. */
function CreationClassChoices({ d, patch, srd, loc, kind }: { d: CreationDraft; patch: Patch; srd?: Srd; loc: (l?: Localized) => string; kind: 'fightingStyle' | 'expertise' }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const all = useMemo(() => creationClassChoices(d, srd, lang), [d, srd, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = all.map((g) => ({ ...g, options: g.options.filter((o) => o.kind === kind) })).filter((g) => g.options.length);
  if (!groups.length) return null;
  return (
    <>
      {groups.map((g) => {
        // Компетентность на 6-м уровне — не из навыков, выбранных для неё раньше.
        const elsewhere = Object.entries(d.classPicks ?? {}).filter(([l]) => Number(l) !== g.level).flatMap(([, p]) => p.expertise ?? []);
        const options = g.options.map((o) => (o.kind === 'expertise' ? { ...o, options: o.options.filter((s) => !elsewhere.includes(s)) } : o));
        return (
          <div key={g.level}>
            {groups.length > 1 && <p className="small muted">{t('create.atClassLevel', { level: g.level })}</p>}
            <ClassChoicesFields options={options} picks={d.classPicks?.[g.level]} loc={loc} name={`cr-${kind}-${g.level}`}
              onChange={(p) => patch((x) => ({ classPicks: { ...x.classPicks, [g.level]: { ...x.classPicks?.[g.level], ...p } } }))} />
          </div>
        );
      })}
    </>
  );
}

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
      {picks.map((p) => <SpellPickGroup key={p.key} p={p} picked={d} edition={d.edition} onSet={(key, ids) => patch((x) => ({ spells: { ...x.spells, [key]: ids } }))} srd={srd} loc={loc} taken={picks.filter((o) => o.key !== p.key).flatMap((o) => pickedSpells(d, o))} />)}
      {picks.length > 0 && <p className="muted small">{t('create.spells.hint')}</p>}
    </>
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
  for (const g of creationClassChoices(d, srd, lang)) {
    for (const o of g.options) {
      const left = missingClassPicks([o], d.classPicks?.[g.level]);
      if (left) warn.push({ text: o.kind === 'fightingStyle' ? t('levelUp.fightingStyle') : `${t('levelUp.expertise')}: ${t('create.choose.skill', { count: left })}`, step: o.kind === 'fightingStyle' ? 'class' : 'skills' });
    }
  }
  if (missing.spells.length) {
    const picks = spellChoices(d, srd, finalScores(d, srd), lang);
    for (const key of missing.spells) {
      const p = picks.find((x) => x.key === key)!;
      const left = Math.min(p.choose, p.from.length) - pickedSpells(d, p).length;
      warn.push({ text: `${loc(p.label)}: ${p.listChoice && !p.lists.length ? t('create.spells.pickList') : t(p.cantrips ? 'create.spells.leftCantrips' : 'create.spells.leftSpells', { count: left })}`, step: 'spells' });
    }
  }
  if (d.equipment) {
    const key = d.cls?.kind === 'catalog' ? d.cls.key : undefined;
    const p = currentPicks(d.equipment, key, d.backgroundId);
    const left = (p.classGold === undefined ? missingStartPicks(startGroups(srd, 'classes', key), p.cls) : 0)
      + missingStartPicks(startGroups(srd, 'backgrounds', d.backgroundId), p.bg);
    if (left) warn.push({ text: t('create.equip.left', { count: left }), step: 'equipment' });
  }
  const skills = (SKILLS as readonly Skill[]).filter((k) => c.proficiencies.skills[k]);
  const cur = c.currency;
  const coins = (['pp', 'gp', 'ep', 'sp', 'cp'] as const).filter((k) => cur[k]).map((k) => `${cur[k]} ${t(`coin.${k}`)}`).join(' ');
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
        {(c.inventory.length > 0 || coins) && (
          <>
            <h3>{t('create.step.equipment')}</h3>
            <p className="small">{[...c.inventory.map((x) => `${x.quantity > 1 ? `${x.quantity} × ` : ''}${loc(x.entry.name)}`), coins].filter(Boolean).join(' · ')}</p>
          </>
        )}
      </div>
      <p className="muted small">{t('create.afterHint')}</p>
    </>
  );
}


function EquipmentStep({ d, patch, srd, loc }: { d: CreationDraft; patch: Patch; srd?: Srd; loc: (l?: Localized) => string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const key = d.cls?.kind === 'catalog' ? d.cls.key : undefined;
  const clsGroups = startGroups(srd, 'classes', key);
  const bgGroups = startGroups(srd, 'backgrounds', d.backgroundId);
  const on = d.equipment !== undefined;
  const p = currentPicks(d.equipment ?? {}, key, d.backgroundId);
  const set = (x: Partial<StartEquipPicks>) => patch({ equipment: { ...p, ...x } });
  const itemName = (id: string) => loc(srd?.byId.items.get(id)?.name) || id;
  const clsName = key ? loc(CLASS_CATALOG[d.edition].find((x) => x.key === key)?.name) : '';
  const bgName = loc(srd?.origins.backgrounds.find((b) => b.id === d.backgroundId)?.name);

  if (!srd || (!clsGroups.length && !bgGroups.length)) return <p className="muted">{t('create.equip.none')}</p>;

  return (
    <>
      <div className="row wrap">
        <label className="radio-line"><input type="radio" checked={on} onChange={() => patch({ equipment: {} })} /> {t('create.equip.take')}</label>
        <label className="radio-line"><input type="radio" checked={!on} onChange={() => patch({ equipment: undefined })} /> {t('create.equip.skip')}</label>
      </div>
      {on && clsGroups.length > 0 && (
        <fieldset>
          <legend>{t('create.equip.fromClass', { name: clsName })}</legend>
          {d.edition === '2014' && (
            <div className="row wrap">
              <label className="radio-line"><input type="radio" checked={p.classGold === undefined} onChange={() => { const { classGold: _g, ...rest } = p; patch({ equipment: rest }); }} /> {t('create.equip.kit')}</label>
              <label className="radio-line"><input type="radio" checked={p.classGold !== undefined} onChange={() => set({ classGold: 0 })} /> {t('create.equip.goldInstead')}</label>
              {p.classGold !== undefined && (
                <input className="short" inputMode="numeric" value={p.classGold || ''} placeholder="0" aria-label={t('create.equip.goldAmount')}
                  onChange={(e) => set({ classGold: Math.max(0, parseInt(e.target.value, 10) || 0) })} />
              )}
              {p.classGold !== undefined && <span className="muted small">{t('create.equip.goldHint')}</span>}
            </div>
          )}
          {p.classGold === undefined && (
            <StartGroups groups={clsGroups} picks={p.cls ?? {}} onChange={(cls) => set({ cls })} itemName={itemName} lang={lang} name="cls" />
          )}
        </fieldset>
      )}
      {on && bgGroups.length > 0 && (
        <fieldset>
          <legend>{t('create.equip.fromBackground', { name: bgName })}</legend>
          <StartGroups groups={bgGroups} picks={p.bg ?? {}} onChange={(bg) => set({ bg })} itemName={itemName} lang={lang} name="bg" />
        </fieldset>
      )}
      <p className="muted small">{t('create.equip.hint')}</p>
    </>
  );
}

/** Группы набора: варианты (радио) и выбор предметов из категорий. */
function StartGroups({ groups, picks, onChange, itemName, lang, name }: {
  groups: StartGroup[]; picks: GroupPicks; onChange: (p: GroupPicks) => void;
  itemName: (id: string) => string; lang: 'ru' | 'en'; name: string;
}) {
  const { t } = useTranslation();
  const label = (o: StartOption) => [
    ...o.items.map((e) => ('cat' in e
      ? `${e.choose > 1 ? `${e.choose} × ` : ''}${categoryName(e.cat, lang)}`
      : `${e.n > 1 ? `${e.n} × ` : ''}${itemName(e.id)}`)),
    ...(o.gp ? [`${o.gp} ${t('coin.gp')}`] : []),
  ].join(', ');
  return (
    <div className="start-groups">
      {groups.map((g, gi) => {
        const p = picks[gi] ?? { opt: 0 };
        const o = g.options[p.opt] ?? g.options[0]!;
        const setPick = (ei: number, n: number, id: string) => {
          const cur = [...(p.picks?.[ei] ?? [])];
          cur[n] = id;
          onChange({ ...picks, [gi]: { ...p, picks: { ...p.picks, [ei]: cur.filter(Boolean) } } });
        };
        return (
          <div key={gi} className="start-group">
            {g.options.length > 1 ? g.options.map((x, oi) => (
              <label key={oi} className="radio-line">
                <input type="radio" name={`${name}-${gi}`} checked={p.opt === oi} onChange={() => onChange({ ...picks, [gi]: { opt: oi } })} />
                {' '}{label(x) || '—'}
              </label>
            )) : <p className="small">{label(o)}</p>}
            {o.items.map((e, ei) => ('cat' in e) && (
              <div key={ei} className="row wrap start-picks">
                {Array.from({ length: e.choose }, (_, n) => (
                  <select key={n} value={p.picks?.[ei]?.[n] ?? ''} aria-label={categoryName(e.cat, lang)}
                    onChange={(ev) => setPick(ei, n, ev.target.value)}>
                    <option value="">{t('create.equip.pick', { what: categoryName(e.cat, lang) })}</option>
                    {[...e.of].sort((a, b) => itemName(a).localeCompare(itemName(b))).map((id) => <option key={id} value={id}>{itemName(id)}</option>)}
                  </select>
                ))}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
