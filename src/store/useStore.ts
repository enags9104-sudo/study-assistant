import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AppSettings, Card, CardReview, CardState, ChatMessage, Deck, LearnerProfile, Note,
  PlanTask, PomodoroSession, QuizAttempt, QuizQuestion, TutorProfile, TutorUpdate,
} from '../types';
import { createCard, gradeCard, isDue, isNew, mastery } from '../lib/srs';
import { startOfDay, todayStr } from '../lib/date';
import { nanoid } from 'nanoid';

interface State {
  initialized: boolean;
  decks: Deck[];
  cards: Card[];
  cardStates: Record<string, CardState>;
  reviews: CardReview[];
  notes: Note[];
  questions: QuizQuestion[];
  attempts: QuizAttempt[];
  tasks: PlanTask[];
  pomodoros: PomodoroSession[];
  chat: ChatMessage[];
  tutorChat: ChatMessage[];
  tutor: TutorProfile;
  settings: AppSettings;
  aiAdvice: string[];
  learner: LearnerProfile;
  newIntroDate: string; // 记录当日已引入新卡数（用于节流）
  newIntroCount: number;

  init: () => void;
  addDeck: (name: string, description: string, color: string) => string;
  updateDeck: (id: string, patch: Partial<Deck>) => void;
  deleteDeck: (id: string) => void;
  addCards: (deckId: string, cards: { front: string; back: string }[]) => void;
  updateCard: (id: string, patch: Partial<Card>) => void;
  deleteCard: (id: string) => void;
  submitReview: (cardId: string, deckId: string, quality: number) => void;

  addNote: (title: string, content: string) => string;
  updateNote: (id: string, patch: Partial<Note>) => void;
  deleteNote: (id: string) => void;

  addQuestions: (deckId: string, qs: Omit<QuizQuestion, 'id' | 'createdAt' | 'wrongCount' | 'correctCount' | 'timesAnswered' | 'source' | 'deckId'>[], source: 'manual' | 'ai') => void;
  deleteQuestion: (id: string) => void;
  recordAttempt: (questionId: string, deckId: string, correct: boolean, chosenIndex: number) => void;

  addTask: (t: Omit<PlanTask, 'id' | 'createdAt' | 'doneCount' | 'status'>) => string;
  updateTask: (id: string, patch: Partial<PlanTask>) => void;
  deleteTask: (id: string) => void;
  completeTask: (id: string, done: boolean) => void;
  addDoneCount: (id: string, n: number) => void;

  addPomodoro: (minutes: number, kind: 'focus' | 'break') => void;
  addChatMessage: (msg: { role: 'user' | 'assistant'; content: string }) => void;
  addTutorMessage: (msg: { role: 'user' | 'assistant'; content: string }) => void;
  updateTutor: (patch: Partial<Omit<TutorProfile, 'quiz'>>) => void;
  applyTutorUpdate: (up: TutorUpdate) => void;
  logTutorQuiz: (item: { topic: string; correct: boolean; note: string }) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  setAiAdvice: (advice: string[]) => void;
  startInterview: () => void;
  addInterviewTurn: (turn: { question: string; answer: string }) => void;
  completeInterview: (p: Partial<LearnerProfile>) => void;
  resetInterview: () => void;
  resetAll: () => void;
}

const COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];

function defaultLearner(): LearnerProfile {
  return {
    status: 'not-started',
    turns: [],
    goal: '', subjects: '', weeklyHours: '', preferredTime: '', level: '', weakPoints: '', notes: '',
    updatedAt: 0,
  };
}

function defaultTutor(): TutorProfile {
  return {
    subjects: [], mastered: [], learning: [], weak: [],
    level: '', style: '', goal: '', meta: '',
    quiz: [], totalQuiz: 0, correctQuiz: 0, updatedAt: 0,
  };
}

