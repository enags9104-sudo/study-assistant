import type { AppSettings, QuizQuestion, ChatMessage, StudyProfile, Deck, LearnerProfile, InterviewTurn, TutorProfile, TutorUpdate } from '../types';

export interface AiCard { front: string; back: string }

// 按大学课程生成初始卡片（无需用户粘贴材料）
export async function generateCourseCards(settings: AppSettings, subject: string, level: string, count: number): Promise<AiCard[]> {
  const system = '你是大学课程卡片生成专家。为课程生成高质量的记忆卡片，作为学生初始学习资料。';
  const user = `请为大学课程《${subject}》（${level}）生成 ${count} 张记忆卡片，覆盖该课程起始阶段最核心的概念、定义、公式与记忆点。
要求：内容准确、表述简洁、便于记忆，正面为问题/知识点，背面为答案/解释。可适当包含核心公式（用 $...$ 括起）。
严格输出 json：{"cards":[{"front":"问题","back":"答案"}]}`;
  const raw = await callChat(settings, system, user, 0.3, true);
  const json = extractJson(raw);
  const cards: AiCard[] = (json.cards || []).slice(0, count);
  if (!cards.length) throw new AiError('AI 未生成有效卡片');
  return cards;
}

// 按大学课程生成初始练习题
export async function generateCourseQuiz(settings: AppSettings, subject: string, level: string, count: number): Promise<AssessmentQuestion[]> {
  const system = '你是大学课程出题专家。为课程生成单项选择题，检验学生对基础知识的掌握。';
  const user = `请为大学课程《${subject}》（${level}）生成 ${count} 道单项选择题，覆盖起始阶段核心知识点。
要求：题目要能区分掌握与未掌握，选项有迷惑性，附简短解析。
严格输出 json：{"questions":[{"topic":"章节/主题","question":"题目","options":["A","B","C","D"],"answerIndex":0,"explanation":"解析"}]}，answerIndex 从 0 开始。`;
  const raw = await callChat(settings, system, user, 0.4, true);
  const json = extractJson(raw);
  const questions = (json.questions || []).slice(0, count);
  if (!questions.length) throw new AiError('AI 未生成有效题目');
  return questions.map((q: any) => ({
    topic: String(q.topic || '未分类'),
    question: String(q.question),
    options: Array.isArray(q.options) ? q.options.map(String) : [],
    answerIndex: Number(q.answerIndex),
    explanation: String(q.explanation || ''),
  }));
}

export class AiError extends Error {}

function buildBody(messages: { role: string; content: string }[], settings: AppSettings, json: boolean) {
  const body: Record<string, unknown> = {
    model: settings.aiModel || 'deepseek-v4-flash',
    messages,
    temperature: 0.4,
  };
  if (json) body.response_format = { type: 'json_object' };
  return body;
}

async function callChat(
  settings: AppSettings,
  system: string,
  user: string,
  temperature = 0.4,
  json = false
): Promise<string> {
  if (!settings.aiBaseUrl || !settings.aiApiKey) {
    throw new AiError('请先在“设置”中配置 AI 服务地址与 API Key');
  }
  const url = settings.aiBaseUrl.replace(/\/+$/, '') + '/chat/completions';
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.aiApiKey}`,
      },
      body: JSON.stringify({
        ...buildBody(
          [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          settings,
          json
        ),
        temperature,
      }),
    });
  } catch {
    throw new AiError('无法连接 AI 服务，请检查网络与地址配置');
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new AiError(`AI 服务错误 (${res.status})：${text.slice(0, 200)}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new AiError('AI 返回内容为空');
  return content;
}

function extractJson(text: string): any {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new AiError('AI 返回格式无法解析');
  return JSON.parse(text.slice(start, end + 1));
}

export async function chatWithAi(
  settings: AppSettings,
  history: ChatMessage[],
  profile: StudyProfile,
  decks: Deck[],
  learner: string = '',
  kbText: string = ''
): Promise<string> {
  const system = `你是我的学习助手。我是一名学习者，以下是学习概况：
- 总复习次数：${profile.totalReviews}，卡片总数：${profile.totalCards}
- 练习正确率：${(profile.accuracy * 100).toFixed(0)}%（答对 ${profile.totalCorrect} / 共 ${profile.totalCorrect + profile.totalWrong}）
- 连续学习天数：${profile.currentStreak} 天
- 卡组：${decks.map((d) => d.name).join('、') || '暂无'}
${learner}
${
  kbText
    ? `\n以下是检索到的本地知识库内容（以 [n] 编号），回答时优先依据这些内容，可引用编号，如"根据我的笔记 [1]"；若问题与知识库无关则正常回答：\n\n${kbText}`
    : ''
}
请用中文回答，语气友好、简洁实用。可以答疑解惑、讲解概念、给出学习建议。结合我的学习画像和个人数据给出针对性建议。`;
  const messages = history.slice(-20).map((m) => ({ role: m.role, content: m.content }));
  const content = await callChat(settings, system, messages[0]?.content || '你好');
  return content;
}

