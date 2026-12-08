import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';

/**
 * Свои окна подтверждения вместо window.confirm (§6.3): в стиле пергамента,
 * с понятными кнопками, работают одинаково на телефоне и в установленном PWA.
 */
export interface ConfirmOptions {
  message: string;
  /** Подпись кнопки «да». По умолчанию «ОК». */
  confirm?: string;
  /** Подпись кнопки «нет». По умолчанию «Отмена». */
  cancel?: string;
  /** Действие разрушительное — кнопка «да» красная. */
  danger?: boolean;
}

interface Pending extends ConfirmOptions { resolve: (ok: boolean) => void }

const useConfirmStore = create<{ pending: Pending | null }>(() => ({ pending: null }));

/** Спросить пользователя; true — нажал «да». Esc и клик мимо окна — «нет». */
export function askConfirm(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    useConfirmStore.getState().pending?.resolve(false); // предыдущий вопрос закрываем как «нет»
    useConfirmStore.setState({ pending: { ...opts, resolve } });
  });
}

export function ConfirmHost() {
  const { t } = useTranslation();
  const pending = useConfirmStore((s) => s.pending);
  const okRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!pending) return;
    // Фокус на безопасный вариант у опасных действий, иначе — на «да».
    (pending.danger ? cancelRef : okRef).current?.focus();
  }, [pending]);

  if (!pending) return null;
  const answer = (ok: boolean) => {
    useConfirmStore.setState({ pending: null });
    pending.resolve(ok);
  };
  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) answer(false); }}
      onKeyDown={(e) => { if (e.key === 'Escape') answer(false); }}>
      <div className="frame confirm" role="alertdialog" aria-modal="true" aria-describedby="confirm-msg">
        <p id="confirm-msg">{pending.message}</p>
        <div className="row wrap">
          <button ref={okRef} className={pending.danger ? 'primary danger' : 'primary'} onClick={() => answer(true)}>
            {pending.confirm ?? t('confirm.ok')}
          </button>
          <button ref={cancelRef} onClick={() => answer(false)}>{pending.cancel ?? t('list.cancel')}</button>
        </div>
      </div>
    </div>
  );
}