// 把 AI 返回的增量画像更新合并进当前画像："-项"移除，"+"或普通项新增
function mergeTutorList(list: string[], ins: unknown[] | undefined): string[] | null {
  if (!Array.isArray(ins)) return null;
  const out = [...list];
  ins.forEach((raw) => {
    const s = String(raw).trim();
    if (!s) return;
    if (s.startsWith('-')) {
      const name = s.slice(1).trim();
      if (!name) return;
      for (let i = out.length - 1; i >= 0; i--) {
        if (out[i] === name || out[i].includes(name) || name.includes(out[i])) out.splice(i, 1);
      }
    } else {
      const name = (s.startsWith('+') ? s.slice(1) : s).trim();
      if (name && !out.some((x) => x === name || x.includes(name) || name.includes(x))) out.push(name);
    }
  });
  return out.slice(0, 40);
}

export function applyTutorUpdate(cur: TutorProfile, up: TutorUpdate): TutorProfile {
  const next = { ...cur };
  next.subjects = mergeTutorList(cur.subjects, up.subjects) ?? cur.subjects;
  next.mastered = mergeTutorList(cur.mastered, up.mastered) ?? cur.mastered;
  next.learning = mergeTutorList(cur.learning, up.learning) ?? cur.learning;
  next.weak = mergeTutorList(cur.weak, up.weak) ?? cur.weak;
  if (typeof up.level === 'string' && up.level) next.level = up.level;
  if (typeof up.style === 'string' && up.style) next.style = up.style;
  if (typeof up.goal === 'string' && up.goal) next.goal = up.goal;
  if (typeof up.meta === 'string' && up.meta) next.meta = up.meta;
  if (up.quiz && up.quiz.topic) {
    next.quiz = [{ ...up.quiz, at: Date.now() }, ...cur.quiz].slice(0, 20);
    next.totalQuiz = cur.totalQuiz + 1;
    next.correctQuiz = cur.correctQuiz + (up.quiz.correct ? 1 : 0);
  }
  next.updatedAt = Date.now();
  return next;
}

