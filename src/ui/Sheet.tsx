import { HeaderTools } from './SettingsPanel';
import { XpLine } from './XpLine';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ABILITIES, type Localized } from '../model/schema';
import { deriveSheet, localizeDamageType, proficiencyBonus, skillsByAbility } from '../rules';
import { Explain, Stat, usePartLabel } from './Breakdown';
import { BlockEditor, EditBlockButton, type Block } from './edit/BlockEditor';
import { DeathSaves } from './DeathSaves';
import { InspirationPanel } from './InspirationPanel';
import { InventoryPanel } from './InventoryPanel';
import { ProficienciesPanel } from './ProficienciesPanel';
import { NotesPanel } from './NotesPanel';
import type { Character, Resource } from '../model/schema';
import { missingClassResources, syncClassResources } from '../content/classResources';
import { newId } from '../model/factory';
import { downloadJson } from './download';
import { Editor } from './edit/Editor';
import { LevelUpWizard } from './LevelUpWizard';
import { SnapshotsPanel } from './SnapshotsPanel';
import { UndoToast } from './UndoToast';
import { ConditionsPanel } from './ConditionsPanel';
import { Portrait, PortraitEditor } from './Portrait';
import { RestWizard } from './RestWizard';
import { SheetLists } from './SheetLists';
import { useSheet } from './store';

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/**
 * Счётчик-«кружочки» для ячеек и ресурсов: закрашенные — доступны.
 * Нажатие на доступный кружок тратит, на потраченный — возвращает.
 */
function Pips({ total, used, onChange, label }: { total: number; used: number; onChange: (used: number) => void; label: string }) {
  const available = Math.max(0, total - used);
  if (total > 10) {
    return (
      <span className="counter" aria-label={label}>
        <button onClick={() => onChange(Math.min(total, used + 1))} disabled={available === 0} aria-label={`${label}: −1`}>−</button>
        <span className="stat">{available} / {total}</span>
        <button onClick={() => onChange(Math.max(0, used - 1))} disabled={used === 0} aria-label={`${label}: +1`}>+</button>
      </span>
    );
  }
  return (
    <span className="pips" role="group" aria-label={`${label}: ${available} / ${total}`}>
      {Array.from({ length: total }, (_, i) => {
        const filled = i < available;
        return (
          <button key={i} className={filled ? 'pip on' : 'pip'} aria-pressed={filled}
            aria-label={`${label} ${i + 1}`}
            onClick={() => onChange(filled ? used + 1 : used - 1)} />
        );
      })}
    </span>
  );
}

