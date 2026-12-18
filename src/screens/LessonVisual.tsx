import { useRef, type CSSProperties } from 'react';
import type { Visual } from '../content/curriculum';
import { parseCards } from '../engine/cards';
import { BET_RAMP, hiLoTag, playerEdge } from '../engine/counting';
import { DEVIATIONS, deviationIndex } from '../engine/deviations';
import { handValue } from '../engine/hand';
import { DEFAULT_RULES } from '../engine/rules';
import { useT } from '../i18n';
import { fill, signed } from '../lib/format';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
import { Card3D } from '../ui/Card3D';
import { Card2D, Tag } from '../ui/pieces';
import { Stage } from '../ui/Stage';
import { ChartLegend, StrategyChart } from './Chart';

const DECK_PX = 26;

/** Cards dealt in a row on a small tilted stage. */
export function CardRow({ cards, tags, start = 0 }: { cards: string[]; tags?: boolean; start?: number }) {
  const parsed = parseCards(cards);
  const n = parsed.length;
  const w = Math.min(108, 500 / (n * 0.86 + 0.14));
  const step = n > 1 ? Math.min(w * 1.1, (520 - w) / (n - 1)) : 0;
  return (
    <Stage width={600} height={250} tilt={20} view={226} maxScale={1.15} className="visual-stage">
      <div className="visual-felt" />
      {parsed.map((c, i) => (
        <Card3D
          key={`${cards.join()}-${i}`}
          card={c}
          faceUp
          x={300 + (i - (n - 1) / 2) * step}
          y={128}
          z={i}
          w={w}
          from={{ x: 660, y: -40, z: 60, rot: 24 }}
          delay={start + i * 0.13}
          badge={tags ? <Tag value={hiLoTag(c.rank)} /> : undefined}
        />
      ))}
    </Stage>
  );
}

/** A player hand against the dealer, on the same kind of stage as the real table. */
export function HandScene({ player, dealer, hole, tc }: { player: string[]; dealer: string[]; hole?: boolean; tc?: number }) {
  const t = useT();
  const p = parseCards(player);
  const d = parseCards(dealer);
  const w = 96;
  const shown = hole ? d.slice(0, 1) : d;
  const pv = handValue(p);
  return (
    <Stage width={600} height={380} tilt={24} view={330} maxScale={1.15} className="visual-stage">
      <div className="visual-felt" />
      <div className="scene-label" style={{ left: 300, top: 30 }}>
        {t.common.dealer} <span className="scene-value">{hole ? (d[0].rank === 'A' ? t.table.ace : d[0].rank) : handValue(shown).total}</span>
      </div>
      {d.map((c, i) => (
        <Card3D key={`d${i}${dealer.join()}`} card={c} faceUp={!(hole && i === 1)} x={300 + (i - (d.length - 1) / 2) * w * 0.76} y={112} z={i} w={w} from={{ x: 660, y: -30, z: 50, rot: 20 }} delay={0.1 + i * 0.26} />
      ))}
      {p.map((c, i) => (
        <Card3D
          key={`p${i}${player.join()}`}
          card={c}
          faceUp
          x={300 + (i - (p.length - 1) / 2) * w * 0.34}
          y={268 - i * w * 0.16 + ((p.length - 1) * w * 0.16) / 2}
          z={i}
          w={w}
          from={{ x: 660, y: -30, z: 50, rot: 20 }}
          delay={i * 0.26}
        />
      ))}
      <div className="scene-label" style={{ left: 300, top: 352 }}>
        {t.common.you} <span className="scene-value">{pv.soft ? fill(t.table.soft, { n: pv.total }) : pv.total}</span>
      </div>
      {tc !== undefined && (
        <div className="scene-tc" style={{ left: 96, top: 190 }}>
          <span>{t.common.trueCount}</span>
          <span className="num scene-tc-value" data-sign={Math.sign(tc)}>
            {signed(tc)}
          </span>
        </div>
      )}
    </Stage>
  );
}

