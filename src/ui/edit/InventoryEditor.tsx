import { useMemo, useState } from 'react';
import { itemFromSrd, type Srd, type SrdItem } from '../../content/srd';
import { buildMagicItem, magicPlan, needsSetup } from '../../content/srd/magic';
import { itemKind, newItem, type ItemKind } from '../../model/factory';
import type { Item, Modifier, SpellEntry } from '../../model/schema';
import { itemCharges, itemSpells } from '../../content/srd/itemSpells';
import { useSrd } from '../useSrd';
import { deriveSheet } from '../../rules';
import { CheckField, ItemRow, NumField, Section, SelectField, TextField } from '../fields';
import { SrdPicker } from '../SrdPicker';
import { setLocalized, useEditor } from './context';
import { MagicItemSetup } from './MagicItemSetup';

const COINS = ['cp', 'sp', 'ep', 'gp', 'pp'] as const;
const LOCATIONS = ['equipped', 'carried', 'pack', 'stored'] as const;
const KINDS = ['gear', 'armor', 'weapon'] as const;
const ARMOR_CATS = ['light', 'medium', 'heavy', 'shield'] as const;
const PROPS = ['finesse', 'light', 'heavy', 'thrown', 'twoHanded', 'versatile', 'reach', 'ammunition', 'loading'] as const;
/** Кость урона: 1d8, 2d6, 1 (для фиксированного урона). */
export const DICE_RE = /^(\d+d(4|6|8|10|12|20)|\d+)$/;