function sampleData(): Partial<State> {
  const now = Date.now();
  const deckId = nanoid();
  const noteId = nanoid();
  const qs: QuizQuestion[] = [
    {
      id: nanoid(), deckId, topic: '学习助手', question: '间隔重复（Spaced Repetition）的核心思想是什么？',
      options: ['在遗忘之前安排复习，以最优间隔巩固记忆', '一次性重复越多越好', '只复习最难的卡片', '每天固定时间学习'],
      answerIndex: 0, explanation: '间隔重复利用遗忘曲线，在记忆即将消退时安排复习，事半功倍。', source: 'manual',
      createdAt: now, wrongCount: 0, correctCount: 0, timesAnswered: 0,
    },
    {
      id: nanoid(), deckId, topic: '学习助手', question: 'SM-2 算法中，一张卡片连续答对两次后，下一次间隔大约是多少天？',
      options: ['1 天', '6 天', '21 天', '30 天'],
      answerIndex: 1, explanation: 'SM-2 中第 1 次间隔 1 天，第 2 次 6 天，之后乘以难度系数递增。', source: 'manual',
      createdAt: now, wrongCount: 0, correctCount: 0, timesAnswered: 0,
    },
    {
      id: nanoid(), deckId, topic: '学习助手', question: '本学习助手的核心功能不包括以下哪项？',
      options: ['记忆卡片复习', '笔记管理', '视频剪辑', '做题练习与错题本'],
      answerIndex: 2, explanation: '学习助手专注记忆、笔记、练习、计划四大功能，并提供 AI 智能服务。', source: 'manual',
      createdAt: now, wrongCount: 0, correctCount: 0, timesAnswered: 0,
    },
  ];
  return {
    initialized: true,
    newIntroDate: todayStr(),
    newIntroCount: 0,
    decks: [{ id: deckId, name: '示例卡组', description: '系统自动创建的示例，可删除后创建自己的卡组', color: COLORS[0], createdAt: now, reverseCards: false }],
    cards: [
      { id: nanoid(), deckId, front: '什么是间隔重复？', back: '在遗忘即将发生之前安排复习，通过逐步拉长的间隔将知识牢固地写入长期记忆。', createdAt: now },
      { id: nanoid(), deckId, front: 'SM-2 复习按钮有哪几个等级？', back: '0-5 六个等级：0 完全忘记、1 错误但记得、2 错误但勉强记得、3 答对但困难、4 答对且顺利、5 完美。', createdAt: now },
      { id: nanoid(), deckId, front: '本学习助手有哪些模块？', back: '记忆卡片、笔记、做题练习、学习计划、数据分析、AI 答疑与智能规划。', createdAt: now },
    ],
    notes: [{
      id: noteId, title: '欢迎使用学习助手 🎓', tags: ['使用指南'],
      content: `# 欢迎使用学习助手\n\n这是一个**本地存储**的学习工具，你的所有数据都保存在浏览器中。\n\n## 快速上手\n\n1. **记忆卡片**：创建卡组，添加卡片，按遗忘曲线自动安排复习\n2. **做题练习**：生成题目或手动录入，系统会记录错题并评估掌握度\n3. **学习计划**：管理每日任务，配合番茄钟专注学习\n4. **AI 助手**：在「设置」中配置 API 后，可用 AI 自动生成卡片、题目，还能答疑聊天\n\n## 小技巧\n\n- 复习时诚实打分，算法才能准确预测你的遗忘曲线\n- 做题正确率低于 60% 的知识点会被自动加入巩固计划\n`,
      deckIds: [], createdAt: now, updatedAt: now,
    }],
    questions: qs,
    chat: [{ id: nanoid(), role: 'assistant', content: '你好！我是你的 AI 学习助手。配置好 API 后，我可以帮你答疑、生成卡片和题目。现在可以先试试记忆卡片复习～', createdAt: now }],
  };
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      initialized: false,
      decks: [],
      cards: [],
      cardStates: {},
      reviews: [],
      notes: [],
      questions: [],
      attempts: [],
      tasks: [],
      pomodoros: [],
      chat: [],
      tutorChat: [],
      tutor: defaultTutor(),
      settings: { aiBaseUrl: 'https://api.deepseek.com', aiApiKey: '', aiModel: 'deepseek-v4-flash', kbEnabled: true, desiredRetention: 0.9, newCardsPerDay: 20, maxReviewsPerDay: 100 },
      aiAdvice: [],
      learner: defaultLearner(),
      newIntroDate: todayStr(),
      newIntroCount: 0,

      init: () => {
        if (!get().initialized) set(sampleData());
      },

      addDeck: (name, description, color) => {
        const id = nanoid();
        set((s) => ({
          decks: [...s.decks, { id, name, description, color, createdAt: Date.now() }],
        }));
        return id;
      },
      updateDeck: (id, patch) =>
        set((s) => ({ decks: s.decks.map((d) => (d.id === id ? { ...d, ...patch } : d)) })),
      deleteDeck: (id) =>
        set((s) => ({
          decks: s.decks.filter((d) => d.id !== id),
          cards: s.cards.filter((c) => c.deckId !== id),
          questions: s.questions.filter((q) => q.deckId !== id),
          notes: s.notes.map((n) => ({ ...n, deckIds: n.deckIds.filter((x) => x !== id) })),
        })),

      addCards: (deckId, cards) =>
        set((s) => {
          const now = Date.now();
          const reverse = s.decks.find((d) => d.id === deckId)?.reverseCards;
          const newCards = cards.flatMap((c) => {
            const base = { deckId, createdAt: now };
            const normal = { id: nanoid(), ...base, front: c.front.trim(), back: c.back.trim() };
            if (reverse) {
              const rev = { id: nanoid(), ...base, front: c.back.trim(), back: c.front.trim() };
              return [normal, rev];
            }
            return [normal];
          });
          const states: Record<string, CardState> = {};
          newCards.forEach((c) => (states[c.id] = createCard()));
          return { cards: [...s.cards, ...newCards], cardStates: { ...s.cardStates, ...states } };
        }),
      updateCard: (id, patch) =>
        set((s) => ({ cards: s.cards.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
      deleteCard: (id) =>
        set((s) => {
          const states = { ...s.cardStates };
          delete states[id];
          return { cards: s.cards.filter((c) => c.id !== id), cardStates: states };
        }),

      submitReview: (cardId, deckId, quality) =>
        set((s) => {
          const prev = s.cardStates[cardId];
          const wasNew = !prev || prev.reps === 0;
          const nowDate = todayStr();
          const introBase = s.newIntroDate === nowDate ? s.newIntroCount : 0;
          const desired = s.settings.desiredRetention || 0.9;
          const next = gradeCard(prev, quality, desired);
          return {
            cardStates: { ...s.cardStates, [cardId]: next },
            reviews: [...s.reviews, { id: nanoid(), cardId, deckId, quality, reviewedAt: Date.now() }],
            newIntroDate: nowDate,
            newIntroCount: wasNew ? introBase + 1 : introBase,
          };
        }),

      addNote: (title, content) => {
        const id = nanoid();
        const now = Date.now();
        set((s) => ({ notes: [{ id, title, content, tags: [], deckIds: [], createdAt: now, updatedAt: now }, ...s.notes] }));
        return id;
      },
      updateNote: (id, patch) =>
        set((s) => ({
          notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n)),
        })),
      deleteNote: (id) => set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })),

      addQuestions: (deckId, qs, source) =>
        set((s) => {
          const now = Date.now();
          const newQs = qs.map((q) => ({
            ...q, id: nanoid(), deckId, source, createdAt: now, wrongCount: 0, correctCount: 0, timesAnswered: 0,
          }));
          return { questions: [...s.questions, ...newQs] };
        }),
      deleteQuestion: (id) => set((s) => ({ questions: s.questions.filter((q) => q.id !== id) })),
      recordAttempt: (questionId, deckId, correct, chosenIndex) =>
        set((s) => ({
          attempts: [...s.attempts, { id: nanoid(), questionId, deckId, answeredAt: Date.now(), correct, chosenIndex }],
          questions: s.questions.map((q) =>
            q.id === questionId
              ? {
                  ...q,
                  timesAnswered: q.timesAnswered + 1,
                  correctCount: q.correctCount + (correct ? 1 : 0),
                  wrongCount: q.wrongCount + (correct ? 0 : 1),
                }
              : q
          ),
        })),

      addTask: (t) => {
        const id = nanoid();
        set((s) => ({
          tasks: [...s.tasks, { ...t, id, doneCount: 0, status: 'pending', createdAt: Date.now() }],
        }));
        return id;
      },
      updateTask: (id, patch) =>
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
      deleteTask: (id) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) })),
      completeTask: (id, done) =>
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, status: done ? 'done' : 'pending' } : t)) })),
      addDoneCount: (id, n) =>
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, doneCount: t.doneCount + n } : t)) })),

      addPomodoro: (minutes, kind) =>
        set((s) => ({ pomodoros: [...s.pomodoros, { id: nanoid(), startedAt: Date.now(), minutes, kind, completed: true }] })),

      addChatMessage: (msg) =>
        set((s) => ({ chat: [...s.chat, { id: nanoid(), createdAt: Date.now(), ...msg }] })),
      addTutorMessage: (msg) =>
        set((s) => ({ tutorChat: [...s.tutorChat, { id: nanoid(), createdAt: Date.now(), ...msg }] })),
      updateTutor: (patch) => set((s) => ({ tutor: { ...s.tutor, ...patch, updatedAt: Date.now() } })),
      applyTutorUpdate: (up) => set((s) => ({ tutor: applyTutorUpdate(s.tutor, up) })),
      logTutorQuiz: (item) => {
        const at = Date.now();
        set((s) => ({
          tutor: {
            ...s.tutor,
            quiz: [{ ...item, at }, ...s.tutor.quiz].slice(0, 20),
            totalQuiz: s.tutor.totalQuiz + 1,
            correctQuiz: s.tutor.correctQuiz + (item.correct ? 1 : 0),
            updatedAt: at,
          },
        }));
      },

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      setAiAdvice: (advice) => set({ aiAdvice: advice }),
      startInterview: () =>
        set((s) => ({ learner: { ...s.learner, status: 'interviewing', turns: [], updatedAt: Date.now() } })),
      addInterviewTurn: (turn) =>
        set((s) => ({ learner: { ...s.learner, turns: [...s.learner.turns, turn], updatedAt: Date.now() } })),
      completeInterview: (p) =>
        set((s) => ({ learner: { ...s.learner, ...p, status: 'completed', updatedAt: Date.now() } })),
      resetInterview: () => set({ learner: defaultLearner() }),
      resetAll: () => {
        const s = sampleData();
        set((cur) => ({ ...cur, ...s }));
      },
    }),
    {
      name: 'study-assistant-store',
      version: 3,
      migrate: (persisted, version) => {
        const p = persisted as any;
        if (!p || typeof p !== 'object') return persisted as any;
        if (version < 2 && p.cardStates) {
          // SM-2 旧格式(ease/interval/dueAt) -> FSRS 新格式
          const newStates: Record<string, CardState> = {};
          for (const [id, st] of Object.entries(p.cardStates) as any[]) {
            if (st && typeof st === 'object' && 'ease' in st) {
              const c = createCard();
              c.reps = st.reps || 0;
              if (st.dueAt) c.due = Math.max(st.dueAt, Date.now());
              newStates[id] = c;
            } else {
              newStates[id] = st;
            }
          }
          p.cardStates = newStates;
        }
        // 补齐旧设置缺省字段
        p.settings = {
          aiBaseUrl: 'https://api.deepseek.com', aiApiKey: '', aiModel: 'deepseek-v4-flash',
          desiredRetention: 0.9, newCardsPerDay: 20, maxReviewsPerDay: 100,
          ...(p.settings || {}),
        };
        if (version < 3) {
          // v2 -> v3：新增智能助教对话与动态画像
          if (!p.tutor) p.tutor = defaultTutor();
          if (!Array.isArray(p.tutorChat)) p.tutorChat = [];
        }
        p.newIntroDate = p.newIntroDate || todayStr();
        p.newIntroCount = p.newIntroCount || 0;
        return p as any;
      },
      partialize: (s) => ({
        initialized: s.initialized, decks: s.decks, cards: s.cards, cardStates: s.cardStates,
        reviews: s.reviews, notes: s.notes, questions: s.questions, attempts: s.attempts,
        tasks: s.tasks, pomodoros: s.pomodoros, chat: s.chat, tutorChat: s.tutorChat, tutor: s.tutor,
        settings: s.settings,
        aiAdvice: s.aiAdvice, learner: s.learner, newIntroDate: s.newIntroDate, newIntroCount: s.newIntroCount,
      }),
    }
  )
);

