/**
 * Счётчик-«кружочки» для ячеек и ресурсов: закрашенные — доступны.
 * Нажатие на доступный кружок тратит, на потраченный — возвращает.
 */
export function Pips({ total, used, onChange, label }: { total: number; used: number; onChange: (used: number) => void; label: string }) {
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