export function Sheet({ character: c }: { character: Character }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l: Localized | undefined) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  const { damage, heal, setExhaustion, update, mutate, saveState, exportFile, error, undo, redo, history } = useSheet();
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [showLevelUp, setShowLevelUp] = useState(false);
  const [showPortrait, setShowPortrait] = useState(false);
  const [rest, setRest] = useState<'short' | 'long' | null>(null);
  const [block, setBlock] = useState<Block | null>(null);
  const partLabel = usePartLabel();

  // Ctrl/Cmd+Z — отмена, Ctrl/Cmd+Shift+Z и Ctrl+Y — повтор.
  // В полях ввода оставляем родную отмену браузера (по буквам).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select, [contenteditable]')) return;
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);
  const s = useMemo(() => deriveSheet(c), [c]);
  const missingRes = useMemo(() => missingClassResources(c), [c]);
  // Панель хитов сверху появляется, когда блок хитов прокручен за край экрана.
  const [vitalsEl, vitalsRef] = useState<HTMLElement | null>(null);
  const [dockVisible, setDockVisible] = useState(false);
  useEffect(() => {
    if (!vitalsEl || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setDockVisible(!e!.isIntersecting && e!.boundingClientRect.top < 0));
    io.observe(vitalsEl);
    return () => io.disconnect();
  }, [vitalsEl]);
  const [hpInput, setHpInput] = useState('');
  // Новый персонаж без классов сразу открывается в редактировании.
  const [editing, setEditing] = useState(() => c.classes.length === 0);

  const applyHp = (kind: 'damage' | 'heal' | 'temp') => {
    const n = Math.abs(parseInt(hpInput, 10));
    if (!Number.isFinite(n) || n === 0) return;
    if (kind === 'damage') damage(n);
    else if (kind === 'heal') heal(n);
    else mutate((d) => { d.hp.temp = Math.max(d.hp.temp, n); }, { key: 'toast.temp', params: { n } });
    setHpInput('');
  };

  return (
    <main className="sheet">
      <nav className="topbar">
        <a href="#/" className="back">← {t('list.title')}</a>
        <span className={`save ${saveState}`}>{t(`save.${saveState}`)}</span>
        <button onClick={undo} disabled={history.past.length === 0} aria-label={t('undo.undo')} title={`${t('undo.undo')} (Ctrl/⌘+Z)`}>↶</button>
        <button onClick={redo} disabled={history.future.length === 0} aria-label={t('undo.redo')} title={`${t('undo.redo')} (Ctrl/⌘+Shift+Z)`}>↷</button>
        <button onClick={() => setShowSnapshots(!showSnapshots)} aria-pressed={showSnapshots}>{t('snapshots.title')}</button>
        <button className={editing ? 'primary' : ''} onClick={() => setEditing(!editing)} aria-pressed={editing}>
          {editing ? t('edit.done') : t('edit.edit')}
        </button>
        <button onClick={async () => { const f = await exportFile([c.id]); downloadJson(f.name, f.json); }}>
          {t('list.export')}
        </button>
        <HeaderTools />
      </nav>
      <header className="frame head">
        <div className="head-main">
        <Portrait name={c.info.name} src={c.info.portrait} classKey={c.classes[0]?.entry.ref?.id} size={72}
          onClick={() => setShowPortrait(true)} label={t('portrait.title')} />
        <div>
          <input
            className="name-input"
            value={c.info.name}
            placeholder={t('list.unnamed')}
            aria-label={t('list.name')}
            onChange={(e) => { const name = e.target.value; update((x) => ({ ...x, info: { ...x.info, name } })); }}
          />
          <div className="sub">
            <span className="ed base">{t('list.base')} {c.baseEdition}</span>
            {c.classes.map((cl) => (
              <span key={cl.id} className="cls">
                {loc(cl.entry.name)} {cl.level} <em className="ed">{cl.entry.edition}</em>
              </span>
            ))}
            <span>· {t('sheet.level')} {s.totalLevel} · {t('sheet.pb')}{' '}
              <Explain display={signed(s.proficiencyBonus)} title={t('sheet.pb')}
                rows={[{ label: t('part.totalLevel'), value: String(s.totalLevel) }]} total={signed(proficiencyBonus(Math.max(1, s.totalLevel)))}
                note={t('part.pbRule')} /></span>
            <button className="levelup-btn" onClick={() => setShowLevelUp(true)} disabled={showLevelUp}>+1 {t('sheet.level').toLowerCase()}</button>
          </div>
          <XpLine c={c} />
        </div>
        </div>
        {!editing && <EditBlockButton block="header" onEdit={setBlock} />}
      </header>

      {error && <p className="frame note error" role="alert">{error}</p>}
      {showPortrait && (
        <PortraitEditor current={c.info.portrait} name={c.info.name} onClose={() => setShowPortrait(false)}
          onSave={(url) => mutate((d) => { if (url) d.info.portrait = url; else delete d.info.portrait; },
            { key: url ? 'toast.portrait' : 'toast.portraitRemoved' })} />
      )}
      {showLevelUp && <LevelUpWizard character={c} onClose={() => setShowLevelUp(false)} />}
      {showSnapshots && <SnapshotsPanel onClose={() => setShowSnapshots(false)} />}
      {block && <BlockEditor block={block} onClose={() => setBlock(null)} />}
      <UndoToast />

      {editing ? <Editor /> : <>
      {!editing && dockVisible && (
        <div className="hp-dock" role="region" aria-label={t('sheet.quickBar')}>
          <div className="hp-dock-row">
            <span className="hp-dock-stat"><small>{t('sheet.hp')}</small> <b>{s.hp.current}/{s.hp.max.value}</b>{s.hp.temp > 0 && <small> +{s.hp.temp}</small>}</span>
            <span className="hp-dock-stat"><small>{t('sheet.ac')}</small> <b>{s.armorClass.value}</b></span>
            <input inputMode="numeric" value={hpInput} onChange={(e) => setHpInput(e.target.value)} placeholder="0" aria-label={t('sheet.hp')} />
            <button onClick={() => applyHp('damage')}>{t('sheet.damage')}</button>
            <button onClick={() => applyHp('heal')}>{t('sheet.heal')}</button>
          </div>
          <nav className="hp-dock-nav" aria-label={t('sheet.jumpTo')}>
            {([['sec-top', 'sheet.toTop'], ['sec-combat', 'sheet.attacks'], ['sec-spells', 'sheet.spells'], ['sec-inventory', 'sheet.inventory'], ['sec-features', 'sheet.features'], ['sec-notes', 'notes.title']] as const).map(([id, key]) => (
              <button key={id} onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{t(key)}</button>
            ))}
          </nav>
        </div>
      )}
      <section className="frame vitals" id="sec-top" ref={vitalsRef}>
        <EditBlockButton block="vitals" onEdit={setBlock} />
        <div className="box"><label>{t('sheet.ac')}</label><Stat c={s.armorClass} title={t('sheet.ac')} /></div>
        <div className="box"><label>{t('sheet.initiative')}</label><Stat c={s.initiative} sign title={t('sheet.initiative')} /></div>
        <div className="box">
          <label>{t('sheet.speed')}</label>
          {s.speed.walk && <Stat c={s.speed.walk} title={`${t('sheet.speed')}: ${t('speed.walk')}`} suffix={t('sheet.ft')} />}
          {(['fly', 'swim', 'climb', 'burrow'] as const).map((k) => s.speed[k] && (
            <span key={k} className="small">{t(`speed.${k}`)} <Stat c={s.speed[k]!} title={`${t('sheet.speed')}: ${t(`speed.${k}`)}`} suffix={t('sheet.ft')} /></span>
          ))}
        </div>
        <div className="box hp">
          <label>{t('sheet.hp')}</label>
          <span className="stat">
            {s.hp.current} / <Stat c={s.hp.max} title={t('part.hpMax')} />
            {s.hp.temp > 0 && <small> +{s.hp.temp}</small>}
          </span>
          {s.hitDice.length > 0 && (
            <span className="small hit-dice" title={t('sheet.hitDiceHint')}>
              {t('sheet.hitDice')}: {s.hitDice.map((h) => `${h.available}/${h.total} d${h.die}`).join(' · ')}
            </span>
          )}
          <div className="hp-controls">
            <input inputMode="numeric" value={hpInput} onChange={(e) => setHpInput(e.target.value)} placeholder="0" aria-label={t('sheet.hp')} />
            <button onClick={() => applyHp('damage')}>{t('sheet.damage')}</button>
            <button onClick={() => applyHp('heal')}>{t('sheet.heal')}</button>
            <button onClick={() => applyHp('temp')}>{t('sheet.temp')}</button>
          </div>
        </div>
      </section>

      <DeathSaves c={c} s={s} />

      <InspirationPanel c={c} />

      <ConditionsPanel c={c} s={s} />

      <section className="frame abilities">
        <EditBlockButton block="abilities" onEdit={setBlock} />
        {ABILITIES.map((a) => {
          const ab = s.abilities[a];
          const name = t(`ability.${a}`);
          return (
            <div key={a} className="box ability">
              <label>{name}</label>
              <Explain className="mod" display={signed(ab.modifier)} title={`${name}: ${t('part.modifier')}`}
                rows={[
                  ...ab.parts.map((p, i) => ({ label: partLabel(p), value: i === 0 ? String(p.value) : signed(p.value) })),
                  { label: t('part.score'), value: String(ab.value) },
                ]}
                total={signed(ab.modifier)} note={t('part.modRule', { score: ab.value, mod: signed(ab.modifier) })} />
              <Stat c={ab} title={name} />
            </div>
          );
        })}
      </section>

      <div className="cols">
        <section className="frame">
          <div className="section-head"><h2>{t('sheet.saves')}</h2><EditBlockButton block="proficiencies" onEdit={setBlock} /></div>
          <ul className="list">
            {ABILITIES.map((a) => (
              <li key={a}>
                <span className={s.saves[a].proficient ? 'dot on' : 'dot'} /> {t(`ability.${a}`)}
                {s.saves[a].disadvantage && <em className="dis">↓</em>}
                {s.saves[a].autoFail && <em className="dis" title={t('cond.autoFail')}>✗ {t('cond.autoFail')}</em>}
                <Stat c={s.saves[a]} sign title={`${t('sheet.save')}: ${t(`ability.${a}`)}`} />
              </li>
            ))}
          </ul>
          <div className="section-head"><h2>{t('sheet.skills')}</h2></div>
          {skillsByAbility().map((g) => (
            <div key={g.ability} className="skill-group">
              <h3>{t(`ability.${g.ability}`)} <span className="muted small">{signed(s.abilities[g.ability].modifier)}</span></h3>
              <ul className="list">
                {[...g.skills].sort((x, y) => t(`skill.${x}`).localeCompare(t(`skill.${y}`))).map((k) => (
                  <li key={k}>
                    <span className={`dot p${s.skills[k].proficiency * 2}`} /> {t(`skill.${k}`)}
                    {s.skills[k].disadvantage && <em className="dis">↓</em>}
                    <Stat c={s.skills[k]} sign title={t(`skill.${k}`)} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="passive">{t('sheet.passivePerception')}: <Stat c={s.passive.perception} title={t('sheet.passivePerception')} /></p>
        </section>

        <section className="frame combat" id="sec-combat">
          <div className="section-head"><h2>{t('sheet.attacks')}</h2><EditBlockButton block="attacks" onEdit={setBlock} /></div>
          {s.attacks.length === 0 && <p className="muted small">{t('sheet.noAttacks')}</p>}
          <ul className="list">
            {s.attacks.map((a) => (
              <li key={a.itemId}>
                {loc(a.name)} <Stat c={a.toHit} sign title={`${loc(a.name)}: ${t('part.toHit')}`} />{' '}
                <Explain className="dmg" display={`${a.damage} ${localizeDamageType(a.damageType, lang)}`} title={`${loc(a.name)}: ${t('part.damage')}`}
                  rows={[
                    { label: t('part.weaponDie'), value: a.damageDie },
                    ...a.damageParts.map((p) => ({ label: partLabel(p), value: signed(p.value) })),
                    ...(a.versatileDamage ? [{ label: t('part.versatile'), value: a.versatileDamage, muted: true }] : []),
                  ]}
                  total={a.damage} />
                {c.inventory.find((i) => i.id === a.itemId)?.note && <span className="entry-note">{c.inventory.find((i) => i.id === a.itemId)!.note}</span>}
              </li>
            ))}
            <li>
              {t('sheet.unarmed')} <Stat c={s.unarmed.toHit} sign title={`${t('sheet.unarmed')}: ${t('part.toHit')}`} />{' '}
              <Explain className="dmg" display={`${s.unarmed.damage} ${localizeDamageType('bludgeoning', lang)}`} title={`${t('sheet.unarmed')}: ${t('part.damage')}`}
                rows={[
                  ...(s.unarmed.damageDie ? [{ label: t('part.martialArts'), value: s.unarmed.damageDie }] : []),
                  ...s.unarmed.damageParts.map((p, i) => ({ label: partLabel(p), value: i === 0 && !s.unarmed.damageDie ? String(p.value) : signed(p.value) })),
                ]}
                total={s.unarmed.damage} />
              {s.unarmed.grappleShoveDC !== undefined && <span className="muted small"> · {t('sheet.grappleShoveDC', { dc: s.unarmed.grappleShoveDC })}</span>}
            </li>
          </ul>

          <div className="section-head"><h2>{t('sheet.spellcasting')}</h2><EditBlockButton block="spellcasting" onEdit={setBlock} /></div>
          {s.spellcasting.map((sc) => {
            const cls = loc(c.classes.find((cl) => cl.id === sc.classId)?.entry.name);
            return (
              <p key={sc.classId}>
                {cls}: {t('sheet.saveDC')} <Stat c={sc.saveDC} title={`${cls}: ${t('sheet.saveDC')}`} />,{' '}
                {t('sheet.spellAttack')} <Stat c={sc.attack} sign title={`${cls}: ${t('sheet.spellAttack')}`} />
              </p>
            );
          })}
          {s.slots.slots.length === 0 && s.slots.pact.count === 0 && <p className="muted">{t('sheet.noSlots')}</p>}
          <ul className="list">
            {s.slots.slots.map((n, i) => (
              <li key={i}>
                {t('sheet.slotLevel', { level: i + 1 })}
                <Pips total={n} used={Math.min(n, c.slotsUsed[String(i + 1)] ?? 0)} label={t('sheet.slotLevel', { level: i + 1 })}
                  onChange={(u) => mutate((d) => { d.slotsUsed[String(i + 1)] = Math.max(0, u); }, { key: 'toast.slot', params: { level: i + 1 } })} />
              </li>
            ))}
            {s.slots.pact.count > 0 && (
              <li>
                {t('sheet.pact')} ({t('sheet.slotLevel', { level: s.slots.pact.level })})
                <Pips total={s.slots.pact.count} used={Math.min(s.slots.pact.count, c.pactSlotsUsed)} label={t('sheet.pact')}
                  onChange={(u) => mutate((d) => { d.pactSlotsUsed = Math.max(0, u); }, { key: 'toast.pact' })} />
              </li>
            )}
          </ul>

          <div className="section-head"><h2>{t('sheet.resources')}</h2><EditBlockButton block="resources" onEdit={setBlock} /></div>
          {s.resources.length === 0 && missingRes === 0 && <p className="muted small">{t('sheet.noResources')}</p>}
          {missingRes > 0 && (
            <p className="small">
              <button onClick={() => mutate((d) => { syncClassResources(d.resources as Resource[], d as Character, newId); }, { key: 'toast.classResources', params: { n: missingRes } })}>
                + {t('edit.addClassResources', { n: missingRes })}
              </button>
            </p>
          )}
          <ul className="list">
            {s.resources.map((r) => (
              <li key={r.id}>
                {loc(c.resources.find((x) => x.id === r.id)?.name)}
                {r.error ? <span className="warn small">{t('edit.formulaError')}</span> : (
                  <Pips total={r.max} used={Math.min(r.max, r.used)} label={loc(c.resources.find((x) => x.id === r.id)?.name)}
                    onChange={(u) => mutate((d) => { const x = d.resources.find((y) => y.id === r.id); if (x) x.used = Math.max(0, u); },
                      { key: 'toast.resource', params: { name: loc(c.resources.find((x) => x.id === r.id)?.name) } })} />
                )}
              </li>
            ))}
          </ul>

          <h2>{t('sheet.exhaustion')}: {s.exhaustion.level}</h2>
          <div className="row">
            <button onClick={() => setExhaustion(s.exhaustion.level - 1)} aria-label={`${t('sheet.exhaustion')} −1`}>−</button>
            <button onClick={() => setExhaustion(s.exhaustion.level + 1)} aria-label={`${t('sheet.exhaustion')} +1`}>+</button>
          </div>

          <div className="row">
            <button onClick={() => setRest('short')}>{t('sheet.shortRest')}…</button>
            <button onClick={() => setRest('long')}>{t('sheet.longRest')}…</button>
          </div>
          {rest && <RestWizard key={rest} kind={rest} character={c} onClose={() => setRest(null)} />}
        </section>
      </div>
      <ProficienciesPanel c={c} onEdit={setBlock} />
      <InventoryPanel c={c} s={s} onEdit={setBlock} />
      <SheetLists c={c} onEdit={setBlock} />
      <NotesPanel c={c} onEdit={setBlock} />
      </>}
    </main>
  );
}
