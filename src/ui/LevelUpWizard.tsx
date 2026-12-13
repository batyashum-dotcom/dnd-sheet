import { useMemo, useState } from 'react';
import { EXTRA_SOURCES, subclassesOf } from '../content/srd';
import { useSettings } from './settings';
import { SubclassSelect } from './SubclassSelect';
import { useTranslation } from 'react-i18next';
import { CLASS_CATALOG, type ClassKey } from '../content/classes';
import { ABILITIES, EDITIONS, type Ability, type Character, type CharacterClass, type Edition, type Localized } from '../model/schema';
import { pickedSpells, previewLevelUp, type AsiChoice, type ClassPicks, type LevelUpChoice, type LevelUpTarget } from '../rules';
import { ClassChoicesFields } from './ClassChoicesFields';
import { SpellPickGroup } from './SpellPickGroup';
import { SrdText } from './SrdText';
import { useSheet } from './store';
import { useSrd } from './useSrd';

type TargetMode = { kind: 'existing'; classId: string } | { kind: 'new' };
const HIT_DICE = [6, 8, 10, 12] as const;

/** Мастер повышения уровня (§4.7.1). Ничего не меняет до нажатия «Применить». */
export function LevelUpWizard({ character: c, onClose }: { character: Character; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l: Localized | undefined) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  const levelUp = useSheet((s) => s.levelUp);

  const [mode, setMode] = useState<TargetMode>(() =>
    c.classes[0] ? { kind: 'existing', classId: c.classes[0].id } : { kind: 'new' });
  const [edition, setEdition] = useState<Edition>(c.baseEdition);
  const [keyPick, setKey] = useState<ClassKey | 'custom'>('fighter');
  const [customName, setCustomName] = useState('');
  const [customDie, setCustomDie] = useState<CharacterClass['hitDie']>(8);
  const [hpMode, setHpMode] = useState<'average' | 'roll'>('average');
  const [roll, setRoll] = useState('');
  const [asiMode, setAsiMode] = useState<AsiChoice['mode']>('plus2');
  const [asiA, setAsiA] = useState<Ability>('str');
  const [asiB, setAsiB] = useState<Ability>('dex');
  const [feat, setFeat] = useState('');
  const [featId, setFeatId] = useState('');
  const [boonId, setBoonId] = useState('');
  const [classPicks, setClassPicks] = useState<ClassPicks>({});
  const [subclass, setSubclass] = useState('');
  const [subPick, setSubclassId] = useState<string | null>(null); // null — первый из SRD
  const [addProfs, setAddProfs] = useState(true);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [spellSel, setSpellSel] = useState<Record<string, string[]>>({});
  const [swaps, setSwaps] = useState<NonNullable<LevelUpChoice['swaps']>>({});
  const [busy, setBusy] = useState(false);

  // Мультикласс — только в класс, которого у персонажа ещё нет (в любой редакции):
  // повышать уже взятый класс нужно через его строку выше, иначе выйдет «Волшебник 5 + Волшебник 1».
  const taken = new Set(c.classes.map((cl) => cl.entry.ref?.id).filter(Boolean));
  const newClassOptions = CLASS_CATALOG[edition].filter((d) => !taken.has(d.key));
  const key: ClassKey | 'custom' = keyPick === 'custom' || newClassOptions.some((d) => d.key === keyPick)
    ? keyPick
    : newClassOptions[0]?.key ?? 'custom';

  const classEdition: Edition = mode.kind === 'existing'
    ? c.classes.find((x) => x.id === mode.classId)?.entry.edition ?? c.baseEdition
    : edition;
  const srd = useSrd(classEdition);
  // Заклинания расы берутся из справочника редакции расы (может отличаться от редакции класса).
  const speciesSrd = useSrd(c.info.species?.edition ?? classEdition);

  const classKey = mode.kind === 'existing'
    ? c.classes.find((x) => x.id === mode.classId)?.entry.ref?.id
    : key;
  const extraSources = useSettings((x) => x.extraSources);
  const srdSubs = srd && srd.edition === classEdition && classKey ? subclassesOf(srd, classKey, extraSources) : [];
  const subclassId = subPick ?? srdSubs[0]?.id ?? '';

  const target: LevelUpTarget = mode.kind === 'existing'
    ? mode
    : key === 'custom'
      ? { kind: 'custom', edition, name: { [lang]: customName.trim() || t('levelUp.customClass') }, hitDie: customDie }
      : { kind: 'catalog', edition, key };

  const rollValue = Number(roll);
  const asi: AsiChoice = asiMode === 'plus2' ? { mode: 'plus2', ability: asiA }
    : asiMode === 'plus1x2' ? { mode: 'plus1x2', abilities: [asiA, asiB] }
    : { mode: 'feat', name: feat, ...(featId ? { featId } : {}) };
  const choice: LevelUpChoice = {
    target,
    hp: hpMode === 'roll' && Number.isInteger(rollValue) && rollValue >= 1 ? { mode: 'roll', value: rollValue } : { mode: 'average' },
    asi,
    subclass,
    ...(subclassId ? { subclassId } : {}),
    skipFeatures: skipped,
    addProficiencies: addProfs,
    spells: spellSel,
    swaps,
    classPicks,
    ...(boonId ? { epicBoonId: boonId } : {}),
  };
  const p = useMemo(() => previewLevelUp(c, choice, srd, speciesSrd, lang), [c, srd, speciesSrd, lang, JSON.stringify(choice)]); // eslint-disable-line react-hooks/exhaustive-deps

  const missing = p.spellPicks.reduce((n, pk) => n + Math.max(0, Math.min(pk.choose, pk.from.length) - pickedSpells(choice, pk).length), 0);
  const rollInvalid = hpMode === 'roll' && !p.isFirstClass && !(Number.isInteger(rollValue) && rollValue >= 1 && rollValue <= p.hp.dieMax);
  const customInvalid = mode.kind === 'new' && key === 'custom' && !customName.trim();
  const profList = p.gains ? [
    ...(p.saves ?? []).map((a) => `${t('target.save')}: ${t(`ability.${a}`)}`),
    ...p.gains.armor.map((a) => t(`armor.${a}`)),
    ...p.gains.weapons.map((w) => (typeof w === 'string' ? t(`weaponCat.${w}`) : loc(w))),
  ] : [];
  const slotsText = (s: number[]) => s.map((n, i) => `${i + 1}:${n}`).join(' · ') || '—';

  return (
    <section className="frame levelup" aria-labelledby="levelup-title">
      <div className="section-head">
        <h2 id="levelup-title">{t('levelUp.title', { level: p.total.after })}</h2>
        <button className="link" onClick={onClose} aria-label={t('undo.dismiss')}>×</button>
      </div>

      <fieldset>
        <legend>{t('levelUp.which')}</legend>
        {c.classes.map((cl) => (
          <label key={cl.id} className="radio-line">
            <input type="radio" name="lu-target" checked={mode.kind === 'existing' && mode.classId === cl.id}
              onChange={() => setMode({ kind: 'existing', classId: cl.id })} />
            {loc(cl.entry.name)} {cl.level} → {cl.level + 1} <em className="ed">{cl.entry.edition}</em>
          </label>
        ))}
        <label className="radio-line">
          <input type="radio" name="lu-target" checked={mode.kind === 'new'} onChange={() => setMode({ kind: 'new' })} />
          {c.classes.length ? t('levelUp.newClass') : t('levelUp.firstClass')}
        </label>
        {mode.kind === 'new' && (
          <div className="grid indent">
            <label className="field"><span>{t('edit.edition')}</span>
              <select value={edition} onChange={(e) => setEdition(e.target.value as Edition)}>
                {EDITIONS.map((e) => <option key={e} value={e}>{e}</option>)}
              </select>
            </label>
            <label className="field"><span>{t('edit.class')}</span>
              <select value={key} onChange={(e) => setKey(e.target.value as ClassKey | 'custom')}>
                {newClassOptions.map((d) => <option key={d.key} value={d.key}>{loc(d.name)} (d{d.hitDie})</option>)}
                <option value="custom">{t('levelUp.customClass')}…</option>
              </select>
            </label>
            {key === 'custom' && (
              <>
                <label className="field"><span>{t('levelUp.customName')}</span>
                  <input value={customName} onChange={(e) => setCustomName(e.target.value)} aria-invalid={customInvalid} />
                </label>
                <label className="field"><span>{t('edit.hitDie')}</span>
                  <select value={customDie} onChange={(e) => setCustomDie(Number(e.target.value) as CharacterClass['hitDie'])}>
                    {HIT_DICE.map((h) => <option key={h} value={h}>d{h}</option>)}
                  </select>
                </label>
              </>
            )}
          </div>
        )}
      </fieldset>

      {p.multiclassIssues.length > 0 && (
        <div className="warn-box" role="alert">
          <strong>{t('levelUp.multiclassWarn')}</strong>
          <ul>
            {p.multiclassIssues.map((m, i) => (
              <li key={i}>{loc(m.className)}: {m.abilities.map((a) => `${t(`ability.${a}`)} 13`).join(', ')}</li>
            ))}
          </ul>
          <span className="small">{t('levelUp.multiclassHint')}</span>
        </div>
      )}
      {p.over20 && <p className="warn">{t('edit.levelOver20', { level: p.total.after })}</p>}

      <fieldset>
        <legend>{t('levelUp.hp')}</legend>
        {p.isFirstClass ? (
          <p className="muted small">{t('levelUp.hpFirst', { die: p.hp.dieMax })}</p>
        ) : (
          <div className="row wrap">
            <label className="radio-line"><input type="radio" name="lu-hp" checked={hpMode === 'average'} onChange={() => setHpMode('average')} />
              {t('levelUp.hpAverage', { value: p.hp.dieMax / 2 + 1 })}</label>
            <label className="radio-line"><input type="radio" name="lu-hp" checked={hpMode === 'roll'} onChange={() => setHpMode('roll')} />
              {t('levelUp.hpRoll', { die: p.hp.dieMax })}</label>
            {hpMode === 'roll' && (
              <input className="short-input" inputMode="numeric" value={roll} onChange={(e) => setRoll(e.target.value)}
                aria-label={t('levelUp.hpRoll', { die: p.hp.dieMax })} aria-invalid={rollInvalid} placeholder={`1–${p.hp.dieMax}`} autoFocus />
            )}
          </div>
        )}
      </fieldset>

      <div className="summary">
        <h3>{t('levelUp.changes')}</h3>
        <ul className="list">
          <li>{t('sheet.level')} <span className="stat">{p.total.before} → {p.total.after}</span></li>
          <li>{t('levelUp.classLevel', { name: loc(p.className) })} <span className="stat">{p.newClassLevel}</span></li>
          {p.pb.after !== p.pb.before && <li className="hl">{t('sheet.pb')} <span className="stat">+{p.pb.before} → +{p.pb.after}</span></li>}
          <li>{t('sheet.hp')} <span className="stat">{p.hp.maxBefore} → {p.hp.maxAfter} (+{p.hp.gain})</span></li>
          {slotsText(p.slots.after) !== slotsText(p.slots.before) && (
            <li className="hl">{t('sheet.slots')} <span className="stat">{slotsText(p.slots.before)} → {slotsText(p.slots.after)}</span></li>
          )}
          {p.slots.pactAfter.join() !== p.slots.pactBefore.join() && (
            <li className="hl">{t('sheet.pact')} <span className="stat">{p.slots.pactBefore[0]}×{p.slots.pactBefore[1]} → {p.slots.pactAfter[0]}×{p.slots.pactAfter[1]}</span></li>
          )}
        </ul>
        {p.features.length > 0 && (
          <>
            <h3>{t('levelUp.newFeatures')}</h3>
            <ul className="list features-gain">
              {p.features.map((f) => (
                <li key={f.id}>
                  <label className="check">
                    <input type="checkbox" checked={!skipped.includes(f.id)}
                      onChange={(e) => setSkipped((x) => (e.target.checked ? x.filter((id) => id !== f.id) : [...x, f.id]))} />
                    <span>{loc(f.name)} {f.sub && <em className="muted small">({t('levelUp.fromSubclass')})</em>}</span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
        {srd && p.spellPicks.length > 0 && (
          <div className="levelup-spells">
            <h3>{t('levelUp.newSpells')}</h3>
            {p.spellPicks.map((pk) => (
              <SpellPickGroup key={pk.key} p={pk} picked={choice} edition={classEdition} srd={srd} loc={loc}
                onSet={(key, ids) => setSpellSel((x) => ({ ...x, [key]: ids }))}
                taken={p.spellPicks.filter((o) => o.key !== pk.key).flatMap((o) => pickedSpells(choice, o))} />
            ))}
            {missing > 0 && <p className="muted small">{t('levelUp.spellsLeft', { count: missing })}</p>}
          </div>
        )}
        {srd && p.swaps.length > 0 && (
          <div className="levelup-swaps">
            <h3>{t('levelUp.swapTitle')}</h3>
            <p className="muted small">{t('levelUp.swapHint')}</p>
            {p.swaps.map((o) => {
              const sw = swaps[o.kind] ?? {};
              const pickedNow = new Set(p.spellPicks.flatMap((pk) => pickedSpells(choice, pk)));
              const levels = [...new Set(o.from.map((id) => srd.byId.spells.get(id)!.level))];
              const set = (patch: { remove?: string; add?: string }) => setSwaps((x) => ({ ...x, [o.kind]: { ...x[o.kind], ...patch } }));
              return (
                <div key={o.kind} className="swap-row">
                  <label className="field">
                    <span>{t(o.kind === 'cantrip' ? 'levelUp.swapCantripOut' : 'levelUp.swapSpellOut')}</span>
                    <select value={sw.remove ?? ''} onChange={(e) => set({ remove: e.target.value || undefined })}>
                      <option value="">{t('levelUp.swapNone')}</option>
                      {o.known.map((x) => <option key={x.id} value={x.id}>{loc(x.entry.name)}{x.level ? ` (${x.level})` : ''}</option>)}
                    </select>
                  </label>
                  <label className="field">
                    <span>{t('levelUp.swapIn')}</span>
                    <select value={sw.add ?? ''} disabled={!sw.remove} onChange={(e) => set({ add: e.target.value || undefined })}>
                      <option value="">—</option>
                      {levels.map((lvl) => (
                        <optgroup key={lvl} label={lvl === 0 ? t('srd.cantrip') : t('sheet.slotLevel', { level: lvl })}>
                          {o.from.filter((id) => srd.byId.spells.get(id)!.level === lvl).map((id) => (
                            <option key={id} value={id} disabled={pickedNow.has(id)}>{loc(srd.byId.spells.get(id)!.name)}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                </div>
              );
            })}
          </div>
        )}
        {p.subclassSpells.length > 0 && (
          <>
            <h3>{t('levelUp.subclassSpells')}</h3>
            <p className="small">
              {p.subclassSpells.map((x) => loc(x.name)).join(', ')}
              <span className="muted"> · {t('levelUp.subclassSpellsHint')}</span>
            </p>
          </>
        )}
        {p.speciesSpells.length > 0 && (
          <>
            <h3>{t('levelUp.speciesSpells', { species: loc(c.info.species?.name) })}</h3>
            <ul className="list">
              {p.speciesSpells.map((x) => (
                <li key={x.spell.id}>
                  ✦ {loc(x.spell.name)}
                  <span className="muted small">{x.spell.level === 0 ? t('srd.cantrip') : t('sheet.slotLevel', { level: x.spell.level })}
                    {x.uses ? ` · ${t('levelUp.freeUses', { n: x.uses === 'PB' ? t('levelUp.pbTimes') : x.uses })}` : ''}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {p.newSpellLevel && <p className="hl">✦ {t(p.spellPicks.length ? 'levelUp.newSpellLevelShort' : 'levelUp.newSpellLevel', { level: p.newSpellLevel })}</p>}
      </div>

      {p.subclassDue && (
        <fieldset>
          <legend>✦ {t(p.newClassLevel === p.def?.subclassLevel ? 'levelUp.subclass' : 'levelUp.subclassLate')}</legend>
          {srdSubs.length > 0 && classKey && (
            <SubclassSelect srd={srd} cls={classKey} value={subclassId} onChange={setSubclassId} label={t('edit.subclass')}
              empty={{ text: t('levelUp.subclassOther'), last: true }} />
          )}
          {!subclassId && (
            <input value={subclass} onChange={(e) => setSubclass(e.target.value)} placeholder={t('levelUp.subclassPh')} aria-label={t('edit.subclass')} />
          )}
        </fieldset>
      )}

      {p.asi && (
        <fieldset>
          <legend>✦ {t(p.def?.edition === '2024' ? 'levelUp.asi2024' : 'levelUp.asi')}</legend>
          <div className="row wrap">
            {(['plus2', 'plus1x2', 'feat'] as const).map((m) => (
              <label key={m} className="radio-line">
                <input type="radio" name="lu-asi" checked={asiMode === m} onChange={() => setAsiMode(m)} />{t(`levelUp.asiMode.${m}`)}
              </label>
            ))}
          </div>
          <div className="row wrap">
            {asiMode !== 'feat' && (
              <select value={asiA} onChange={(e) => setAsiA(e.target.value as Ability)} aria-label={t('target.ability')}>
                {ABILITIES.map((a) => <option key={a} value={a}>{t(`ability.${a}`)}</option>)}
              </select>
            )}
            {asiMode === 'plus1x2' && (
              <select value={asiB} onChange={(e) => setAsiB(e.target.value as Ability)} aria-label={t('target.ability')}>
                {ABILITIES.map((a) => <option key={a} value={a}>{t(`ability.${a}`)}</option>)}
              </select>
            )}
            {asiMode === 'feat' && p.feats.length > 0 && (
              <select value={featId} onChange={(e) => setFeatId(e.target.value)} aria-label={t('levelUp.asiMode.feat')}>
                <option value="">{t('levelUp.customFeat')}</option>
                {p.feats.filter((f) => extraSources || !f.src).map((f) => <option key={f.id} value={f.id}>{loc(f.name)}{f.src ? ` · ${EXTRA_SOURCES[f.src].name}` : ''}</option>)}
              </select>
            )}
            {asiMode === 'feat' && !featId && (
              <input className="grow" value={feat} onChange={(e) => setFeat(e.target.value)} placeholder={t('levelUp.featPh')} aria-label={t('levelUp.asiMode.feat')} />
            )}
          </div>
          {asiMode === 'feat' && featId && (() => {
            const f = p.feats.find((x) => x.id === featId);
            return f ? <details className="small"><summary>{t('create.spells.about')}</summary><SrdText text={loc(f.text)} /></details> : null;
          })()}
          {asiMode === 'feat' && featId && <p className="muted small">{t('levelUp.featManual')}</p>}
          {p.asiOver20.length > 0 && <p className="warn small">{t('levelUp.over20', { list: p.asiOver20.map((a) => t(`ability.${a}`)).join(', ') })}</p>}
        </fieldset>
      )}
      {p.epicBoon && <p className="hl">✦ {t('levelUp.epicBoon')}</p>}
      {p.boons.length > 0 && (
        <fieldset>
          <legend>✦ {t('levelUp.epicBoonPick')}</legend>
          <select value={boonId} onChange={(e) => setBoonId(e.target.value)} aria-label={t('levelUp.epicBoonPick')}>
            <option value="">—</option>
            {p.boons.map((f) => <option key={f.id} value={f.id}>{loc(f.name)}</option>)}
          </select>
          {boonId && (() => {
            const f = p.boons.find((x) => x.id === boonId);
            return f ? <details className="small"><summary>{t('create.spells.about')}</summary><SrdText text={loc(f.text)} /></details> : null;
          })()}
        </fieldset>
      )}
      {p.classChoices.length > 0 && (
        <fieldset className="levelup-class-choices">
          <legend>✦ {t('levelUp.classChoices')}</legend>
          <ClassChoicesFields options={p.classChoices} picks={classPicks} onChange={setClassPicks} loc={loc} name="lu" />
        </fieldset>
      )}

      {p.gains && (
        <fieldset>
          <legend>{t(p.isFirstClass ? 'levelUp.startProfs' : 'levelUp.multiclassProfs')}</legend>
          {profList.length > 0 ? (
            <label className="check">
              <input type="checkbox" checked={addProfs} onChange={(e) => setAddProfs(e.target.checked)} />
              <span>{profList.join(', ')}</span>
            </label>
          ) : <p className="muted small">{t('levelUp.noProfs')}</p>}
          {(p.gains.skills || p.gains.tools) && (
            <p className="muted small">
              {t('levelUp.remindChoose')}{' '}
              {[p.gains.skills ? t('levelUp.skills', { count: p.gains.skills }) : null, p.gains.tools ? loc(p.gains.tools) : null].filter(Boolean).join(', ')}
            </p>
          )}
        </fieldset>
      )}

      <p className="muted small">{!p.def ? t('levelUp.customHint') : srd && srd.edition === classEdition ? t('levelUp.featuresSrdHint') : t('levelUp.featuresHint')}</p>

      <div className="row">
        <button className="primary" disabled={busy || rollInvalid || customInvalid} onClick={async () => {
          setBusy(true);
          await levelUp(choice, lang, srd, speciesSrd);
          onClose();
        }}>{t('levelUp.apply')}</button>
        <button onClick={onClose}>{t('list.cancel')}</button>
      </div>
    </section>
  );
}
