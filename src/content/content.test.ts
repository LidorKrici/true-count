import { describe, expect, it } from 'vitest';
import { mulberry32, parseCard, parseCards } from '../engine/cards';
import { hiLoTag, runningCount } from '../engine/counting';
import { isPair } from '../engine/hand';
import { DEFAULT_RULES } from '../engine/rules';
import { course as en } from '../i18n/course.en';
import { course as he } from '../i18n/course.he';
import { ui as enUi } from '../i18n/en';
import { ui as heUi } from '../i18n/he';
import { emptyProgress, mergeProgress } from '../state/progress';
import { countdownDeck, indexQuestion, strategyQuestion, trueQuestion } from './drills';
import { UNITS } from './curriculum';

describe('curriculum', () => {
  it('has text for every unit, lesson and step in every language', () => {
    for (const course of [en, he]) {
      for (const unit of UNITS) {
        expect(course.units[unit.id], unit.id).toBeDefined();
        for (const lesson of unit.lessons) {
          const text = course.lessons[lesson.id];
          expect(text, lesson.id).toBeDefined();
          for (const step of lesson.steps) {
            const s = text.steps[step.id];
            expect(s, `${lesson.id}.${step.id}`).toBeDefined();
            if (step.type === 'read') expect(s.body?.length ?? 0, `${lesson.id}.${step.id}`).toBeGreaterThan(0);
            else expect(s.prompt, `${lesson.id}.${step.id}`).toBeTruthy();
            if (step.type === 'choice') {
              expect(s.options?.length, `${lesson.id}.${step.id}`).toBeGreaterThan(step.correct);
              expect(s.explain).toBeTruthy();
            }
          }
        }
      }
    }
  });

  it('uses only valid card codes', () => {
    for (const unit of UNITS)
      for (const lesson of unit.lessons)
        for (const step of lesson.steps) {
          if ('cards' in step) parseCards(step.cards);
          if (step.type === 'action') {
            parseCards(step.player);
            parseCard(step.dealer);
          }
          if (step.type === 'read' || step.type === 'choice') {
            const v = step.visual;
            if (v?.kind === 'cards') parseCards(v.cards);
            if (v?.kind === 'hand') parseCards([...v.player, ...v.dealer]);
          }
        }
  });

  it('keeps the hand-written explanations in step with the engine', () => {
    const steps = UNITS.flatMap((u) => u.lessons.flatMap((l) => l.steps.map((s) => ({ s, l: l.id }))));
    const count = steps.find(({ l, s }) => l === 'running' && s.id === 's6')!.s;
    if (count.type !== 'count') throw new Error('expected a count step');
    expect((count.start ?? 0) + runningCount(parseCards(count.cards))).toBe(0);
  });

  it('never uses a long dash in visible text', () => {
    const text = JSON.stringify([en, he, enUi, heUi]);
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('drills', () => {
  const rng = mulberry32(42);
  it('countdown answer is the negated value of the missing card', () => {
    for (let i = 0; i < 50; i++) {
      const d = countdownDeck(rng);
      expect(d.cards).toHaveLength(51);
      expect(runningCount(d.cards)).toBe(d.answer);
      expect(d.answer).toBe(-hiLoTag(d.missing.rank) || 0);
    }
  });
  it('true count questions floor the division', () => {
    for (let i = 0; i < 200; i++) {
      const q = trueQuestion(rng);
      expect(q.decksLeft).toBeGreaterThan(0);
      expect(q.decksLeft * 2).toBe(Math.round(q.decksLeft * 2));
      expect(q.answer).toBe(Math.floor(q.rc / q.decksLeft));
    }
  });
  it('strategy questions offer split only on pairs', () => {
    for (let i = 0; i < 300; i++) {
      const q = strategyQuestion(DEFAULT_RULES, rng);
      expect(q.options.canSplit).toBe(isPair(q.player));
      if (q.answer === 'P') expect(q.options.canSplit).toBe(true);
    }
  });
  it('index questions always have a legal answer', () => {
    for (let i = 0; i < 300; i++) {
      const q = indexQuestion(DEFAULT_RULES, rng);
      if (q.insurance) continue;
      if (q.answer === 'R') expect(q.options.canSurrender).toBe(true);
      if (q.answer === 'P') expect(q.options.canSplit).toBe(true);
      if (q.answer === 'D') expect(q.options.canDouble).toBe(true);
    }
  });
});

describe('progress sync', () => {
  it('keeps the best of both devices and the newest bankroll', () => {
    const a = emptyProgress();
    a.lessons = { goal: { at: 10, score: 60 } };
    a.drills = { flash: { plays: 3, best: 80, last: 80, at: 100 } };
    a.bankroll = 4200;
    a.bankrollAt = 500;
    a.xp = 90;
    a.table.hands = 40;
    const b = emptyProgress();
    b.lessons = { goal: { at: 20, score: 100 }, tags: { at: 30, score: 75 } };
    b.drills = { flash: { plays: 2, best: 100, last: 100, at: 200, bestMs: 9000 }, tag: { plays: 1, best: 50, last: 50, at: 50 } };
    b.bankroll = 5100;
    b.bankrollAt = 900;
    b.xp = 60;
    b.table.hands = 12;

    const m = mergeProgress(a, b);
    expect(m.lessons.goal).toEqual({ at: 10, score: 100 });
    expect(m.lessons.tags).toBeDefined();
    expect(m.drills.flash).toEqual({ plays: 3, best: 100, last: 100, at: 200, bestMs: 9000 });
    expect(m.drills.tag).toBeDefined();
    expect(m.bankroll).toBe(5100);
    expect(m.xp).toBe(90);
    expect(m.table.hands).toBe(40);
    expect(mergeProgress(b, a)).toEqual(m);
  });
});
