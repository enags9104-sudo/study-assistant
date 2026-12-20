// FSRS (Free Spaced Repetition Scheduler) 间隔重复算法封装
// 替代自研 SM-2，基于 open-spaced-repetition/ts-fsrs
import { createEmptyCard, fsrs, generatorParameters, Rating } from 'ts-fsrs';
import type { CardState } from '../types';

type FsrsCard = any;

function fromFsrs(c: FsrsCard): CardState {
  const due = c?.due ? new Date(c.due).getTime() : Date.now();
  return {
    due,
    stability: Number(c?.stability ?? 0),
    difficulty: Number(c?.difficulty ?? 0),
    reps: Number(c?.reps ?? 0),
    lapses: Number(c?.lapses ?? 0),
    state: Number(c?.state ?? 0),
    lastReview: c?.last_review ? new Date(c.last_review).getTime() : 0,
    lastRating: -1,
  };
}

function toFsrs(c: CardState): FsrsCard {
  const base = createEmptyCard() as FsrsCard;
  return {
    ...base,
    due: new Date(c.due || Date.now()),
    stability: c.stability || base.stability,
    difficulty: c.difficulty || base.difficulty,
    reps: c.reps || 0,
    lapses: c.lapses || 0,
    state: c.state,
    last_review: c.lastReview ? new Date(c.lastReview) : undefined,
    last_elapsed_days: c.lastReview ? Math.max(0, Math.round((c.due - c.lastReview) / 86400000)) : 0,
  };
}

export function createCard(): CardState {
  return fromFsrs(createEmptyCard());
}

// 打分 0-3 -> Again/Hard/Good/Easy
const RATINGS: Rating[] = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy];

export function gradeCard(state: CardState | undefined, rating: number, desiredRetention = 0.9): CardState {
  // ts-fsrs 参数为 request_retention（目标记忆率）
  const s = fsrs(generatorParameters({ request_retention: Math.min(Math.max(desiredRetention, 0.7), 0.97) }) as any);
  const card = toFsrs(state || createCard());
  const r = RATINGS[Math.min(Math.max(Math.floor(rating), 0), 3)] ?? Rating.Good;
  const next = s.next(card, new Date(), r as any);
  const out = fromFsrs(next.card);
  out.lastRating = Math.min(Math.max(Math.floor(rating), 0), 3);
  return out;
}

export function isDue(state: CardState | undefined): boolean {
  if (!state) return true;
  return state.due <= Date.now();
}

export function isNew(state: CardState | undefined): boolean {
  if (!state) return true;
  return state.reps === 0;
}

export function intervalDays(state: CardState | undefined): number {
  if (!state || state.reps <= 0) return 0;
  const base = state.lastReview ? Number(state.lastReview) : Date.now();
  return Math.max(1, Math.round((state.due - base) / 86400000));
}

// 掌握度估算 0-1：结合记忆强度与复习次数
export function mastery(state: CardState | undefined): number {
  if (!state || state.reps === 0) return 0;
  const s = Math.min(Number(state.stability) / 21, 1);
  const rep = Math.min(state.reps / 4, 1);
  return Math.round((s * 0.7 + rep * 0.3) * 100) / 100;
}
