import { ArrowRightIcon, ClubIcon, DiamondIcon, HeartIcon, SpadeIcon } from '@phosphor-icons/react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { SplitText } from 'gsap/SplitText';
import { useEffect, useRef, useState } from 'react';
import { BRAND } from '../brand';
import { parseCards } from '../engine/cards';
import { hiLoTag } from '../engine/counting';
import { Marquee, SuitMorph, SuitTrail, Tilt } from '../fx/effects';
import { LOCALES, loadLocale, useI18n, useT } from '../i18n';
import { ScrollTrigger, SplitHeading, useMagnetic } from '../lib/fx';
import { gsap, reducedMotion, useGSAP } from '../lib/motion';
import { go } from '../lib/router';
import { useSettings, type Placement } from '../state/settings';
import { sfx } from '../fx/sound';
import { Card3D } from '../ui/Card3D';
import { CardBack } from '../ui/CardFace';
import { Seg } from '../ui/kit';
import { Card2D, ChipStack3D, Tag, Tally } from '../ui/pieces';
import { Stage } from '../ui/Stage';
import { HeroCount } from './Learn';
import { RampChart, TrayView } from './LessonVisual';

const LEVELS: Placement[] = ['new', 'rules', 'strategy'];
type Chapter = 'values' | 'running' | 'true' | 'bet';
const CHAPTERS: Chapter[] = ['values', 'running', 'true', 'bet'];

/** Cards hanging in the air around the headline, each at its own depth. */
const FLOATERS: { code: string; x: number; y: number; r: number; depth: number; w: number }[] = [
  { code: 'AS', x: 50, y: 4, r: -18, depth: 0.9, w: 92 },
  { code: 'KH', x: 86, y: 8, r: 14, depth: 0.5, w: 74 },
  { code: '5D', x: 74, y: 74, r: -9, depth: 1.2, w: 108 },
  { code: '10C', x: 94, y: 48, r: 22, depth: 0.35, w: 64 },
  { code: '6H', x: 46, y: 84, r: 7, depth: 0.7, w: 70 },
];

const SUIT_ICONS = [SpadeIcon, HeartIcon, DiamondIcon, ClubIcon];

function ChapterVisual({ id }: { id: Chapter }) {
  const t = useT();
  if (id === 'values' || id === 'running') {
    const codes = id === 'values' ? ['5H', 'KS', '8D'] : ['3C', 'QH', '6S', '2D', 'AC'];
    const cards = parseCards(codes);
    const n = cards.length;
    const w = n > 3 ? 92 : 112;
    return (
      <div className="chapter-visual">
        <Stage width={560} height={260} tilt={22} view={236} maxScale={1.1} className="visual-stage">
          <div className="visual-felt" />
          {cards.map((c, i) => (
            <Card3D key={i} card={c} faceUp x={280 + (i - (n - 1) / 2) * w * 1.04} y={132} z={i} w={w} from={{ x: 620, y: -40, z: 70, rot: 28 }} delay={0.1 + i * 0.16} badge={<Tag value={hiLoTag(c.rank)} />} />
          ))}
        </Stage>
        {id === 'running' && (
          <div className="chapter-tally">
            <span className="muted">{t.common.runningCount}</span>
            <Tally value={cards.reduce((s, c) => s + hiLoTag(c.rank), 0)} size="lg" />
          </div>
        )}
      </div>
    );
  }
  if (id === 'true') {
    return (
      <div className="chapter-visual chapter-true glass">
        <TrayView decks={6} dealt={156} large />
        <p className="chapter-formula num">
          <span>+6</span>
          <span className="muted">&divide;</span>
          <span>3</span>
          <span className="muted">=</span>
          <span className="chapter-result">+2</span>
        </p>
      </div>
    );
  }
  return (
    <div className="chapter-visual">
      <RampChart />
    </div>
  );
}

/** Plays once per visit. Read before the first render so the hero can wait for it. */
const INTRO_KEY = 'tc.intro';
const introWanted = () => typeof sessionStorage !== 'undefined' && !sessionStorage.getItem(INTRO_KEY) && !reducedMotion();

/**
 * Opening shot: the deck splits, riffles back together and bursts outward,
 * clearing the stage for the headline. A tap anywhere skips it.
 */
