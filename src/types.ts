export interface Deck {
  id: string;
  name: string;
  description: string;
  color: string;
  createdAt: number;
  reverseCards?: boolean;
}

export interface Card {
  id: string;
  deckId: string;
  front: string;
  back: string;
  createdAt: number;
}

export interface CardReview {
  id: string;
  cardId: string;
  deckId: string;
  quality: number; // 0-3 = Again/Hard/Good/Easy（FSRS）
  reviewedAt: number;
}

// FSRS 卡片状态（DSR 模型）
export interface CardState {
  due: number; // ms（到期时间，来自 FSRS due）
  stability: number; // 记忆强度（天）
  difficulty: number; // 难度(1-10)
  reps: number; // 复习次数
  lapses: number; // 遗忘次数
  state: number; // 0=新 1=学习中 2=复习中 3=重学中
  lastReview: number; // ms
  lastRating: number; // 0-3
}

export interface Note {
  id: string;
  title: string;
  content: string;
  tags: string[];
  deckIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface QuizQuestion {
  id: string;
  deckId: string; // 'all' 表示通用题库
  topic: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  source: 'manual' | 'ai';
  createdAt: number;
  wrongCount: number;
  correctCount: number;
  timesAnswered: number;
}

export interface QuizAttempt {
  id: string;
  questionId: string;
  deckId: string;
  answeredAt: number;
  correct: boolean;
  chosenIndex: number;
}

export type TaskType = 'review' | 'new-cards' | 'quiz' | 'note' | 'custom';
export type TaskStatus = 'pending' | 'done';

export interface PlanTask {
  id: string;
  deckId?: string;
  title: string;
  type: TaskType;
  targetCount?: number;
  doneCount: number;
  date: string; // YYYY-MM-DD
  status: TaskStatus;
  auto: boolean; // 是否由系统自动生成
  createdAt: number;
}

export interface PomodoroSession {
  id: string;
  startedAt: number;
  minutes: number;
  kind: 'focus' | 'break';
  completed: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
}

export interface AppSettings {
  aiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  kbEnabled: boolean;
  desiredRetention: number; // 目标记忆率 0.7-0.97
  newCardsPerDay: number; // 每日新卡上限
  maxReviewsPerDay: number; // 每日复习上限
}

export type InterviewStatus = 'not-started' | 'interviewing' | 'completed';

export interface InterviewTurn {
  question: string;
  answer: string;
}

export interface LearnerProfile {
  status: InterviewStatus;
  turns: InterviewTurn[];
  goal: string;
  subjects: string;
  weeklyHours: string;
  preferredTime: string;
  level: string;
  weakPoints: string;
  notes: string;
  updatedAt: number;
}

export interface StudyProfile {
  totalReviews: number;
  totalCards: number;
  totalCorrect: number;
  totalWrong: number;
  accuracy: number; // 0-1
  currentStreak: number;
  todayReviewed: number;
  todayStudiedMin: number;
}

// 智能助教对话中被考察的一次记录
export interface TutorQuiz {
  topic: string; // 考察的知识点
  correct: boolean; // 是否答对
  note: string; // 助教点评/记录
  at: number;
}

// 随对话不断完善的动态画像（智能助教持续维护）
export interface TutorProfile {
  subjects: string[]; // 正在学习的科目
  mastered: string[]; // 已掌握的知识点
  learning: string[]; // 学习中/强化中
  weak: string[]; // 薄弱点
  level: string; // 整体水平一句话
  style: string; // 学习风格偏好
  goal: string; // 近期目标
  meta: string; // 其他补充
  quiz: TutorQuiz[]; // 最近考察记录
  totalQuiz: number; // 累计考察题数
  correctQuiz: number; // 答对题数
  updatedAt: number;
}

// 画像增量更新（AI 解析一次对话得到的结果）
export interface TutorUpdate {
  subjects?: string[];
  mastered?: string[];
  learning?: string[];
  weak?: string[];
  level?: string;
  style?: string;
  goal?: string;
  meta?: string;
  quiz?: { topic: string; correct: boolean; note: string } | null;
}