export async function generateCards(settings: AppSettings, text: string, count: number): Promise<AiCard[]> {
  const system = '你是卡片生成专家。请从学习材料中提取核心知识点，生成复习卡片，要求内容准确、表述简洁、便于记忆。';
  const user = `请从以下学习材料中提取 ${count} 个最重要的知识点，生成记忆卡片。
严格输出 json：{"cards":[{"front":"问题或知识点名称","back":"答案或详细解释"}]}。

学习材料：
${text.slice(0, 6000)}`;
  const raw = await callChat(settings, system, user, 0.3, true);
  const json = extractJson(raw);
  const cards: AiCard[] = (json.cards || []).slice(0, count);
  if (!cards.length) throw new AiError('AI 未生成有效卡片');
  return cards;
}

export async function generateQuiz(settings: AppSettings, text: string, count: number): Promise<Omit<QuizQuestion, 'id' | 'createdAt' | 'wrongCount' | 'correctCount' | 'timesAnswered' | 'source' | 'deckId'>[]> {
  const system = '你是出题专家。请根据学习材料生成单项选择题，题目要考察核心概念，选项要有迷惑性，并提供解析。';
  const user = `请根据以下学习材料生成 ${count} 道单选题。
严格输出 json：{"questions":[{"topic":"主题","question":"题目","options":["A选项","B选项","C选项","D选项"],"answerIndex":0,"explanation":"解析"}]}，answerIndex 从 0 开始。

学习材料：
${text.slice(0, 6000)}`;
  const raw = await callChat(settings, system, user, 0.4, true);
  const json = extractJson(raw);
  const questions = (json.questions || []).slice(0, count);
  if (!questions.length) throw new AiError('AI 未生成有效题目');
  return questions.map((q: any) => ({
    topic: String(q.topic || '未分类'),
    question: String(q.question),
    options: Array.isArray(q.options) ? q.options.map(String) : [],
    answerIndex: Number(q.answerIndex),
    explanation: String(q.explanation || ''),
  }));
}

export async function getStudyAdvice(settings: AppSettings, profile: StudyProfile, weakDecks: Deck[], today: number, learner: string = ''): Promise<string> {
  const system = '你是学习规划专家，请根据学生的表现数据给出个性化学习建议。';
  const user = `我的学习数据：
- 今日已复习 ${profile.todayReviewed} 张卡片，学习 ${profile.todayStudiedMin} 分钟
- 累计复习 ${profile.totalReviews} 次，练习正确率 ${(profile.accuracy * 100).toFixed(0)}%
- 薄弱环节：${weakDecks.map((d) => d.name).join('、') || '无'}
- 今日待复习卡片 ${today} 张
${learner}

请用中文给出 3-5 条简洁、可执行、结合我画像的学习建议，输出 json：{"advice":["建议1","建议2",...]}`;
  const raw = await callChat(settings, system, user, 0.5, true);
  const json = extractJson(raw);
  const advice: string[] = (json.advice || []).map(String);
  return advice.join('\n');
}

