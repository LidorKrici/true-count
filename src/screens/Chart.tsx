import { useMemo } from 'react';
import type { Rules } from '../engine/rules';
import { chartRows, UPCARDS, type ChartKind, type Code } from '../engine/strategy';
import { useT } from '../i18n';
import { useSettings } from '../state/settings';
import { Sheet } from '../ui/kit';

const PRIMARY: Record<Code, string> = { H: 'H', S: 'S', Dh: 'D', Ds: 'D', P: 'P', Rh: 'R', Rs: 'R', Rp: 'R' };
const LABEL: Record<Code, string> = { H: 'H', S: 'S', Dh: 'D', Ds: 'Ds', P: 'P', Rh: 'R', Rs: 'Rs', Rp: 'Rp' };

/** One strategy chart, generated from the engine so it can never disagree with the grading. */
export function StrategyChart({ kind, rules }: { kind: ChartKind; rules: Rules }) {
  const t = useT();
  const rows = useMemo(() => chartRows(kind, rules), [kind, rules]);
  return (
    <table className="chart">
      <caption className="sr-only">{t.chart.kinds[kind]}</caption>
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">{t.common.you}</span>
          </th>
          {UPCARDS.map((up) => (
            <th key={up} scope="col">
              {up === 11 ? 'A' : up}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th scope="row">{row.label}</th>
            {row.cells.map((code, i) => (
              <td key={i} data-a={PRIMARY[code]}>
                {LABEL[code]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ChartLegend() {
  const t = useT();
  const items: [string, string, string][] = [
    ['H', 'oklch(0.86 0.012 95)', t.actions.H],
    ['S', 'oklch(0.52 0.03 170)', t.actions.S],
    ['D', 'var(--accent)', t.actions.D],
    ['P', 'var(--pos)', t.actions.P],
    ['R', 'var(--neg)', t.actions.R],
  ];
  return (
    <div className="chart-legend">
      {items.map(([code, color, label]) => (
        <span key={code}>
          <i style={{ background: color }} />
          {label}
        </span>
      ))}
    </div>
  );
}

export function ChartSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const rules = useSettings((s) => s.rules);
  return (
    <Sheet open={open} onClose={onClose} title={t.nav.chart}>
      <ChartLegend />
      {(['hard', 'soft', 'pairs'] as ChartKind[]).map((kind) => (
        <section key={kind}>
          <h3 className="chart-title">{t.chart.kinds[kind]}</h3>
          <StrategyChart kind={kind} rules={rules} />
        </section>
      ))}
      <p className="chart-caption">{t.chart.fallbacks}</p>
      <p className="chart-caption">{rules.h17 ? t.chart.rulesH17 : t.chart.rulesS17}</p>
    </Sheet>
  );
}
