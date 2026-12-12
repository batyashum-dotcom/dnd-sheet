import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Character, Localized } from '../model/schema';
import { deriveSheet, hitDice, longRestFull, parseRolls, restSummary, ruleEdition, shortRestWithRolls } from '../rules';
import { itemRegain } from '../content/srd/itemSpells';
import { useSheet } from './store';
import { useSrd } from './useSrd';

/**
 * Мастер отдыха (§4.5): что восстановится, траты Костей хитов на коротком отдыхе.
 * Кубики физические — игрок вводит выпавшие значения.
 */
export function RestWizard({ kind, character: c, onClose }: { kind: 'short' | 'long'; character: Character; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l?: Localized) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  const { shortRest, longRest } = useSheet();
  const [text, setText] = useState<Record<number, string>>({});
  // Заряды предметов: сколько вернуть (число с кубика или «все»). Предметы с «all» — сразу «все».
  const srd = useSrd(c.baseEdition);
  const charged = kind === 'long' ? c.inventory.filter((i) => i.charges && i.charges.used > 0) : [];
  const regainOf = (i: Character['inventory'][number]) => i.charges?.regain
    ?? (srd && i.entry.ref?.source === srd.source ? itemRegain(srd.byId.items.get(i.entry.ref.id)?.text?.en) : undefined);
  const [regainText, setRegainText] = useState<Record<string, string>>(
    () => Object.fromEntries(charged.filter((i) => i.charges?.regain === 'all').map((i) => [i.id, 'all'])),
  );
  const regain: Record<string, number | 'all'> = {};
  for (const [id, v] of Object.entries(regainText)) {
    if (v === 'all') regain[id] = 'all';
    else if (/^\d+$/.test(v.trim())) regain[id] = Number(v.trim());
  }
  const regainInvalid = Object.values(regainText).some((v) => v.trim() !== '' && v !== 'all' && !/^\d+$/.test(v.trim()));

  const s = useMemo(() => deriveSheet(c), [c]);
  const dice = hitDice(c);
  const con = s.abilities.con.modifier;
  const parsed = Object.fromEntries(dice.map(({ die }) => [die, parseRolls(text[die] ?? '', die)]));
  const tooMany = dice.filter(({ die, available }) => parsed[die]!.rolls.length > available).map((d) => d.die);
  const invalid = dice.some(({ die }) => parsed[die]!.error) || tooMany.length > 0;
  // В предпросмотр идут только корректные броски — иначе цифры обманывают.
  const rolls = Object.fromEntries(dice.map(({ die }) => [die, parsed[die]!.error ? [] : parsed[die]!.rolls]));

  const after = useMemo(
    () => (kind === 'short' ? shortRestWithRolls(c, rolls) : longRestFull(c, regain)),
    [c, kind, JSON.stringify(rolls), JSON.stringify(regain)], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const sum = restSummary(c, after);
  const maxAfter = kind === 'long' ? deriveSheet(after).hp.max.value : s.hp.max.value;
  const nothing = sum.hp[0] === sum.hp[1] && !sum.tempLost && sum.hitDice.every((h) => h.before === h.after)
    && !sum.slotsRestored && !sum.pactRestored && !sum.resources.length && sum.exhaustion[0] === sum.exhaustion[1] && !sum.deathSavesReset
    && !sum.charges.length;
  const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

  return (
    <section className="frame levelup rest" aria-labelledby="rest-title">
      <div className="section-head">
        <h2 id="rest-title">{t(kind === 'short' ? 'sheet.shortRest' : 'sheet.longRest')}</h2>
        <button className="link" onClick={onClose} aria-label={t('undo.dismiss')}>×</button>
      </div>

      {kind === 'short' && (
        <fieldset>
          <legend>{t('rest.hitDice')}</legend>
          {dice.length === 0 && <p className="muted small">{t('rest.noDice')}</p>}
          {dice.map(({ die, available, total }) => {
            const p = parsed[die]!;
            const heal = p.error ? 0 : p.rolls.reduce((a, r) => a + Math.max(0, r + con), 0);
            return (
              <div key={die} className="row wrap hd-row">
                <span className="hd">d{die} <span className="muted small">{t('rest.available', { n: available, total })}</span></span>
                <input className="grow" inputMode="numeric" value={text[die] ?? ''} disabled={available === 0}
                  onChange={(e) => setText((x) => ({ ...x, [die]: e.target.value }))}
                  placeholder={available ? t('rest.rollsPh', { die }) : t('rest.noneLeft')}
                  aria-label={t('rest.rollsFor', { die })} aria-invalid={p.error || tooMany.includes(die)} />
                {p.rolls.length > 0 && !p.error && <span className="stat">+{heal}</span>}
              </div>
            );
          })}
          <p className="muted small">{t('rest.diceHint', { con: signed(con) })}</p>
          {tooMany.length > 0 && <p className="warn small">{t('rest.tooMany')}</p>}
        </fieldset>
      )}

      {charged.length > 0 && (
        <fieldset>
          <legend>{t('rest.charges')}</legend>
          {charged.map((i) => {
            const ch = i.charges!;
            const hint = regainOf(i);
            const v = regainText[i.id] ?? '';
            const bad = v.trim() !== '' && v !== 'all' && !/^\d+$/.test(v.trim());
            return (
              <div key={i.id} className="row wrap hd-row">
                <span className="hd">{loc(i.entry.name)} <span className="muted small">{ch.max - ch.used}/{ch.max}
                  {hint ? ` · ${hint === 'all' ? t('rest.regainAll') : t('rest.regainDice', { dice: hint })}` : ''}</span></span>
                <input className="short" inputMode="numeric" value={v === 'all' ? '' : v} placeholder={v === 'all' ? t('rest.allShort') : hint && hint !== 'all' ? hint : '0'}
                  onChange={(e) => setRegainText((x) => ({ ...x, [i.id]: e.target.value }))}
                  aria-label={t('rest.regainFor', { name: loc(i.entry.name) })} aria-invalid={bad} />
                <button type="button" className="small" aria-pressed={v === 'all'}
                  onClick={() => setRegainText((x) => ({ ...x, [i.id]: v === 'all' ? '' : 'all' }))}>{t('rest.allShort')}</button>
              </div>
            );
          })}
          <p className="muted small">{t('rest.chargesHint')}</p>
        </fieldset>
      )}

      <div className="summary">
        <h3>{t('levelUp.changes')}</h3>
        {nothing ? <p className="muted">{t('rest.nothing')}</p> : (
          <ul className="list">
            {sum.hp[0] !== sum.hp[1] && <li>{t('sheet.hp')} <span className="stat">{sum.hp[0]} → {sum.hp[1]} / {maxAfter}</span></li>}
            {sum.tempLost > 0 && <li>{t('rest.tempLost')} <span className="stat">−{sum.tempLost}</span></li>}
            {sum.hitDice.filter((h) => h.before !== h.after).map((h) => (
              <li key={h.die}>{t('rest.hitDiceLine', { die: h.die })} <span className="stat">{h.before} → {h.after} / {h.total}</span></li>
            ))}
            {sum.slotsRestored > 0 && <li>{t('rest.slots')} <span className="stat">+{sum.slotsRestored}</span></li>}
            {sum.pactRestored > 0 && <li>{t('sheet.pact')} <span className="stat">+{sum.pactRestored}</span></li>}
            {sum.resources.length > 0 && <li>{t('sheet.resources')} <span className="stat">{sum.resources.map(loc).join(', ')}</span></li>}
            {sum.exhaustion[0] !== sum.exhaustion[1] && <li>{t('sheet.exhaustion')} <span className="stat">{sum.exhaustion[0]} → {sum.exhaustion[1]}</span></li>}
            {sum.deathSavesReset && <li>{t('rest.deathSaves')}</li>}
            {sum.charges.map((x, n) => (
              <li key={n}>{loc(x.name)} <span className="stat">{x.before} → {x.after} / {x.max}</span></li>
            ))}
          </ul>
        )}
        {kind === 'long' && (
          <p className="muted small">{t(ruleEdition(c, 'longRestHitDice') === '2024' ? 'rest.longHint2024' : 'rest.longHint2014')}</p>
        )}
      </div>

      <div className="row">
        <button className="primary" disabled={invalid || regainInvalid} onClick={() => {
          if (kind === 'short') shortRest(rolls);
          else longRest(regain);
          onClose();
        }}>{t('rest.apply')}</button>
        <button onClick={onClose}>{t('list.cancel')}</button>
      </div>
    </section>
  );
}
