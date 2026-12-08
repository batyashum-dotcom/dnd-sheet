import { useTranslation } from 'react-i18next';
import { useSheet } from './store';

/** Тост после игрового действия: «Урон 12 · Отменить» (§4.16). */
export function UndoToast() {
  const { t } = useTranslation();
  const toast = useSheet((s) => s.toast);
  const undo = useSheet((s) => s.undo);
  const dismiss = useSheet((s) => s.dismissToast);
  if (!toast) return null;
  return (
    <div className="toast" role="status" key={toast.id}>
      <span>{t(toast.key, toast.params ?? {})}</span>
      <button className="link" onClick={undo}>{t('undo.undo')}</button>
      <button className="link" onClick={dismiss} aria-label={t('undo.dismiss')}>×</button>
    </div>
  );
}
