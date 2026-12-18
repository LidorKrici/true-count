import { ArrowRightIcon, TimerIcon } from '@phosphor-icons/react';
import { useRef, type ReactNode } from 'react';
import type { DrillId } from '../content/curriculum';
import { parseCards } from '../engine/cards';
import { Tilt } from '../fx/effects';
import { useT } from '../i18n';
import { SplitHeading } from '../lib/fx';
import { fill, percent, seconds } from '../lib/format';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
import { href } from '../lib/router';
import { useProgress } from '../state/progress';
import { Card3D } from '../ui/Card3D';
import { Card2D, Chip, ChipStack3D, Tag, Tally } from '../ui/pieces';
import { Stage } from '../ui/Stage';
import { TrayView } from './LessonVisual';

/** A still life of the table for the entry point: two cards and a bet. */
function TableTeaser() {
  const cards = parseCards(['AS', 'KH']);
  return (
    <Stage width={520} height={300} tilt={34} view={230} maxScale={1.3} parallax className="teaser-stage">
      <div className="visual-felt" />
      {cards.map((c, i) => (
        <Card3D key={i} card={c} faceUp x={226 + i * 46} y={134 - i * 16} z={i} rot={-6 + i * 10} w={104} from={{ x: 470, y: -40, z: 60, rot: 24 }} delay={0.2 + i * 0.22} />
      ))}
      <ChipStack3D chips={[500, 100, 25, 25, 5]} x={380} y={236} size={50} delay={0.5} />
    </Stage>
  );
}

/** Each drill gets a small picture made of the real pieces it trains with. */
function DrillArt({ id }: { id: DrillId }) {
  switch (id) {
    case 'tag':
      return (
        <div className="art art-tags">
          <Tag value={1} />
          <Tag value={0} />
          <Tag value={-1} />
        </div>
      );
    case 'flash':
      return (
        <div className="art art-fan">
          {parseCards(['3H', 'KS', '6D', 'AC', '9S']).map((c, i) => (
            <span key={i} style={{ transform: `rotate(${(i - 2) * 9}deg) translateY(${Math.abs(i - 2) * 6}px)` }}>
              <Card2D card={c} w={58} />
            </span>
          ))}
        </div>
      );
    case 'countdown':
      return (
        <div className="art art-clock">
          <span className="display">30</span>
          <TimerIcon weight="bold" />
        </div>
      );
    case 'true':
      return (
        <div className="art art-tray">
          <TrayView decks={6} dealt={182} />
        </div>
      );
    case 'strategy':
      return (
        <div className="art art-hand">
          {parseCards(['10S', '6H']).map((c, i) => (
            <span key={i} style={{ transform: `rotate(${i * 8 - 4}deg)` }}>
              <Card2D card={c} w={52} />
            </span>
          ))}
          <span className="art-vs display">vs</span>
          <Card2D card={parseCards(['10D'])[0]} w={52} />
        </div>
      );
    case 'index':
      return (
        <div className="art">
          <Tally value={3} size="md" />
        </div>
      );
    case 'bet':
      return (
        <div className="art art-chips">
          {[25, 100, 500].map((v, i) => (
            <span key={v} style={{ transform: `translateY(${-i * 10}px)` }}>
              <Chip value={v} size={46} />
            </span>
          ))}
        </div>
      );
  }
}

function DrillTile({ id, className = '' }: { id: DrillId; className?: string }) {
  const t = useT();
  const rec = useProgress((s) => s.drills[id]);
  const text = t.train.drills[id];
  let score: ReactNode = t.train.notYet;
  if (rec) score = rec.bestMs !== undefined && id === 'countdown' ? fill(t.drill.seconds, { n: seconds(rec.bestMs) }) : `${rec.best}%`;
  return (
    <Tilt as="a" href={href(`/train/${id}`)} className={`tile tile-drill glass ${className}`} max={10} data-cursor={t.train.cursorGo}>
      <DrillArt id={id} />
      <div className="tile-drill-text">
        <span className="tile-drill-name display">{text.name}</span>
        <span className="tile-drill-short">{text.short}</span>
      </div>
      <span className="tile-badge" data-tone={!rec ? 'new' : rec.best >= 90 ? 'pos' : 'flat'}>
        {score}
      </span>
    </Tilt>
  );
}

export function Train() {
  const t = useT();
  const table = useProgress((s) => s.table);
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (reducedMotion()) return;
      gsap.from('.bento > *', { opacity: 0, y: 50, rotationX: -14, transformPerspective: 900, duration: 0.95, ease: 'expo.out', stagger: 0.06, delay: 0.1 });
    },
    { scope: root },
  );

  return (
    <div className="page train" ref={root}>
      <header className="page-head">
        <div>
          <SplitHeading className="page-title">{t.train.title}</SplitHeading>
          <p>{t.train.body}</p>
        </div>
      </header>

      <section className="bento train-bento">
        <Tilt as="a" href={href('/table')} className="tile tile-teaser glass" max={5} data-cursor={t.train.cursorPlay}>
          <TableTeaser />
          <div className="teaser-copy">
            <h2 className="display">{t.train.tableTitle}</h2>
            <p>{t.train.tableBody}</p>
            <p className="teaser-stats">{table.hands > 0 ? fill(t.train.tableStats, { hands: table.hands, acc: percent(table.correct, table.decisions) }) : t.train.tableFresh}</p>
            <span className="btn btn-primary btn-glow teaser-cta">
              {t.train.tableCta}
              <ArrowRightIcon weight="bold" className="flip-rtl" />
            </span>
          </div>
        </Tilt>
        <DrillTile id="flash" className="tile-wide" />
        <DrillTile id="tag" />
        <DrillTile id="countdown" />
        <DrillTile id="true" />
        <DrillTile id="strategy" />
        <DrillTile id="index" />
        <DrillTile id="bet" />
      </section>
    </div>
  );
}