export interface AssessmentQuestion {
  topic: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

// 水平测评：基于知识库内容出题，评测当前掌握程度
export async function generateAssessment(
  settings: AppSettings,
  material: string,
  scopeLabel: string,
  difficulty: string,
  count: number
): Promise<AssessmentQuestion[]> {
  const system = '你是水平测评专家。请根据提供的学习内容出选择题，用来准确评估学习者的当前水平。';
  const user = `请围绕"${scopeLabel}"这一学习范围，生成 ${count} 道难度为「${difficulty}」的单项选择题。
要求：
- 覆盖不同知识点，题目能区分出不熟悉与熟练的差异
- 选项要有迷惑性，正确答案只有一个
- 每道题附带简短解析
严格输出 json：{"questions":[{"topic":"主题","question":"题目","options":["A","B","C","D"],"answerIndex":0,"explanation":"解析"}]}，answerIndex 从 0 开始。

可依据的学习内容：
${material.slice(0, 8000)}`;
  const raw = await callChat(settings, system, user, 0.4, true);
  const json = extractJson(raw);
  const questions = (json.questions || []).slice(0, count);
  if (!questions.length) throw new AiError('AI 未生成有效题目');
  return questions.map((q: any) => ({
    topic: String(q.topic || '未分类'),
    question: String(q.question),
    options: Array.isArray(q.options) ? q.options.map(String) : [],
    answerIndex: Number(q.answerIndex),
    explanation: String(q.explanation || ''),
  }));
}

// 测评后的针对性提升建议
export async function assessmentAdvice(settings: AppSettings, material: string, scopeLabel: string): Promise<string> {
  const system = '你是学习导师，根据学生测评成绩给出针对性提升建议。';
  const user = `我在"${scopeLabel}"的测评中显得薄弱。请基于以下我的学习内容，给出 4-5 条具体、可执行的提升建议（如何复习、侧重点、学习方法）。
严格输出 json：{"advice":["建议1","建议2",...]}

学习内容：
${material.slice(0, 6000)}`;
  const raw = await callChat(settings, system, user, 0.5, true);
  const json = extractJson(raw);
  const advice: string[] = (json.advice || []).map(String);
  return advice.join('\n');
}

export interface InterviewResult {
  done: boolean;
  question?: string;
  profile?: {
    goal: string;
    subjects: string;
    weeklyHours: string;
    preferredTime: string;
    level: string;
    weakPoints: string;
    notes: string;
  };
}

// 学情访谈：AI 一次问一个问题，收集完 6 个方面后生成学习画像
export async function interviewTurn(settings: AppSettings, turns: InterviewTurn[], currentQuestion: string): Promise<InterviewResult> {
  const system = `你是学情访谈助手，正在通过对话了解用户的基本学习情况，以便提供个性化学习规划。
规则：
1. 一次只问一个问题，用亲切自然的中文，可基于用户上一条回答适当追问或肯定。
2. 按以下顺序覆盖 6 个方面：① 学习目标 ② 学习科目/内容 ③ 每周可投入时间 ④ 每天适合学习的时间段 ⑤ 当前水平与薄弱点 ⑥ 学习偏好或特殊要求。
3. 已问完第 ⑥ 个问题且用户已作答后，必须结束访谈。
4. 严格输出 json：
   - 未结束：{"done": false, "question": "下一个问题"}
   - 结束：{"done": true, "profile": {"goal": "…", "subjects": "…", "weeklyHours": "…", "preferredTime": "…", "level": "…", "weakPoints": "…", "notes": "…"}}，profile 字段用一两句话概括用户在对话中透露的信息。`;
  const history = turns
    .map((t) => `问：${t.question}\n答：${t.answer}`)
    .concat(`问：${currentQuestion}`)
    .join('\n\n');
  const raw = await callChat(
    settings,
    system,
    `以下是访谈进度（问题之间用空行分隔）：\n\n${history || '（刚开始，请提出第一个问题）'}`,
    0.5,
    true
  );
  const json = extractJson(raw);
  if (json.done) {
    const p = json.profile || {};
    return {
      done: true,
      profile: {
        goal: String(p.goal || ''),
        subjects: String(p.subjects || ''),
        weeklyHours: String(p.weeklyHours || ''),
        preferredTime: String(p.preferredTime || ''),
        level: String(p.level || ''),
        weakPoints: String(p.weakPoints || ''),
        notes: String(p.notes || ''),
      },
    };
  }
  return { done: false, question: String(json.question || '能再多告诉我一点吗？') };
}

// 把学习画像拼进 AI 系统提示，实现个性化
export function learnerContext(p: LearnerProfile): string {
  if (p.status !== 'completed') return '';
  return `\n学习者画像：
- 学习目标：${p.goal || '未提及'}
- 学习内容：${p.subjects || '未提及'}
- 每周可投入：${p.weeklyHours || '未提及'}
- 偏好时段：${p.preferredTime || '未提及'}
- 当前水平：${p.level || '未提及'}
- 薄弱点：${p.weakPoints || '未提及'}
- 其他：${p.notes || '未提及'}`;
}

// 把动态画像拼进系统提示（智能助教持续维护）
export function tutorContext(t: TutorProfile): string {
  const lines: string[] = [];
  lines.push(`- 正在学习：${t.subjects.length ? t.subjects.join('、') : '未记录'}`);
  lines.push(`- 已掌握：${t.mastered.length ? t.mastered.join('、') : '暂无记录'}`);
  lines.push(`- 学习中/强化中：${t.learning.length ? t.learning.join('、') : '暂无'}`);
  lines.push(`- 薄弱点：${t.weak.length ? t.weak.join('、') : '暂无记录'}`);
  if (t.level) lines.push(`- 水平评估：${t.level}`);
  if (t.style) lines.push(`- 学习风格：${t.style}`);
  if (t.goal) lines.push(`- 近期目标：${t.goal}`);
  if (t.meta) lines.push(`- 其他补充：${t.meta}`);
  lines.push(`- 已测 ${t.totalQuiz} 题，答对 ${t.correctQuiz} 题（${t.totalQuiz ? Math.round((t.correctQuiz / t.totalQuiz) * 100) : 0}%）`);
  const recent = t.quiz.slice(0, 3).map((q) => `  · ${q.topic} [${q.correct ? '✓' : '✗'}] ${q.note || ''}`).join('\n');
  if (recent) lines.push(`- 最近考察：\n${recent}`);
  return lines.join('\n');
}

// 智能助教：对话即学习，主动出题考察，系统预输入包含完整用户画像
export async function tutorChat(
  settings: AppSettings,
  history: ChatMessage[],
  study: StudyProfile,
  decks: Deck[],
  baseProfile: string,
  tutor: TutorProfile,
  kbText: string = ''
): Promise<string> {
  const system = `你是我的【智能助教】。我不只来答疑，而是用对话真正学会知识。你有三项核心职责：
1. 自由辅导：像耐心的私教一样讲解概念、拆解题目、回答任何学习问题，多用例子和类比。
2. 主动考察：不能只会讲，要主动出题检验我的掌握。结合我的薄弱点和当前话题，大约每 1~3 轮问答出一道小测验题，开头标注「🧪 小测验」；我作答后立即点评——答对则肯定并稍作延伸，答错则解释清楚并追问引导我。
3. 因材施教：讲解深度要贴合我的画像——已掌握内容不用重复讲，薄弱点要讲透。

规则：
- 当我说「考考我」「测一下」时，直接连续出题测试，测完总结我的掌握情况并给下一步建议。
- 语言自然、简洁、实用；公式用 $...$；必要时用列表。
- 不要编造我的画像中没有的细节，画像会由系统自动更新。

【我的完整画像】（系统预输入，持续完善中）
—— 学情访谈 ——
${baseProfile || '（尚未访谈，可不依赖此部分）'}
—— 动态知识画像 ——
${tutorContext(tutor)}
—— 学习行为数据 ——
- 累计复习 ${study.totalReviews} 次，卡片 ${study.totalCards} 张
- 练习正确率 ${(study.accuracy * 100).toFixed(0)}%（答对 ${study.totalCorrect} / ${study.totalCorrect + study.totalWrong}）
- 连续学习 ${study.currentStreak} 天 · 今日已复习 ${study.todayReviewed} 张 · 专注 ${study.todayStudiedMin} 分钟
- 我的卡组：${decks.map((d) => d.name).join('、') || '暂无'}
${
  kbText
    ? `\n本地知识库参考（可据其作答，引用编号）：\n${kbText}`
    : ''
}
每次对话后我会自动分析并更新上面的动态画像，所以请自然地在回答中贴合它。`;
  const messages = history.slice(-20).map((m) => ({ role: m.role, content: m.content }));
  const content = await callChat(settings, system, messages[0]?.content || '今天我们一起学习吧', 0.5);
  return content;
}

// 从一段对话中增量提取画像更新（随对话不断完善画像）
export async function extractTutorUpdate(
  settings: AppSettings,
  dialog: string,
  current: TutorProfile
): Promise<TutorUpdate | null> {
  const system = '你是学生画像分析师。根据一段对话片段，增量提取该学生的画像变化，输出 JSON。';
  const user = `请分析下面的师生对话，输出画像增量更新。格式：
{"subjects":["+科目"],"mastered":["+新掌握项"或"-已移除项"],"learning":["+学习中/强化中"],"weak":["+薄弱点"],"level":"整体水平一句话","style":"学习风格一句话","goal":"近期目标","meta":"其他补充","quiz":{"topic":"知识点","correct":true/false,"note":"助教点评10字内"}或null}
规则：
- "+项"表示新增/强化，"-项"表示移除（例如在对话中把某主题从薄弱转为掌握：weak:["-主题"], mastered:["+主题"]）。
- 只写对话中确有依据的信息，不确定的字段省略；quiz 仅在助教考察且学生作答时输出，否则为 null。
- 不要输出省略不用的字段。

学生当前画像（供参考）：
${tutorContext(current)}

对话片段：
${dialog}`;
  const raw = await callChat(settings, system, user, 0.2, true);
  const json = extractJson(raw);
  if (!json || typeof json !== 'object') return null;
  return {
    subjects: json.subjects, mastered: json.mastered, learning: json.learning, weak: json.weak,
    level: typeof json.level === 'string' ? json.level : undefined,
    style: typeof json.style === 'string' ? json.style : undefined,
    goal: typeof json.goal === 'string' ? json.goal : undefined,
    meta: typeof json.meta === 'string' ? json.meta : undefined,
    quiz: json.quiz && typeof json.quiz === 'object' ? json.quiz : null,
  } as TutorUpdate;
}
