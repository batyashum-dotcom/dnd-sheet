import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Srd, SrdItem } from '../../content/srd';
import { buildMagicItem, magicPlan } from '../../content/srd/magic';
import type { Item, Localized, Modifier } from '../../model/schema';
import { EntryText } from '../SrdText';
import { useModifierSummary } from './ModifiersEditor';

/**
 * Добавление магического предмета, которому нужна основа («Оружие +1» —
 * какое оружие?) или разновидность (Пояс силы великана — какого?).
 */
export function MagicItemSetup({ srd, item, onAdd, onCancel }: {
  srd: Srd; item: SrdItem; onAdd: (r: { item: Item; modifiers: Modifier[] }) => void; onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as 'ru' | 'en';
  const loc = (l?: Localized) => l?.[lang] ?? l?.en ?? l?.ru ?? '';
  const plan = useMemo(() => magicPlan(srd, item), [srd, item]);
  const bases = useMemo(() => [...plan.bases].sort((a, b) => loc(a.name).localeCompare(loc(b.name))), [plan, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const [baseId, setBaseId] = useState(bases.length === 1 ? bases[0]!.id : '');
  const [variantId, setVariantId] = useState('');
  const summary = useModifierSummary();
  const needBase = plan.base !== null && bases.length > 1;
  const ready = (!needBase || baseId) && (!plan.variants.length || variantId);
  const preview = ready ? buildMagicItem(srd, item, lang, { baseId, variantId }) : null;

  return (
    <div className="frame magic-setup" role="group" aria-label={loc(item.name)}>
      <h3>{loc(item.name)}</h3>
      {needBase && (
        <label className="field">
          <span>{t(`magic.base.${plan.base}`)}</span>
          <select value={baseId} onChange={(e) => setBaseId(e.target.value)} autoFocus>
            <option value="">—</option>
            {bases.map((b) => <option key={b.id} value={b.id}>{loc(b.name)}</option>)}
          </select>
        </label>
      )}
      {plan.variants.length > 0 && (
        <label className="field">
          <span>{t('magic.variant')}</span>
          <select value={variantId} onChange={(e) => setVariantId(e.target.value)} autoFocus={!needBase}>
            <option value="">—</option>
            {plan.variants.map((v) => <option key={v.id} value={v.id}>{loc(v.name)}</option>)}
          </select>
        </label>
      )}
      {preview && (
        <p className="small">
          <strong>{loc(preview.item.entry.name)}</strong>
          {preview.item.weapon && <> · {preview.item.weapon.damage}{preview.item.weapon.magicBonus ? ` · ${t('magic.weaponBonus', { n: preview.item.weapon.magicBonus })}` : ''}</>}
          {preview.item.armor && <> · {t('sheet.ac')} {preview.item.armor.category === 'shield' ? `+${preview.item.armor.baseAC}` : preview.item.armor.baseAC}</>}
          {preview.modifiers.length > 0 && <> · {preview.modifiers.map(summary).join(', ')}</>}
        </p>
      )}
      <details>
        <summary className="small">{t('magic.description')}</summary>
        <EntryText entry={{ ref: { source: srd.source, id: item.id }, edition: srd.edition, name: item.name }} kind="items" />
      </details>
      <div className="row">
        <button className="primary" disabled={!ready} onClick={() => preview && onAdd(preview)}>{t('magic.add')}</button>
        <button onClick={onCancel}>{t('magic.cancel')}</button>
      </div>
    </div>
  );
}