// ---------- 选择器 / 派生数据 ----------

export function deckMastery(deckId: string): number {
  const s = useStore.getState();
  const cards = s.cards.filter((c) => c.deckId === deckId);
  if (!cards.length) return 0;
  const sum = cards.reduce((acc, c) => acc + mastery(s.cardStates[c.id]), 0);
  return sum / cards.length;
}

export function deckAccuracy(deckId: string): number | null {
  const s = useStore.getState();
  const attempts = s.attempts.filter((a) => a.deckId === deckId);
  if (!attempts.length) return null;
  return attempts.filter((a) => a.correct).length / attempts.length;
}

export function dueCardsByDeck(deckId: string): Card[] {
  const s = useStore.getState();
  return s.cards.filter((c) => c.deckId === deckId && isDue(s.cardStates[c.id]));
}

export function dueCount(): number {
  const s = useStore.getState();
  return s.cards.filter((c) => isDue(s.cardStates[c.id])).length;
}

export function newCardsCount(deckId: string): number {
  const s = useStore.getState();
  return s.cards.filter((c) => c.deckId === deckId && isNew(s.cardStates[c.id])).length;
}

// 今日剩余可学新卡数（节流）
export function remainingNewToday(): number {
  const s = useStore.getState();
  const quota = s.settings.newCardsPerDay || 20;
  const used = s.newIntroDate === todayStr() ? s.newIntroCount : 0;
  return Math.max(0, quota - used);
}

