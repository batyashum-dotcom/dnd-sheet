import { useEffect, useId, useState, type ReactNode } from 'react';

/**
 * Поля формы редактора. Числовое поле держит черновик строкой, чтобы можно было
 * стереть значение и набрать новое; в данные попадает только валидное число в границах.
 */

export function NumField({
  label, value, onChange, min, max, step = 1, allowEmpty = false, className,
}: {
  label: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Пустое поле = undefined (например, «нет ручного максимума»). */
  allowEmpty?: boolean;
  className?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value === undefined ? '' : String(value));
  useEffect(() => setDraft(value === undefined ? '' : String(value)), [value]);

  const commit = (text: string) => {
    const trimmed = text.trim().replace('−', '-').replace(',', '.');
    if (trimmed === '') {
      if (allowEmpty) onChange(undefined);
      return;
    }
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return;
    const rounded = step >= 1 ? Math.round(n) : n;
    if ((min !== undefined && rounded < min) || (max !== undefined && rounded > max)) return;
    onChange(rounded);
  };

  return (
    <label className={`field num ${className ?? ''}`} htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        inputMode={min !== undefined && min >= 0 ? 'numeric' : 'text'}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          commit(e.target.value);
        }}
        // Уход с поля возвращает последнее валидное значение.
        onBlur={() => setDraft(value === undefined ? '' : String(value))}
        aria-invalid={draft.trim() !== '' && !Number.isFinite(Number(draft.replace('−', '-').replace(',', '.')))}
      />
    </label>
  );
}

export function TextField({
  label, value, onChange, placeholder, className, wide,
}: {
  label: string;
  value: string | undefined;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  wide?: boolean;
}) {
  return (
    <label className={`field ${wide ? 'wide' : ''} ${className ?? ''}`}>
      <span>{label}</span>
      <input value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/**
 * Поле-список через запятую (языки, свойства). Пока поле в фокусе, держим
 * сырой текст, иначе запятая в конце съедалась бы при каждом нажатии.
 */
export function ListField({
  label, value, onChange, placeholder,
}: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState(value.join(', '));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(value.join(', '));
  }, [value, focused]);
  return (
    <label className="field wide">
      <span>{label}</span>
      <input
        value={draft}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          setDraft(e.target.value);
          onChange(e.target.value.split(',').map((x) => x.trim()).filter(Boolean));
        }}
      />
    </label>
  );
}

export function SelectField<T extends string>({
  label, value, options, onChange, className,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <label className={`field ${className ?? ''}`}>
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

export function CheckField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function Section({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="frame edit-section">
      <div className="section-head">
        <h2>{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** Строка редактируемого элемента списка с кнопкой удаления. */
export function ItemRow({ children, onRemove, removeLabel }: { children: ReactNode; onRemove: () => void; removeLabel: string }) {
  return (
    <div className="item-row">
      <div className="item-fields">{children}</div>
      <button className="remove" onClick={onRemove} aria-label={removeLabel} title={removeLabel}>×</button>
    </div>
  );
}