function IntroShuffle({ onDone }: { onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const N = 18;
  useGSAP(
    () => {
      sessionStorage.setItem(INTRO_KEY, '1');
      const cards = gsap.utils.toArray<HTMLElement>('.intro-card');
      const left = cards.filter((_, i) => i % 2 === 0);
      const right = cards.filter((_, i) => i % 2 === 1);
      cards.forEach((c, i) => gsap.set(c, { y: -i * 0.6, rotation: (i % 3) - 1, zIndex: i }));
      const tl = gsap.timeline({ onComplete: onDone });
      tl.from(cards, { y: 60, opacity: 0, duration: 0.5, ease: 'expo.out', stagger: 0.012 })
        .to(left, { x: -96, rotation: -10, duration: 0.42, ease: 'expo.out', stagger: 0.008 }, '+=0.05')
        .to(right, { x: 96, rotation: 10, duration: 0.42, ease: 'expo.out', stagger: 0.008 }, '<')
        .call(() => sfx.riffle(0.62))
        .to(cards, { x: 0, rotation: 0, duration: 0.3, ease: 'power2.inOut', stagger: { each: 0.03, from: 'end' } })
        .to(cards, { scaleY: 0.92, duration: 0.12, yoyo: true, repeat: 1, ease: 'power1.inOut' })
        .to(cards, {
          x: () => gsap.utils.random(-window.innerWidth * 0.7, window.innerWidth * 0.7),
          y: () => gsap.utils.random(-window.innerHeight * 0.7, window.innerHeight * 0.7),
          rotation: () => gsap.utils.random(-260, 260),
          rotationX: () => gsap.utils.random(-70, 70),
          scale: () => gsap.utils.random(1.1, 1.9),
          opacity: 0,
          duration: 0.9,
          ease: 'expo.out',
          stagger: 0.012,
        })
        .to(root.current, { backgroundColor: 'transparent', duration: 0.6, ease: 'power2.out' }, '<');
      const skip = () => tl.progress(1);
      root.current!.addEventListener('pointerdown', skip);
    },
    { scope: root },
  );
  return (
    <div ref={root} className="intro" aria-hidden="true">
      <div className="intro-deck">
        {Array.from({ length: N }, (_, i) => (
          <div key={i} className="intro-card card2d" style={{ fontSize: '11px' }}>
            <CardBack />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The two numbers that justify the whole app, resolved out of noise when they scroll in. */
function EdgeFlip() {
  const t = useT();
  const w = t.welcome;
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      if (reducedMotion()) return;
      const nums = gsap.utils.toArray<HTMLElement>('.edge-num-value');
      const tl = gsap.timeline({ scrollTrigger: { trigger: root.current, start: 'top 70%', once: true } });
      nums.forEach((el, i) => {
        tl.from(el, { duration: 1.4, scrambleText: { text: el.textContent ?? '', chars: '0123456789+\u2212.%', revealDelay: 0.4, speed: 0.5 }, ease: 'none' }, i * 0.5);
      });
      tl.from('.edge-arrow', { scaleX: 0, transformOrigin: '0 50%', duration: 0.8, ease: 'expo.out' }, 0.6);
    },
    { scope: root },
  );
  return (
    <section ref={root} className="edge-flip">
      <SplitHeading as="h2" className="display edge-flip-title" onScroll>
        {w.edgeTitle}
      </SplitHeading>
      <div className="edge-nums">
        <div className="edge-num">
          <span className="edge-num-label">{w.edgeHouse}</span>
          <span className="edge-num-value num" data-tone="neg">
            {'\u2212'}0.54%
          </span>
        </div>
        <span className="edge-arrow" aria-hidden="true" />
        <div className="edge-num">
          <span className="edge-num-label">{w.edgeYou}</span>
          <span className="edge-num-value num" data-tone="pos">
            +0.98%
          </span>
        </div>
      </div>
      <p className="edge-flip-note">{w.edgeNote}</p>
    </section>
  );
}

export function Onboarding() {
  const t = useT();
  const w = t.welcome;
  const locale = useI18n((s) => s.locale);
  const dir = useI18n((s) => s.dir);
  const setLocale = useSettings((s) => s.setLocale);
  const setOnboarded = useSettings((s) => s.setOnboarded);
  const [level, setLevel] = useState<Placement>('new');
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  const [intro, setIntro] = useState(introWanted);
  const lead = useRef(intro ? 2.1 : 0).current;
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const tablePlane = useRef<HTMLDivElement>(null);
  const heroCta = useMagnetic<HTMLButtonElement>(0.4);
  const beginCta = useMagnetic<HTMLButtonElement>(0.4);
  const lenis = useRef<Lenis | null>(null);

  // Smooth scrolling for this page only. The app screens keep native scrolling.
  useEffect(() => {
    if (reducedMotion()) return;
    const l = new Lenis({ lerp: 0.1, smoothWheel: true });
    lenis.current = l;
    l.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => l.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      l.destroy();
      lenis.current = null;
    };
  }, []);

  useGSAP(
    () => {
      const mark = (id: string) => setSeen((s) => (s[id] ? s : { ...s, [id]: true }));
      const reduce = reducedMotion();

      // Kinetic headline: letters (words in Hebrew) flip up out of the floor, line by line.
      const title = root.current!.querySelector<HTMLElement>('.hero-title');
      let split: SplitText | undefined;
      if (title && !reduce) {
        split = SplitText.create(title, { type: dir === 'rtl' ? 'words,lines' : 'chars,words,lines', mask: 'lines', linesClass: 'split-line' });
        const pieces = dir === 'rtl' ? split.words : split.chars;
        gsap.from(pieces, { yPercent: 120, rotationX: -80, opacity: 0, transformOrigin: '50% 100% -40px', duration: 1.1, ease: 'expo.out', stagger: 0.035, delay: 0.15 + lead });
        gsap.from('.hero-sub > *', { opacity: 0, y: 24, duration: 0.9, ease: 'expo.out', stagger: 0.1, delay: 0.7 + lead });
        // RGB split when the pointer crosses the headline.
        title.addEventListener('pointermove', (e) => {
          const b = title.getBoundingClientRect();
          gsap.to(title, { '--rgb': `${((e.clientX - b.left) / b.width - 0.5) * 10}px`, duration: 0.3 });
        });
        title.addEventListener('pointerleave', () => gsap.to(title, { '--rgb': '0px', duration: 0.6, ease: 'elastic.out(1, 0.4)' }));
      }

      // Floating cards: drift on their own, follow the mouse by depth, scatter on scroll.
      const floaters = gsap.utils.toArray<HTMLElement>('.floater');
      if (!reduce) {
        floaters.forEach((el, i) => {
          const depth = Number(el.dataset.depth);
          gsap.from(el, { opacity: 0, scale: 0.6, rotationY: 180, duration: 1.4, ease: 'expo.out', delay: 0.4 + lead + i * 0.12 });
          gsap.to(el.firstElementChild, { y: `+=${14 + depth * 10}`, rotationZ: `+=${depth * 6}`, duration: 3 + i * 0.6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
          gsap.to(el, {
            yPercent: -160 * depth,
            rotationX: 50 * depth,
            ease: 'none',
            scrollTrigger: { trigger: '.welcome-hero', start: 'top top', end: 'bottom top', scrub: true },
          });
        });
        const hero = root.current!.querySelector<HTMLElement>('.welcome-hero')!;
        const qx = floaters.map((el) => gsap.quickTo(el, 'x', { duration: 1.2, ease: 'power3.out' }));
        const qy = floaters.map((el) => gsap.quickTo(el, 'y', { duration: 1.2, ease: 'power3.out' }));
        hero.addEventListener('pointermove', (e) => {
          const nx = e.clientX / window.innerWidth - 0.5;
          const ny = e.clientY / window.innerHeight - 0.5;
          floaters.forEach((el, i) => {
            const d = Number(el.dataset.depth);
            qx[i](nx * -70 * d);
            qy[i](ny * -50 * d);
          });
        });
        // The headline sinks slower than the page: parallax between type and cards.
        gsap.to('.hero-copy', { yPercent: -12, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.welcome-hero', start: 'top top', end: 'bottom 20%', scrub: true } });
      }

      const mm = gsap.matchMedia();
      mm.add('(min-width: 900px) and (prefers-reduced-motion: no-preference)', () => {
        const el = track.current!;
        const sign = dir === 'rtl' ? 1 : -1;
        const distance = () => el.scrollWidth - window.innerWidth;
        const pan = gsap.to(el, {
          x: () => sign * distance(),
          ease: 'none',
          scrollTrigger: { trigger: '.chapters', start: 'top top', end: () => `+=${distance()}`, pin: true, scrub: 1, invalidateOnRefresh: true },
        });
        gsap.fromTo('.chapters-progress line', { drawSVG: '0%' }, { drawSVG: '100%', ease: 'none', scrollTrigger: { trigger: '.chapters', start: 'top top', end: () => `+=${distance()}`, scrub: 1 } });
        gsap.utils.toArray<HTMLElement>('.chapter').forEach((panel) => {
          const id = panel.dataset.id!;
          const edge = dir === 'rtl' ? 'right' : 'left';
          ScrollTrigger.create({ trigger: panel, containerAnimation: pan, start: `${edge} 78%`, onEnter: () => mark(id) });
          gsap.from(panel.querySelector('.chapter-copy'), {
            opacity: 0,
            x: -sign * 120,
            ease: 'none',
            scrollTrigger: { trigger: panel, containerAnimation: pan, start: `${edge} 100%`, end: `${edge} 50%`, scrub: true },
          });
          const ghost = panel.querySelector('.chapter-ghost');
          if (ghost)
            gsap.fromTo(ghost, { xPercent: sign * -40 }, { xPercent: sign * 40, ease: 'none', scrollTrigger: { trigger: panel, containerAnimation: pan, start: `${edge} 100%`, end: `${dir === 'rtl' ? 'left' : 'right'} 0%`, scrub: true } });
        });
      });
      mm.add('(max-width: 899px), (prefers-reduced-motion: reduce)', () => {
        gsap.utils.toArray<HTMLElement>('.chapter').forEach((panel) => {
          ScrollTrigger.create({ trigger: panel, start: 'top 80%', onEnter: () => mark(panel.dataset.id!) });
        });
      });

      if (!reduce) {
        gsap.fromTo(tablePlane.current, { rotationX: 70 }, { rotationX: 30, ease: 'none', scrollTrigger: { trigger: '.welcome-table', start: 'top bottom', end: 'center center', scrub: true } });
      }
      ScrollTrigger.create({ trigger: '.welcome-table', start: 'top 70%', onEnter: () => mark('table') });

      return () => {
        split?.revert();
        mm.revert();
      };
    },
    { scope: root, dependencies: [dir, locale] },
  );

  const changeLocale = async (code: string) => {
    await loadLocale(code);
    setLocale(code);
  };

  const toSetup = () => {
    const target = document.getElementById('setup');
    if (lenis.current && target) lenis.current.scrollTo(target, { duration: 1.6 });
    else target?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
  };

  const begin = () => {
    setOnboarded(level);
    go('/learn', true);
  };

  const words = [t.actions.H, t.actions.S, t.actions.D, t.actions.P, t.actions.R, w.marqueeCount];
  const marqueeCards = parseCards(['2H', 'KS', '7D', 'AC', '5S', '9H', 'QD', '3C', '8S', 'JH', '4D', '10S']);

  return (
    <div className="welcome" ref={root}>
      {intro && <IntroShuffle onDone={() => setIntro(false)} />}
      <header className="welcome-bar">
        <span className="welcome-brand">
          <SuitMorph size={30} />
          <span className="display">{BRAND.name}</span>
        </span>
        <Seg label={w.language} value={locale} onChange={changeLocale} options={LOCALES.map((l) => ({ value: l.code, label: l.name }))} />
      </header>

      <section className="welcome-hero">
        <SuitTrail />
        <div className="floaters" aria-hidden="true">
          {FLOATERS.map((f) => (
            <div key={f.code} className="floater" data-depth={f.depth} style={{ left: `${dir === 'rtl' ? 100 - f.x - 6 : f.x}%`, top: `${f.y}%` }}>
              <div style={{ transform: `rotate(${f.r}deg)` }}>
                <Card2D card={parseCards([f.code])[0]} w={f.w} />
              </div>
            </div>
          ))}
        </div>

        <div className="hero-copy">
          <h1 key={`h-${locale}`} className="hero-title" aria-label={w.titleLines.join(' ')}>
            {w.titleLines.map((line, i) => (
              <span key={i} className={i === w.titleLines.length - 1 ? 'hero-line hero-line-accent' : 'hero-line'}>
                {line}
              </span>
            ))}
          </h1>
          <div className="hero-sub">
            <p className="welcome-lead">{w.lead}</p>
            <div className="row row-wrap" style={{ gap: 14 }}>
              <button ref={heroCta} type="button" className="btn btn-primary btn-glow welcome-cta" onClick={toSetup} data-cursor={w.cursorStart}>
                {w.cta}
                <ArrowRightIcon weight="bold" className="flip-rtl" />
              </button>
            </div>
          </div>
        </div>

        <Tilt className="hero-demo glass" max={7}>
          <HeroCount />
        </Tilt>
      </section>

      <div className="welcome-marquees" aria-hidden="true">
        <Marquee speed={36} className="marquee-words">
          {words.map((word, i) => {
            const Icon = SUIT_ICONS[i % 4];
            return (
              <span key={i} className="marquee-word">
                <span className="display">{word}</span>
                <Icon weight="fill" className={i % 4 === 1 || i % 4 === 2 ? 'marquee-suit red' : 'marquee-suit'} />
              </span>
            );
          })}
        </Marquee>
        <Marquee speed={48} reverse className="marquee-cards">
          {marqueeCards.map((c, i) => (
            <span key={i} className="marquee-card">
              <Card2D card={c} w={66} />
              <Tag value={hiLoTag(c.rank)} />
            </span>
          ))}
        </Marquee>
      </div>

      <section className="chapters" aria-label={w.howTitle}>
        <div className="chapters-track" ref={track}>
          <div className="chapter chapter-intro" data-id="intro">
            <div className="chapter-copy">
              <SplitHeading key={`ht-${locale}`} as="h2" className="display chapter-intro-title" onScroll>
                {w.howTitle}
              </SplitHeading>
              <p>{w.howBody}</p>
            </div>
          </div>
          {CHAPTERS.map((id, i) => (
            <article key={id} className="chapter" data-id={id}>
              <span className="chapter-ghost display" aria-hidden="true">
                0{i + 1}
              </span>
              <div className="chapter-copy">
                <span className="chapter-step num">{i + 1}</span>
                <h3 className="display">{w.chapters[id].title}</h3>
                <p>{w.chapters[id].body}</p>
              </div>
              <div className="chapter-stage">{seen[id] && <ChapterVisual id={id} />}</div>
            </article>
          ))}
        </div>
        <svg className="chapters-progress" viewBox="0 0 1000 4" preserveAspectRatio="none" aria-hidden="true">
          <line x1={dir === 'rtl' ? 1000 : 0} y1="2" x2={dir === 'rtl' ? 0 : 1000} y2="2" />
        </svg>
      </section>

      <EdgeFlip />

      <section className="welcome-table">
        <div className="welcome-table-copy">
          <SplitHeading key={`tt-${locale}`} as="h2" className="display" onScroll>
            {w.tableTitle}
          </SplitHeading>
          <p>{w.tableBody}</p>
        </div>
        <Tilt className="welcome-table-frame" max={4}>
          <Stage width={640} height={360} tilt={30} view={300} maxScale={1.6} planeRef={tablePlane} className="table-stage welcome-table-stage">
            <div className="felt" />
            {seen.table && (
              <>
                {parseCards(['9H', '7C']).map((c, i) => (
                  <Card3D key={`d${i}`} card={c} faceUp={i === 0} x={300 + i * 76} y={80} z={i} w={98} from={{ x: 600, y: -60, z: 60, rot: 20 }} delay={0.3 + i * 0.4} />
                ))}
                {parseCards(['10S', 'AD']).map((c, i) => (
                  <Card3D key={`p${i}`} card={c} faceUp x={300 + i * 30} y={236 - i * 20} z={i} w={98} from={{ x: 600, y: -60, z: 60, rot: 20 }} delay={0.1 + i * 0.4} />
                ))}
                <ChipStack3D chips={[500, 100, 100, 25]} x={470} y={300} size={48} delay={0.2} />
              </>
            )}
          </Stage>
        </Tilt>
      </section>

      <section className="welcome-setup" id="setup">
        <div className="setup-panel glass">
          <SplitHeading key={`st-${locale}`} as="h2" className="display" onScroll>
            {t.onboarding.levelTitle}
          </SplitHeading>
          <fieldset className="onb-levels">
            <legend className="sr-only">{t.onboarding.levelTitle}</legend>
            {LEVELS.map((id, i) => {
              const Icon = SUIT_ICONS[i];
              return (
                <label key={id} className="onb-level" data-checked={level === id}>
                  <input type="radio" name="level" className="sr-only" checked={level === id} onChange={() => setLevel(id)} />
                  <Icon weight="fill" className="onb-suit" aria-hidden="true" />
                  <span>
                    <span className="onb-level-title">{t.onboarding.levels[id].title}</span>
                    <span className="onb-level-body">{t.onboarding.levels[id].body}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
          <button ref={beginCta} type="button" className="btn btn-primary btn-glow welcome-cta" onClick={begin} data-cursor={w.cursorGo}>
            {t.onboarding.begin}
            <ArrowRightIcon weight="bold" className="flip-rtl" />
          </button>
          <p className="onb-note">{t.onboarding.note}</p>
        </div>
      </section>
    </div>
  );
}