export function InventoryEditor() {
  const { c, mutate, t, lang, loc } = useEditor();
  const s = useMemo(() => deriveSheet(c), [c]);
  const [open, setOpen] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);

  const edit = (id: string, fn: (i: Item) => void) =>
    mutate((d) => {
      const it = d.inventory.find((x) => x.id === id);
      if (it) fn(it as Item);
    });

  const [setup, setSetup] = useState<{ srd: Srd; item: SrdItem } | null>(null);
  const addMagic = ({ item, modifiers, spells }: { item: Item; modifiers: Modifier[]; spells: SpellEntry[] }) =>
    mutate((d) => { d.inventory.push(item); d.modifiers.push(...modifiers); d.spells.push(...spells); },
      spells.length
        ? { key: 'toast.addedItemSpells', params: { name: loc(item.entry.name), n: spells.length } }
        : { key: modifiers.length ? 'toast.addedMagic' : 'toast.added', params: { name: loc(item.entry.name), n: modifiers.length } });

  const add = (kind: ItemKind) => {
    const it = newItem(c.baseEdition, kind);
    mutate((d) => { d.inventory.push(it); });
    setOpen(it.id);
  };

  return (
    <Section
      title={t('edit.inventory')}
      actions={
        <span className="row">
          <button onClick={() => setPicker(true)}>{t('srd.fromSrd')}</button>
          {KINDS.map((k) => <button key={k} onClick={() => add(k)}>+ {t(`itemKind.${k}`)}</button>)}
        </span>
      }
    >
      {picker && (
        <SrdPicker kind="items" edition={c.baseEdition} onClose={() => setPicker(false)}
          onPick={(srd, i) => {
            if (i.magic) {
              // Магический предмет: эффекты становятся модификаторами; основу/разновидность спрашиваем.
              if (needsSetup(magicPlan(srd, i))) { setSetup({ srd, item: i }); setPicker(false); return; }
              addMagic(buildMagicItem(srd, i, lang));
              return;
            }
            const it = itemFromSrd(srd, i, lang);
            mutate((d) => {
              // Повторное добавление обычного предмета — увеличиваем количество.
              const same = !it.weapon && !it.armor ? d.inventory.find((x) => x.entry.ref?.id === i.id && x.entry.ref.source === srd.source) : undefined;
              if (same) same.quantity += 1;
              else d.inventory.push(it);
            }, { key: 'toast.added', params: { name: loc(i.name) } });
          }} />
      )}
      {setup && (
        <MagicItemSetup srd={setup.srd} item={setup.item} onCancel={() => setSetup(null)}
          onAdd={(r) => { addMagic(r); setSetup(null); }} />
      )}
      <div className="grid coins">
        {COINS.map((k) => (
          <NumField key={k} label={t(`coin.${k}`)} value={c.currency[k]} min={0} className="short"
            onChange={(v) => v !== undefined && mutate((d) => { d.currency[k] = v; })} />
        ))}
      </div>
      <p className="muted small">
        {t('sheet.carried')}: {s.encumbrance.carried} / {s.encumbrance.capacity} {t('sheet.lb')}
        {s.encumbrance.overCapacity && <strong className="warn"> · {t('edit.overCapacity')}</strong>}
      </p>

      {c.inventory.length === 0 && <p className="muted">{t('edit.noItems')}</p>}
      {c.inventory.map((it) => {
        const kind = itemKind(it);
        const expanded = open === it.id;
        return (
          <ItemRow key={it.id} removeLabel={t('edit.remove')} onRemove={() => {
            // Без вопроса: удаление отменяется из тоста или Cmd+Z.
            mutate((d) => {
              d.inventory = d.inventory.filter((x) => x.id !== it.id);
              // Модификаторы и заклинания удалённого предмета больше ни к чему не привязаны.
              d.modifiers = d.modifiers.filter((m) => m.sourceId !== it.id);
              d.spells = d.spells.filter((x) => x.item?.id !== it.id);
            }, { key: 'toast.removed', params: { name: loc(it.entry.name) || t('edit.item') } });
          }}>
            <TextField label={t(`itemKind.${kind}`)} value={loc(it.entry.name)} onChange={(v) => edit(it.id, (x) => setLocalized(x.entry.name, lang, v))} />
            <NumField label={t('edit.qty')} value={it.quantity} min={0} className="short" onChange={(v) => v !== undefined && edit(it.id, (x) => { x.quantity = v; })} />
            <NumField label={t('edit.weight')} value={it.weight} min={0} step={0.01} className="short" onChange={(v) => v !== undefined && edit(it.id, (x) => { x.weight = v; })} />
            <SelectField label={t('edit.location')} value={it.location} options={LOCATIONS.map((l) => ({ value: l, label: t(`location.${l}`) }))}
              onChange={(v) => edit(it.id, (x) => { x.location = v; })} />
            <button className="link toggle" onClick={() => setOpen(expanded ? null : it.id)} aria-expanded={expanded}>
              {expanded ? '▲' : '▼'} {t('edit.details')}
            </button>
            {expanded && (
              <div className="details">
                <TextField label={t('edit.note')} wide value={it.note ?? ''} placeholder={t('edit.itemNotePh')}
                  onChange={(v) => edit(it.id, (x) => { x.note = v || undefined; })} />
                {!it.entry.ref && (
                  <TextField label={t('edit.description')} wide value={loc(it.entry.text)}
                    onChange={(v) => edit(it.id, (x) => { x.entry.text ??= {}; setLocalized(x.entry.text, lang, v); })} />
                )}
                <div className="checks">
                  <CheckField label={t('edit.requiresAttunement')} checked={it.requiresAttunement}
                    onChange={(v) => edit(it.id, (x) => { x.requiresAttunement = v; if (!v) x.attuned = false; })} />
                  {it.requiresAttunement && (
                    <CheckField label={t('edit.attuned')} checked={it.attuned} onChange={(v) => edit(it.id, (x) => { x.attuned = v; })} />
                  )}
                </div>
                {it.armor && (
                  <div className="grid">
                    <SelectField label={t('edit.armorCategory')} value={it.armor.category} options={ARMOR_CATS.map((a) => ({ value: a, label: t(`armor.${a}`) }))}
                      onChange={(v) => edit(it.id, (x) => { x.armor!.category = v; })} />
                    <NumField label={it.armor.category === 'shield' ? t('edit.shieldBonus') : t('edit.baseAC')} value={it.armor.baseAC} min={0} max={30} className="short"
                      onChange={(v) => v !== undefined && edit(it.id, (x) => { x.armor!.baseAC = v; })} />
                    {it.armor.category === 'heavy' && (
                      <NumField label={t('edit.strRequirement')} value={it.armor.strRequirement} min={1} max={30} allowEmpty className="short"
                        onChange={(v) => edit(it.id, (x) => { x.armor!.strRequirement = v; })} />
                    )}
                    <CheckField label={t('edit.stealthDisadvantage')} checked={it.armor.stealthDisadvantage}
                      onChange={(v) => edit(it.id, (x) => { x.armor!.stealthDisadvantage = v; })} />
                  </div>
                )}
                {it.weapon && <WeaponFields item={it} edit={(fn) => edit(it.id, fn)} />}
                <div className="grid">
                  <NumField label={t('edit.chargesMax')} value={it.charges?.max} min={0} max={99} allowEmpty className="short"
                    onChange={(v) => edit(it.id, (x) => { if (!v) delete x.charges; else x.charges = { max: v, used: Math.min(x.charges?.used ?? 0, v) }; })} />
                </div>
                <ItemSpellsButton item={it} />
              </div>
            )}
          </ItemRow>
        );
      })}
      <p className="muted small">{t('edit.inventoryHint')}</p>
    </Section>
  );
}