function TagTable() {
  const root = useRef<HTMLDivElement>(null);
  const groups: { tag: number; cards: string[] }[] = [
    { tag: 1, cards: ['2S', '3H', '4C', '5D', '6S'] },
    { tag: 0, cards: ['7H', '8C', '9D'] },
    { tag: -1, cards: ['10S', 'JH', 'QC', 'KD', 'AS'] },
  ];
  useGSAP(
    () => {
      if (reducedMotion()) return;
      gsap.from('.tagtable-row', { opacity: 0, x: -18, duration: 0.4, ease: 'ui', stagger: 0.12 });
      gsap.from('.tagtable .card2d', { rotationY: -90, opacity: 0, duration: 0.45, ease: 'deal', stagger: 0.035, delay: 0.1 });
    },
    { scope: root },
  );
  return (
    <div ref={root} className="tagtable">
      {groups.map((g) => (
        <div key={g.tag} className="tagtable-row">
          <Tag value={g.tag} />
          <div className="tagtable-cards">
            {parseCards(g.cards).map((c, i) => (
              <Card2D key={i} card={c} w={46} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Side view of the discard tray: the height of the stack is the lesson. */
export function TrayView({ decks, dealt, large }: { decks: number; dealt: number; large?: boolean }) {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const px = large ? 34 : DECK_PX;
  useGSAP(
    () => {
      if (reducedMotion()) return;
      gsap.from('.tray-pile', { scaleY: 0, duration: 0.7, ease: 'power3.out', transformOrigin: '50% 100%' });
    },
    { scope: root, dependencies: [dealt] },
  );
  return (
    <div ref={root} className="tray" role="img" aria-label={fill(t.lesson.trayAlt, { n: Math.round((dealt / 52) * 2) / 2, total: decks })}>
      <div className="tray-wall" style={{ height: decks * px + 14 }}>
        {Array.from({ length: decks }, (_, i) => (
          <i key={i} className="tray-tick" style={{ bottom: (i + 1) * px }} />
        ))}
      </div>
      <div className="tray-well" style={{ height: decks * px + 14 }}>
        <div className="tray-pile" style={{ height: (dealt / 52) * px }} />
      </div>
      <div className="tray-floor" />
    </div>
  );
}

function EdgeTable() {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const rows = [-2, -1, 0, 1, 2, 3, 4, 5].map((tc) => ({ tc, edge: playerEdge(tc, DEFAULT_RULES) }));
  useGSAP(
    () => {
      if (reducedMotion()) return;
      gsap.from('.edge-bar', { scaleX: 0, duration: 0.5, ease: 'power3.out', stagger: 0.05 });
    },
    { scope: root },
  );
  return (
    <div ref={root} className="edge">
      <div className="edge-head">
        <span>{t.common.trueCount}</span>
        <span>{t.lesson.yourEdge}</span>
      </div>
      {rows.map((r) => (
        <div key={r.tc} className="edge-row">
          <span className="num edge-tc">{signed(r.tc)}</span>
          <div className="edge-track">
            <i
              className="edge-bar"
              data-sign={r.edge >= 0 ? 'pos' : 'neg'}
              style={{ width: `${Math.abs(r.edge) * 20}%`, [r.edge >= 0 ? 'left' : 'right']: '50%', transformOrigin: r.edge >= 0 ? '0 50%' : '100% 50%' } as CSSProperties}
            />
          </div>
          <span className="num edge-value" data-sign={r.edge >= 0 ? 'pos' : 'neg'}>
            {signed(r.edge)}%
          </span>
        </div>
      ))}
    </div>
  );
}

export function RampChart() {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      if (reducedMotion()) return;
      gsap.from('.ramp-slice', { y: -40, opacity: 0, duration: 0.3, ease: 'land', stagger: { each: 0.025, from: 'start' } });
    },
    { scope: root },
  );
  return (
    <div ref={root} className="ramp">
      {BET_RAMP.map((r, i) => (
        <div key={r.tc} className="ramp-col">
          <span className="num ramp-units">{r.units}</span>
          <div className="ramp-stack">
            {Array.from({ length: r.units }, (_, k) => (
              <i key={k} className="ramp-slice" />
            ))}
          </div>
          <span className="num ramp-tc">{i === 0 ? `\u2264 ${signed(r.tc)}` : i === BET_RAMP.length - 1 ? `${signed(r.tc)}+` : signed(r.tc)}</span>
        </div>
      ))}
      <span className="ramp-axis">{t.common.trueCount}</span>
    </div>
  );
}

function IndexList({ group }: { group: 'rich' | 'poor' | 'surrender' }) {
  const t = useT();
  const rows = DEVIATIONS.filter((d) => {
    if (group === 'surrender') return d.group === 'fab4';
    if (d.group !== 'i18') return false;
    const idx = deviationIndex(d, DEFAULT_RULES);
    return group === 'rich' ? idx >= 1 : idx < 0 || d.id === '12-4';
  }).filter((d) => !(d.s17Only && DEFAULT_RULES.h17));
  return (
    <table className="indexes">
      <thead>
        <tr>
          <th scope="col">{t.lesson.indexHand}</th>
          <th scope="col">{t.lesson.indexPlay}</th>
          <th scope="col">{t.common.trueCount}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((d) => {
          const idx = deviationIndex(d, DEFAULT_RULES);
          const low = group === 'poor';
          return (
            <tr key={d.id}>
              <th scope="row" className="num">
                {d.kind === 'tens' ? '10,10' : d.total} v {d.up === 11 ? 'A' : d.up}
              </th>
              <td>{t.actions[low ? d.low : d.high]}</td>
              <td>{fill(low ? t.lesson.below : t.lesson.andUp, { n: signed(idx) })}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function LessonVisual({ visual }: { visual: Visual }) {
  switch (visual.kind) {
    case 'cards':
      return <CardRow cards={visual.cards} tags={visual.tags} />;
    case 'hand':
      return <HandScene player={visual.player} dealer={visual.dealer} hole={visual.hole} />;
    case 'chart':
      return (
        <div className="visual-chart">
          <StrategyChart kind={visual.chart} rules={DEFAULT_RULES} />
          <ChartLegend />
        </div>
      );
    case 'tags':
      return <TagTable />;
    case 'tray':
      return <TrayView decks={visual.decks} dealt={visual.dealt} />;
    case 'edge':
      return <EdgeTable />;
    case 'ramp':
      return <RampChart />;
    case 'indexes':
      return <IndexList group={visual.group} />;
  }
}
