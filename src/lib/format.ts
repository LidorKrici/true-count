/** Typographic minus so negative counts line up with positive ones. */
const MINUS = '\u2212';

/** Bidi isolation: a signed number keeps its sign on the left inside right-to-left text. */
const iso = (s: string) => `\u2066${s}\u2069`;

export function signed(n: number): string {
  if (n > 0) return iso(`+${n}`);
  if (n < 0) return iso(`${MINUS}${Math.abs(n)}`);
  return '0';
}

export function money(n: number): string {
  const abs = Math.abs(n);
  const text = Number.isInteger(abs)
    ? abs.toLocaleString('en-US')
    : abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return iso(`${n < 0 ? MINUS : ''}$${text}`);
}

export function signedMoney(n: number): string {
  if (n === 0) return '$0';
  return iso(`${n > 0 ? '+' : MINUS}${money(Math.abs(n))}`);
}

export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

export function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}

/** Fill {name} placeholders in a translated string. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
}

export function today(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function daysBetween(a: string, b: string): number {
  const ms = new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime();
  return Math.round(ms / 86_400_000);
}
