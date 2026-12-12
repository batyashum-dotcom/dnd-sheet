import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Character, Item, Localized } from '../model/schema';
import { coinsWeight, isSourceActive, type DerivedSheet } from '../rules';
import { Explain } from './Breakdown';
import { EditBlockButton, type Block } from './edit/BlockEditor';
import { useModifierSummary } from './edit/ModifiersEditor';
import { EntryText } from './SrdText';
import { useSheet } from './store';

const LOCATIONS = ['equipped', 'carried', 'pack', 'stored'] as const;
const COINS = ['pp', 'gp', 'ep', 'sp', 'cp'] as const;
const COIN_GP = { cp: 0.01, sp: 0.1, ep: 0.5, gp: 1, pp: 10 } as const;
const ATTUNE_MAX = 3;
const fmt = (n: number) => String(Math.round(n * 100) / 100);

/** Инвентарь на листе (§4.11): предметы по месту, деньги, вес. Правка — кнопкой ✎. */
export function InventoryPanel({ c, s, onEdit }: { c: Character; s: DerivedSheet; onEdit: (b: Block) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l?: Localized) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  const mutate = useSheet((x) => x.mutate);
  const summary = useModifierSummary();
  const [openId, setOpenId] = useState<string | null>(null);
  const enc = s.encumbrance;
  const attuned = c.inventory.filter((i) => i.attuned).length;
  const totalGp = COINS.reduce((sum, k) => sum + c.currency[k] * COIN_GP[k], 0);
  const groupWeight = (l: (typeof LOCATIONS)[number]) => c.inventory.filter((i) => i.location === l).reduce((w, i) => w + i.weight * i.quantity, 0);

  // Надеть/снять доспех или оружие — прямо с листа (меняет КД и атаки).
  const toggleEquip = (it: Item) =>
    mutate((d) => {
      const x = d.inventory.find((y) => y.id === it.id);
      if (x) x.location = x.location === 'equipped' ? 'carried' : 'equipped';
    }, { key: it.location === 'equipped' ? 'toast.unequipped' : 'toast.equipped', params: { name: loc(it.entry.name) } });

  const toggleAttune = (it: Item) =>
    mutate((d) => {
      const x = d.inventory.find((y) => y.id === it.id);
      if (x) x.attuned = !x.attuned;
    }, { key: it.attuned ? 'toast.unattuned' : 'toast.attuned', params: { name: loc(it.entry.name) } });

  const setCharges = (it: Item, used: number) =>
    mutate((d) => {
      const x = d.inventory.find((y) => y.id === it.id);
      if (x?.charges) x.charges.used = Math.max(0, Math.min(x.charges.max, used));
    }, { key: 'toast.charges', params: { name: loc(it.entry.name) } });

  return (
    <section className="frame inventory-panel" id="sec-inventory" aria-labelledby="inv-title">
      <div className="section-head">
        <h2 id="inv-title">{t('sheet.inventory')}</h2>
        <EditBlockButton block="inventory" onEdit={onEdit} />
      </div>

      <div className="coins-row" aria-label={t('sheet.money')}>
        {COINS.map((k) => (
          <span key={k} className={`coin ${k}${c.currency[k] ? '' : ' zero'}`}>
            <strong className="stat">{c.currency[k]}</strong> <span className="small">{t(`coin.${k}`)}</span>
          </span>
        ))}
        <Explain className="muted small" display={`≈ ${fmt(totalGp)} ${t('coin.gp')}`} title={t('sheet.money')}
          rows={COINS.filter((k) => c.currency[k]).map((k) => ({ label: `${c.currency[k]} ${t(`coin.${k}`)}`, value: `${fmt(c.currency[k] * COIN_GP[k])} ${t('coin.gp')}` }))}
          total={`${fmt(totalGp)} ${t('coin.gp')}`} note={t('inv.rates')} />
      </div>

      {c.inventory.length === 0 ? <p className="muted">{t('inv.empty')}</p> : LOCATIONS.map((l) => {
        const items = c.inventory.filter((i) => i.location === l);
        if (!items.length) return null;
        return (
          <div key={l} className="inv-group">
            <h3>{t(`location.${l}`)} <span className="muted small">{fmt(groupWeight(l))} {t('sheet.lb')}</span></h3>
            <ul className="list inv-items">
              {items.map((it) => {
                const fx = c.modifiers.filter((m) => m.sourceId === it.id);
                const active = isSourceActive(c, it.id);
                const hasText = Boolean(it.entry.ref || it.entry.text);
                const head = (
                  <span className="inv-name">
                    {loc(it.entry.name) || '—'}
                    {it.quantity !== 1 && <span className="muted"> ×{it.quantity}</span>}
                    {it.requiresAttunement && <em className={it.attuned ? 'attuned' : 'muted small'} title={t(it.attuned ? 'edit.attuned' : 'edit.requiresAttunement')}> ✦</em>}
                    {it.armor && <span className="muted small"> · {t('sheet.ac')} {it.armor.category === 'shield' ? `+${it.armor.baseAC}` : it.armor.baseAC}</span>}
                    {it.weapon && <span className="muted small"> · {it.weapon.damage}{it.weapon.magicBonus ? ` +${it.weapon.magicBonus}` : ''}</span>}
                  </span>
                );
                return (
                  <li key={it.id}>
                    <div className="inv-row">
                      {hasText ? (
                        <button className="link inv-toggle" aria-expanded={openId === it.id} onClick={() => setOpenId(openId === it.id ? null : it.id)}>
                          {head}
                        </button>
                      ) : head}
                      {it.charges && (
                        <span className="counter small" aria-label={t('inv.charges')}>
                          <button onClick={() => setCharges(it, it.charges!.used + 1)} disabled={it.charges.used >= it.charges.max} aria-label={`${t('inv.charges')} −1`}>−</button>
                          <span className="stat">{it.charges.max - it.charges.used}/{it.charges.max}</span>
                          <button onClick={() => setCharges(it, it.charges!.used - 1)} disabled={it.charges.used <= 0} aria-label={`${t('inv.charges')} +1`}>+</button>
                        </span>
                      )}
                      <span className="muted small inv-weight">{it.weight ? `${fmt(it.weight * it.quantity)} ${t('sheet.lb')}` : ''}</span>
                      {(it.armor || it.weapon || fx.length > 0 || it.requiresAttunement || c.spells.some((x) => x.item?.id === it.id)) && (
                        <button className="small inv-equip" onClick={() => toggleEquip(it)} aria-pressed={it.location === 'equipped'}>
                          {t(it.location === 'equipped' ? 'inv.unequip' : 'inv.equip')}
                        </button>
                      )}
                      {it.requiresAttunement && (
                        <button className="small inv-equip" onClick={() => toggleAttune(it)} aria-pressed={it.attuned}
                          disabled={!it.attuned && attuned >= ATTUNE_MAX}>
                          {t(it.attuned ? 'inv.unattune' : 'inv.attune')}
                        </button>
                      )}
                    </div>
                    {it.note && <p className="small entry-note">{it.note}</p>}
                    {fx.length > 0 && (
                      <p className={`small inv-fx${active ? '' : ' muted'}`}>
                        {active ? '✓ ' : ''}{fx.map(summary).join(', ')}
                        {!active && <> — {t(it.location !== 'equipped' ? 'inv.fxNeedEquip' : 'inv.fxNeedAttune')}</>}
                      </p>
                    )}
                    {openId === it.id && <div className="srd-detail"><EntryText entry={it.entry} kind="items" /></div>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      <p className="small inv-foot">
        {t('sheet.carried')}:{' '}
        <Explain display={`${fmt(enc.carried)} / ${fmt(enc.capacity)} ${t('sheet.lb')}`} title={t('sheet.carried')}
          className={enc.overCapacity ? 'stat warn' : 'stat'}
          rows={[
            ...(['equipped', 'carried', 'pack'] as const).filter((l) => groupWeight(l)).map((l) => ({ label: t(`location.${l}`), value: `${fmt(groupWeight(l))} ${t('sheet.lb')}` })),
            ...(c.settings.coinWeight && coinsWeight(c) ? [{ label: t('inv.coins'), value: `${fmt(coinsWeight(c))} ${t('sheet.lb')}` }] : []),
            ...(groupWeight('stored') ? [{ label: `${t('location.stored')} (${t('inv.notCounted')})`, value: `${fmt(groupWeight('stored'))} ${t('sheet.lb')}`, muted: true }] : []),
            { label: t('inv.capacity', { str: s.abilities.str.value }), value: `${fmt(enc.capacity)} ${t('sheet.lb')}` },
          ]}
          total={`${fmt(enc.carried)} ${t('sheet.lb')}`} />
        {' · '}{t('inv.attuned', { n: attuned, max: ATTUNE_MAX })}
        {attuned > ATTUNE_MAX && <span className="warn"> {t('inv.tooManyAttuned')}</span>}
      </p>
    </section>
  );
}
