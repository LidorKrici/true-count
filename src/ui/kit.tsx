import { BackspaceIcon, CheckCircleIcon, CheckIcon, XCircleIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { sfx } from '../fx/sound';
import { useT } from '../i18n';
import { signed } from '../lib/format';

/** Modal sheet built on the native dialog: focus trap, Escape and backdrop come for free. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useT();

  useEffect(() => {
    const el = ref.current!;
    if (open && !el.open) {
      el.showModal();
      // Start focus on the content, not on the close button.
      (el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus();
    }
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      tabIndex={-1}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="sheet-head">
        <h2>{title}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t.common.close}>
          <XIcon />
        </button>
      </div>
      <div className="sheet-body">{open && children}</div>
    </dialog>
  );
}

interface SegProps<T extends string | number | boolean> {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}

export function Seg<T extends string | number | boolean>({ value, options, onChange, label }: SegProps<T>) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className="seg-item"
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Turns **bold** markers into emphasis. Lesson text stays plain strings in the locale files. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return <>{parts.map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}</>;
}

export function Verdict({ ok, title, children }: { ok: boolean; title: string; children?: ReactNode }) {
  useEffect(() => {
    if (ok) sfx.right();
    else sfx.wrong();
  }, [ok, title]);
  return (
    <div className="verdict" data-ok={ok} role="status">
      {ok ? <CheckCircleIcon weight="fill" /> : <XCircleIcon weight="fill" />}
      <div>
        <strong>{title}</strong>
        {children}
      </div>
    </div>
  );
}

interface PadProps {
  onSubmit: (value: number) => void;
  disabled?: boolean;
}

/** Signed number entry that works by thumb and by keyboard. */
export function NumberPad({ onSubmit, disabled }: PadProps) {
  const t = useT();
  const [digits, setDigits] = useState('');
  const [negative, setNegative] = useState(false);
  const value = digits === '' ? null : (negative ? -1 : 1) * Number(digits);
  const state = useRef({ value, disabled, onSubmit });
  state.current = { value, disabled, onSubmit };

  const press = (d: string) => setDigits((cur) => (cur.length >= 2 ? cur : cur === '0' ? d : cur + d));
  const back = () => setDigits((cur) => cur.slice(0, -1));
  const submit = () => {
    const s = state.current;
    if (s.value === null || s.disabled) return;
    s.onSubmit(s.value === 0 ? 0 : s.value);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === '-' || e.key === '\u2212') setNegative((n) => !n);
      else if (e.key === '+') setNegative(false);
      else if (e.key === 'Backspace') back();
      else if (e.key === 'Enter') submit();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = digits === '' ? (negative ? '\u2212' : '') : signed((negative ? -1 : 1) * Number(digits));

  return (
    <div className="pad">
      <output className="pad-readout num" aria-live="polite">
        {shown || <span className="pad-placeholder">0</span>}
      </output>
      <div className="pad-keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className="pad-key" onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <button type="button" className="pad-key" onClick={() => setNegative((n) => !n)} aria-label={t.common.plusMinus} aria-pressed={negative}>
          +/&minus;
        </button>
        <button type="button" className="pad-key" onClick={() => press('0')}>
          0
        </button>
        <button type="button" className="pad-key" onClick={back} aria-label={t.common.erase}>
          <BackspaceIcon />
        </button>
      </div>
      <button type="button" className="btn btn-primary btn-block pad-submit" onClick={submit} disabled={value === null || disabled}>
        <CheckIcon weight="bold" />
        {t.common.check}
      </button>
    </div>
  );
}