// 今日剩余可复习数（节流）
export function remainingReviewsToday(): number {
  const s = useStore.getState();
  const quota = s.settings.maxReviewsPerDay || 100;
  const used = s.reviews.filter((r) => todayStr(r.reviewedAt) === todayStr()).length;
  return Math.max(0, quota - used);
}

export function totalMastery(): number {
  const s = useStore.getState();
  const decks = s.decks;
  if (!decks.length) return 0;
  const sum = decks.reduce((acc, d) => acc + deckMastery(d.id), 0);
  return sum / decks.length;
}

export function overallAccuracy(): number | null {
  const s = useStore.getState();
  if (!s.attempts.length) return null;
  return s.attempts.filter((a) => a.correct).length / s.attempts.length;
}

export function currentStreak(): number {
  const s = useStore.getState();
  const days = new Set<string>();
  s.reviews.forEach((r) => days.add(todayStr(r.reviewedAt)));
  s.attempts.forEach((a) => days.add(todayStr(a.answeredAt)));
  s.pomodoros.forEach((p) => days.add(todayStr(p.startedAt)));
  let streak = 0;
  let cursor = startOfDay(Date.now());
  while (days.has(todayStr(cursor))) {
    streak += 1;
    cursor = startOfDay(cursor - 1);
  }
  return streak;
}