/**
 * Предмет из SRD, добавленный раньше (или чьи заклинания удалили): кнопка добавляет
 * заклинания, которые из него сотворяются. Показывается, только если их нет в листе.
 */
function ItemSpellsButton({ item }: { item: Item }) {
  const { c, mutate, t, lang, loc } = useEditor();
  const srd = useSrd(item.entry.ref ? item.entry.edition : undefined);
  const raw = srd && item.entry.ref?.source === srd.source ? srd.byId.items.get(item.entry.ref.id) : undefined;
  if (!srd || !raw || c.spells.some((x) => x.item?.id === item.id)) return null;
  const spells = itemSpells(srd, raw, item, lang);
  if (!spells.length) return null;
  const charges = itemCharges(srd, raw);
  return (
    <button onClick={() => mutate((d) => {
      d.spells.push(...spells);
      const x = d.inventory.find((y) => y.id === item.id);
      if (x && !x.charges && charges) x.charges = charges;
    }, { key: 'toast.addedItemSpells', params: { name: loc(item.entry.name), n: spells.length } })}>
      ✦ {t('edit.addItemSpells', { n: spells.length })}
    </button>
  );
}

function WeaponFields({ item, edit }: { item: Item; edit: (fn: (i: Item) => void) => void }) {
  const { t } = useEditor();
  const w = item.weapon!;
  const [damage, setDamage] = useState(w.damage);
  const [versatile, setVersatile] = useState(w.versatileDamage ?? '');
  return (
    <div className="grid">
      <SelectField label={t('edit.weaponCategory')} value={w.category} options={(['simple', 'martial'] as const).map((x) => ({ value: x, label: t(`weaponCat.${x}`) }))}
        onChange={(v) => edit((x) => { x.weapon!.category = v; })} />
      <SelectField label={t('edit.weaponKind')} value={w.kind} options={(['melee', 'ranged'] as const).map((x) => ({ value: x, label: t(`weaponKind.${x}`) }))}
        onChange={(v) => edit((x) => { x.weapon!.kind = v; })} />
      <label className="field short">
        <span>{t('edit.damage')}</span>
        <input value={damage} aria-invalid={!DICE_RE.test(damage)} placeholder="1d8"
          onChange={(e) => { const v = e.target.value.trim(); setDamage(v); if (DICE_RE.test(v)) edit((x) => { x.weapon!.damage = v; }); }} />
      </label>
      <TextField label={t('edit.damageType')} value={w.damageType} onChange={(v) => edit((x) => { x.weapon!.damageType = v; })} />
      <NumField label={t('edit.magicBonus')} value={w.magicBonus} min={-5} max={5} className="short"
        onChange={(v) => v !== undefined && edit((x) => { x.weapon!.magicBonus = v; })} />
      <TextField label={t('edit.mastery')} value={w.mastery} onChange={(v) => edit((x) => { x.weapon!.mastery = v || undefined; })} />
      <div className="checks wide">
        <CheckField label={t('edit.weaponProficient')} checked={w.proficient} onChange={(v) => edit((x) => { x.weapon!.proficient = v; })} />
        {PROPS.map((p) => (
          <CheckField key={p} label={t(`weaponProp.${p}`)} checked={w.properties.includes(p)}
            onChange={(on) => edit((x) => {
              const props = x.weapon!.properties.filter((q) => q !== p);
              x.weapon!.properties = on ? [...props, p] : props;
              if (p === 'versatile' && !on) x.weapon!.versatileDamage = undefined;
            })} />
        ))}
      </div>
      {w.properties.includes('versatile') && (
        <label className="field short">
          <span>{t('edit.versatileDamage')}</span>
          <input value={versatile} aria-invalid={versatile !== '' && !DICE_RE.test(versatile)} placeholder="1d10"
            onChange={(e) => {
              const v = e.target.value.trim();
              setVersatile(v);
              if (v === '' || DICE_RE.test(v)) edit((x) => { x.weapon!.versatileDamage = v || undefined; });
            }} />
        </label>
      )}
    </div>
  );
}
