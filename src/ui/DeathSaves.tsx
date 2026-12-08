import { useTranslation } from 'react-i18next';
import type { Character } from '../model/schema';
import type { DerivedSheet } from '../rules';
import { useSheet } from './store';

/**
 * Спасброски от смерти (§4.5): всегда на листе. Бросок d20 физический —
 * игрок отмечает успех или провал; 3 успеха — стабилизирован, 3 провала — погиб.
 */
export function DeathSaves({ c, s }: { c: Character; s: DerivedSheet }) {
  const { t } = useTranslation();
  const mutate = useSheet((x) => x.mutate);
  const { successes, failures } = c.hp.deathSaves;
  const down = s.hp.current === 0 && s.hp.max.value > 0;
  const stable = successes >= 3;
  const dead = failures >= 3;

  const set = (kind: 'successes' | 'failures', n: number) =>
    mutate((d) => { d.hp.deathSaves[kind] = Math.max(0, Math.min(3, n)); }, { key: 'toast.deathSave' });
  const row = (kind: 'successes' | 'failures') => {
    const v = c.hp.deathSaves[kind];
    return (
      <div className={`ds-row ${kind}`}>
        <span className="ds-label">{t(`sheet.${kind}`)}</span>
        <span className="ds-marks" role="group" aria-label={`${t(`sheet.${kind}`)}: ${v} / 3`}>
          {[1, 2, 3].map((i) => (
            <button key={i} className={`ds-mark${i <= v ? ' on' : ''}`} aria-pressed={i <= v}
              aria-label={`${t(`sheet.${kind}`)} ${i}`} onClick={() => set(kind, i <= v ? i - 1 : i)}>
              {kind === 'successes' ? '✓' : '✗'}
            </button>
          ))}
        </span>
      </div>
    );
  };

  return (
    <section className={`frame death-saves${down ? ' down' : ''}`} aria-labelledby="ds-title">
      <div className="section-head">
        <h2 id="ds-title">{t('sheet.deathSaves')}</h2>
        {(successes > 0 || failures > 0) && (
          <button className="link small" onClick={() => mutate((d) => { d.hp.deathSaves = { successes: 0, failures: 0 }; }, { key: 'toast.deathSave' })}>
            {t('death.reset')}
          </button>
        )}
      </div>
      <div className="ds-body">
        {row('successes')}
        {row('failures')}
      </div>
      {dead ? <p className="warn small" role="status">☠ {t('death.dead')}</p>
        : stable ? <p className="small" role="status">✚ {t('death.stable')}</p>
        : <p className="muted small">{down ? t('death.rollHint') : t('death.idleHint')}</p>}
    </section>
  );
}