export function todayReviewed(): number {
  const s = useStore.getState();
  const t = todayStr();
  return s.reviews.filter((r) => todayStr(r.reviewedAt) === t).length;
}

export function todayStudiedMin(): number {
  const s = useStore.getState();
  const t = todayStr();
  return s.pomodoros.filter((p) => p.kind === 'focus' && todayStr(p.startedAt) === t).reduce((a, p) => a + p.minutes, 0);
}

export function todayAttempts(): { correct: number; total: number } {
  const s = useStore.getState();
  const t = todayStr();
  const list = s.attempts.filter((a) => todayStr(a.answeredAt) === t);
  return { correct: list.filter((a) => a.correct).length, total: list.length };
}

// 找出薄弱卡组：练习次数 >= 2 且正确率 < 0.6，或掌握度低
export function weakDecks(): Deck[] {
  const s = useStore.getState();
  return s.decks.filter((d) => {
    const acc = deckAccuracy(d.id);
    const attempts = s.attempts.filter((a) => a.deckId === d.id);
    if (attempts.length >= 2 && acc !== null && acc < 0.6) return true;
    return deckMastery(d.id) < 0.3 && s.cards.some((c) => c.deckId === d.id);
  });
}

// 根据练习结果动态调整学习计划：为薄弱卡组自动生成巩固任务
export function autoPlanFromData(): void {
  const s = useStore.getState();
  const today = todayStr();
  weakDecks().forEach((d) => {
    const exists = s.tasks.some((t) => t.auto && t.deckId === d.id && t.date === today);
    if (exists) return;
    const acc = deckAccuracy(d.id);
    const master = deckMastery(d.id);
    const title = acc !== null && acc < 0.6
      ? `巩固「${d.name}」薄弱知识点（正确率 ${(acc * 100).toFixed(0)}%）`
      : `加强「${d.name}」的掌握（当前掌握度 ${Math.round(master * 100)}%）`;
    s.addTask({ deckId: d.id, title, type: acc !== null && acc < 0.6 ? 'quiz' : 'review', date: today, auto: true });
  });
}

export function cardStateOf(cardId: string): CardState {
  return useStore.getState().cardStates[cardId] || createCard();
}
