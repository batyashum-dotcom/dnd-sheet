import { HeaderTools } from './SettingsPanel';
import { XpLine } from './XpLine';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ABILITIES, type Localized } from '../model/schema';
import { deriveSheet, localizeDamageType, skillsByAbility, type Computed } from '../rules';
import type { Character } from '../model/schema';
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

/** Число с разбивкой в подсказке и отметкой, если значение изменено вручную. */
function Stat({ c, sign = false }: { c: Computed; sign?: boolean }) {
  const tip = c.parts.map((p) => `${p.label} ${signed(p.value)}`).join('\n');
  return (
    <span className={c.overridden ? 'stat overridden' : c.modified ? 'stat modified' : 'stat'} title={tip}>
      {sign ? signed(c.value) : c.value}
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
            <span>· {t('sheet.level')} {s.totalLevel} · {t('sheet.pb')} {signed(s.proficiencyBonus)}</span>
            <button className="levelup-btn" onClick={() => setShowLevelUp(true)} disabled={showLevelUp}>+1 {t('sheet.level').toLowerCase()}</button>
          </div>
          <XpLine c={c} />
        </div>
        </div>
        <HeaderTools />
      </header>

      {error && <p className="frame note error" role="alert">{error}</p>}
      {showPortrait && (
        <PortraitEditor current={c.info.portrait} name={c.info.name} onClose={() => setShowPortrait(false)}
          onSave={(url) => mutate((d) => { if (url) d.info.portrait = url; else delete d.info.portrait; },
            { key: url ? 'toast.portrait' : 'toast.portraitRemoved' })} />
      )}
      {showLevelUp && <LevelUpWizard character={c} onClose={() => setShowLevelUp(false)} />}
      {showSnapshots && <SnapshotsPanel onClose={() => setShowSnapshots(false)} />}
      <UndoToast />

      {editing ? <Editor /> : <>
      <section className="frame vitals">
        <div className="box"><label>{t('sheet.ac')}</label><Stat c={s.armorClass} /></div>
        <div className="box"><label>{t('sheet.initiative')}</label><Stat c={s.initiative} sign /></div>
        <div className="box">
          <label>{t('sheet.speed')}</label>
          {s.speed.walk && <span><Stat c={s.speed.walk} /> {t('sheet.ft')}</span>}
        </div>
        <div className="box hp">
          <label>{t('sheet.hp')}</label>
          <span className="stat">
            {s.hp.current} / <Stat c={s.hp.max} />
            {s.hp.temp > 0 && <small> +{s.hp.temp}</small>}
          </span>
          <div className="hp-controls">
            <input inputMode="numeric" value={hpInput} onChange={(e) => setHpInput(e.target.value)} placeholder="0" />
            <button onClick={() => applyHp('damage')}>{t('sheet.damage')}</button>
            <button onClick={() => applyHp('heal')}>{t('sheet.heal')}</button>
            <button onClick={() => applyHp('temp')}>{t('sheet.temp')}</button>
          </div>
          {s.hp.current === 0 && s.hp.max.value > 0 && (
            <div className="death-saves">
              <span>{t('sheet.deathSaves')}</span>
              <span>{t('sheet.successes')} <Pips total={3} used={3 - c.hp.deathSaves.successes} label={t('sheet.successes')}
                onChange={(u) => mutate((d) => { d.hp.deathSaves.successes = 3 - u; }, { key: 'toast.deathSave' })} /></span>
              <span>{t('sheet.failures')} <Pips total={3} used={3 - c.hp.deathSaves.failures} label={t('sheet.failures')}
                onChange={(u) => mutate((d) => { d.hp.deathSaves.failures = 3 - u; }, { key: 'toast.deathSave' })} /></span>
            </div>
          )}
        </div>
      </section>

      <ConditionsPanel c={c} s={s} />

      <section className="frame abilities">
        {ABILITIES.map((a) => (
          <div key={a} className="box ability">
            <label>{t(`ability.${a}`)}</label>
            <span className="mod">{signed(s.abilities[a].modifier)}</span>
            <Stat c={s.abilities[a]} />
          </div>
        ))}
      </section>

      <div className="cols">
        <section className="frame">
          <h2>{t('sheet.saves')}</h2>
          <ul className="list">
            {ABILITIES.map((a) => (
              <li key={a}>
                <span className={s.saves[a].proficient ? 'dot on' : 'dot'} /> {t(`ability.${a}`)}
                {s.saves[a].disadvantage && <em className="dis">↓</em>}
                {s.saves[a].autoFail && <em className="dis" title={t('cond.autoFail')}>✗ {t('cond.autoFail')}</em>}
                <Stat c={s.saves[a]} sign />
              </li>
            ))}
          </ul>
          <h2>{t('sheet.skills')}</h2>
          {skillsByAbility().map((g) => (
            <div key={g.ability} className="skill-group">
              <h3>{t(`ability.${g.ability}`)} <span className="muted small">{signed(s.abilities[g.ability].modifier)}</span></h3>
              <ul className="list">
                {[...g.skills].sort((x, y) => t(`skill.${x}`).localeCompare(t(`skill.${y}`))).map((k) => (
                  <li key={k}>
                    <span className={`dot p${s.skills[k].proficiency * 2}`} /> {t(`skill.${k}`)}
                    {s.skills[k].disadvantage && <em className="dis">↓</em>}
                    <Stat c={s.skills[k]} sign />
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="passive">{t('sheet.passivePerception')}: <Stat c={s.passive.perception} /></p>
        </section>

        <section className="frame">
          <h2>{t('sheet.attacks')}</h2>
          <ul className="list">
            {s.attacks.map((a) => (
              <li key={a.itemId}>
                {loc(a.name)} <Stat c={a.toHit} sign /> <span className="dmg">{a.damage} {localizeDamageType(a.damageType, lang)}</span>
              </li>
            ))}
          </ul>

          <h2>{t('sheet.spellcasting')}</h2>
          {s.spellcasting.map((sc) => (
            <p key={sc.classId}>
              {loc(c.classes.find((cl) => cl.id === sc.classId)?.entry.name)}: {t('sheet.saveDC')} <Stat c={sc.saveDC} />,{' '}
              {t('sheet.spellAttack')} <Stat c={sc.attack} sign />
            </p>
          ))}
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

          <h2>{t('sheet.resources')}</h2>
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
            <button onClick={() => setExhaustion(s.exhaustion.level - 1)}>−</button>
            <button onClick={() => setExhaustion(s.exhaustion.level + 1)}>+</button>
          </div>

          <p>{t('sheet.carried')}: {s.encumbrance.carried} / {s.encumbrance.capacity} lb</p>
          <div className="row">
            <button onClick={() => setRest('short')}>{t('sheet.shortRest')}…</button>
            <button onClick={() => setRest('long')}>{t('sheet.longRest')}…</button>
          </div>
          {rest && <RestWizard key={rest} kind={rest} character={c} onClose={() => setRest(null)} />}
        </section>
      </div>
      <SheetLists c={c} />
      </>}
    </main>
  );
}
