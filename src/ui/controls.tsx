import { useEffect, useRef, useState, type ReactNode } from 'react';

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-3.5">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h2 className="wide text-[11px] font-semibold text-slate">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Segmented<T extends string | number>({
  value, options, onChange, label,
}: { value: T; options: { value: T; label: string; color?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-md border border-line bg-void p-0.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)} role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={`flex-1 rounded-[5px] px-2 py-1 text-[12px] transition-colors ${on ? 'bg-raised text-bone' : 'text-slate hover:text-bone'}`}
            style={on && o.color ? { boxShadow: `inset 0 -1.5px 0 ${o.color}` } : undefined}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ on, onChange, children }: { on: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <button
      role="switch" aria-checked={on} onClick={onChange}
      className="flex w-full items-center justify-between gap-3 py-[3px] text-left text-[12.5px] text-slate hover:text-bone"
    >
      <span className={on ? 'text-bone' : ''}>{children}</span>
      <span className={`relative h-[14px] w-[24px] shrink-0 rounded-full transition-colors ${on ? 'bg-brass' : 'bg-line-strong'}`}>
        <span className={`absolute top-[2px] h-[10px] w-[10px] rounded-full bg-void transition-all ${on ? 'left-[12px]' : 'left-[2px]'}`} />
      </span>
    </button>
  );
}

export function Slider({
  label, value, min, max, step, onChange, display, hint,
}: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; display: string; hint?: string }) {
  return (
    <label className="block py-1">
      <span className="flex items-baseline justify-between gap-2 text-[12.5px]">
        <span className="text-slate">{label}</span>
        <span className="num narrow text-bone">{display}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
      {hint && <span className="block text-[11px] text-dim">{hint}</span>}
    </label>
  );
}

/** Number input that shows a live value until focused, and commits on Enter or blur. */
export function NumberField({
  value, onCommit, label, disabled,
}: { value: number; onCommit: (v: number) => void; label: string; disabled?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const shown = draft ?? (Number.isFinite(value) ? String(Number(value.toPrecision(7))) : '');
  useEffect(() => { if (document.activeElement !== ref.current) setDraft(null); }, [value]);
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft);
    if (draft.trim() !== '' && Number.isFinite(v)) onCommit(v);
    setDraft(null);
  };
  return (
    <input
      ref={ref} type="text" inputMode="decimal" aria-label={label} disabled={disabled} value={shown}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => { setDraft(shown); e.target.select(); }}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setDraft(null); (e.target as HTMLInputElement).blur(); } e.stopPropagation(); }}
      className="num narrow w-full min-w-0 rounded border border-line bg-void px-1.5 py-[3px] text-right text-[12px] text-bone hover:border-line-strong focus:border-brass focus:outline-none"
    />
  );
}

export function IconButton({
  onClick, label, children, active, disabled,
}: { onClick: () => void; label: string; children: ReactNode; active?: boolean; disabled?: boolean }) {
  return (
    <button
      onClick={onClick} aria-label={label} title={label} disabled={disabled}
      className={`grid h-8 w-8 place-items-center rounded-md transition-colors ${active ? 'bg-raised text-bone' : 'text-slate hover:bg-raised hover:text-bone'}`}
    >
      {children}
    </button>
  );
}
