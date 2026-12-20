import { useMemo, useState } from 'react';
import { useStore, autoPlanFromData } from '../store/useStore';
import { generateAssessment, assessmentAdvice } from '../lib/ai';
import { buildKb } from '../lib/kb';
import { useToasts } from '../components/Layout';
import type { AssessmentQuestion } from '../lib/ai';

type Phase = 'config' | 'making' | 'taking' | 'result';

const DIFFICULTIES = [
  { value: '基础入门', label: '🌱 基础入门', desc: '考查基本概念' },
  { value: '综合进阶', label: '📈 综合进阶', desc: '检验理解与应用' },
  { value: '高难挑战', label: '🔥 高难挑战', desc: '考察深度与细节' },
];

function levelOf(score: number): { label: string; icon: string; color: string; desc: string } {
  if (score >= 90) return { label: '精通', icon: '🏆', color: 'var(--green)', desc: '掌握扎实，可以尝试挑战更深内容' };
  if (score >= 75) return { label: '熟练', icon: '🌟', color: 'var(--green)', desc: '整体掌握良好，个别盲区需补强' };
  if (score >= 60) return { label: '进阶', icon: '📈', color: 'var(--blue)', desc: '基础已建立，需要系统复习巩固' };
  if (score >= 40) return { label: '入门', icon: '🌱', color: 'var(--amber)', desc: '初步接触，建议从头系统学习' };
  return { label: '起步', icon: '🪜', color: 'var(--red)', desc: '刚起步，建议先从基础概念学起' };
}

export default function Assessment() {
  const decks = useStore((s) => s.decks);
  const allQuestions = useStore((s) => s.questions);
  const settings = useStore((s) => s.settings);
  const { push, render } = useToasts();

  const [phase, setPhase] = useState<Phase>('config');
  const [scope, setScope] = useState('all');
  const [difficulty, setDifficulty] = useState('基础入门');
  const [count, setCount] = useState(10);
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [answers, setAnswers] = useState<{ q: AssessmentQuestion; chosen: number }[]>([]);
  const [cur, setCur] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [advice, setAdvice] = useState('');
  const [adviceLoading, setAdviceLoading] = useState(false);

  const kbMaterial = useMemo(() => {
    const chunks = buildKb(useStore.getState().decks, useStore.getState().cards, useStore.getState().notes, allQuestions);
    const filtered = scope === 'all' ? chunks : chunks.filter((c) => c.type === 'card' && c.sourceId === scope);
    return filtered.map((c) => c.content).join('\n');
  }, [scope, allQuestions]);

  const scopeLabel = scope === 'all' ? '全部知识' : decks.find((d) => d.id === scope)?.name || '所学知识';

  const start = async () => {
    if (!kbMaterial.trim()) return push('当前范围没有可测的知识，请先添加卡片或笔记', 'error');
    setPhase('making');
    setQuestions([]);
    setAnswers([]);
    try {
      const qs = await generateAssessment(settings, kbMaterial, scopeLabel, difficulty, count);
      setQuestions(qs);
      setCur(0);
      setChosen(null);
      setPhase('taking');
    } catch (e: any) {
      push(e.message || '测评生成失败', 'error');
      setPhase('config');
    }
  };

  const answer = (i: number) => {
    if (chosen !== null) return;
    const q = questions[cur];
    const correct = i === q.answerIndex;
    // 记录到全局错题本/数据（decks 内题目计入对应卡组）
    const deckId = scope === 'all' ? 'all' : scope;
    useStore.getState().recordAttempt(q.topic + '_' + cur, deckId, correct, i);
    setChosen(i);
    const newAnswers = [...answers, { q, chosen: i }];
    setAnswers(newAnswers);
    if (cur + 1 >= questions.length) {
      setTimeout(() => { setPhase('result'); autoPlanFromData(); }, 1000);
    } else {
      setTimeout(() => { setCur(cur + 1); setChosen(null); }, 1000);
    }
  };

  const correct = answers.filter((a) => a.chosen === a.q.answerIndex).length;
  const rate = answers.length ? correct / answers.length : 0;
  const score = Math.round(rate * 100);
  const level = levelOf(score);

  const topicStats = useMemo(() => {
    const map = new Map<string, { correct: number; total: number }>();
    answers.forEach((a) => {
      const t = a.q.topic || '未分类';
      const cur = map.get(t) || { correct: 0, total: 0 };
      cur.total += 1;
      if (a.chosen === a.q.answerIndex) cur.correct += 1;
      map.set(t, cur);
    });
    return [...map.entries()].map(([topic, v]) => ({ topic, ...v, pct: v.total ? Math.round((v.correct / v.total) * 100) : 0 }));
  }, [answers]);

  const loadAdvice = async () => {
    setAdviceLoading(true);
    try {
      const a = await assessmentAdvice(settings, kbMaterial, scopeLabel);
      setAdvice(a);
    } catch (e: any) {
      push(e.message || '生成失败', 'error');
    } finally {
      setAdviceLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">🎯 水平测评</div>
          <div className="page-sub">AI 基于你的学习内容出题并评测当前水平，自动更新学习计划</div>
        </div>
      </div>

      {phase === 'config' && (
        <div style={{ maxWidth: 560 }}>
          <div className="card-panel">
            <h3>测评设置</h3>
            <div className="form-row">
              <label className="label">测评范围</label>
              <select className="select" value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="all">全部知识（{useStore.getState().cards.length} 张卡片 + {useStore.getState().notes.length} 篇笔记）</option>
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}（{useStore.getState().cards.filter((c) => c.deckId === d.id).length} 张卡片）</option>
                ))}
              </select>
            </div>
            <div className="form-row">
              <label className="label">难度</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.value}
                    className="btn"
                    style={{ borderColor: difficulty === d.value ? 'var(--primary)' : 'var(--border)', background: difficulty === d.value ? 'var(--primary-soft)' : 'var(--surface)' }}
                    onClick={() => setDifficulty(d.value)}
                  >
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{d.label}</div>
                    <div style={{ fontSize: 11, opacity: 0.8 }}>{d.desc}</div>
                  </button>
                ))}
              </div>
            </div>
            <div className="form-row">
              <label className="label">题量：{count} 题</label>
              <input className="select" type="range" min={5} max={20} step={5} value={count} onChange={(e) => setCount(Number(e.target.value))} style={{ padding: 0 }} />
            </div>
            {!kbMaterial.trim() && <p className="text-red small mb-8">当前范围没有可用于测评的知识，请先添加卡片或笔记。</p>}
            <button className="btn btn-primary btn-block" onClick={start}>开始测评</button>
            <p className="small muted mt-8">测评会生成全新题目（不重复题库），答错的题会自动进入错题本并加入学习计划。</p>
          </div>
        </div>
      )}

      {phase === 'making' && (
        <div className="card-panel empty">
          <div className="icon" style={{ display: 'flex', justifyContent: 'center' }}><span className="spin" style={{ width: 32, height: 32, borderWidth: 3 }}></span></div>
          <div>AI 正在根据你的学习内容出题（{scopeLabel} · {difficulty}）…<br />请稍候</div>
        </div>
      )}

      {phase === 'taking' && questions[cur] && (
        <div style={{ maxWidth: 680, margin: '0 auto' }}>
          <div className="flex-between mb-16">
            <span className="small">第 {cur + 1} / {questions.length} 题</span>
            <div className="progress" style={{ flex: 1, margin: '0 16px' }}>
              <div style={{ width: `${(cur / questions.length) * 100}%` }}></div>
            </div>
            <span className="small">{scopeLabel} · {difficulty}</span>
          </div>
          <div className="card-panel mb-16">
            <div className="tag mb-8">{questions[cur].topic}</div>
            <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 18 }}>{questions[cur].question}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {questions[cur].options.map((opt, i) => {
                const isChosen = chosen === i;
                const isCorrect = i === questions[cur].answerIndex;
                let bg = 'var(--surface-2)';
                let border = 'transparent';
                if (chosen !== null) {
                  if (isCorrect) { bg = 'var(--green-soft)'; border = 'var(--green)'; }
                  else if (isChosen) { bg = 'var(--red-soft)'; border = 'var(--red)'; }
                }
                return (
                  <button key={i} className="flex gap-12" style={{ padding: '12px 16px', borderRadius: 10, background: bg, border: `1px solid ${border}`, textAlign: 'left', fontSize: 14.5 }} onClick={() => answer(i)}>
                    <b>{String.fromCharCode(65 + i)}</b>
                    <span>{opt}</span>
                    {chosen !== null && isCorrect && <span style={{ marginLeft: 'auto' }}>✅</span>}
                    {chosen !== null && isChosen && !isCorrect && <span style={{ marginLeft: 'auto' }}>❌</span>}
                  </button>
                );
              })}
            </div>
          </div>
          {chosen !== null && questions[cur].explanation && (
            <div className="card-panel" style={{ background: 'var(--primary-soft)', borderColor: 'var(--primary)' }}>
              <b>解析：</b>{questions[cur].explanation}
            </div>
          )}
        </div>
      )}

      {phase === 'result' && (
        <div style={{ maxWidth: 680, margin: '0 auto' }}>
          <div className="card-panel" style={{ textAlign: 'center', padding: 28 }}>
            <div style={{ fontSize: 48 }}>{level.icon}</div>
            <h2>得分 {score} 分 · <span style={{ color: level.color }}>{level.label}</span></h2>
            <p className="muted mb-16">{level.desc} · 答对 {correct}/{answers.length} 题</p>
            <div className="flex gap-8" style={{ justifyContent: 'center' }}>
              <button className="btn" onClick={() => { setPhase('config'); }}>返回</button>
              <button className="btn btn-primary" onClick={start}>再测一次</button>
            </div>
          </div>

          <div className="card-panel mt-16">
            <h3>📊 分知识点表现</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {topicStats.length === 0 && <div className="muted">暂无数据</div>}
              {topicStats.map((t) => (
                <div key={t.topic}>
                  <div className="flex-between small mb-8">
                    <span>{t.topic}</span>
                    <span className={t.pct < 60 ? 'text-red' : t.pct < 80 ? 'text-amber' : 'text-green'}>{t.correct}/{t.total} 对 · {t.pct}%</span>
                  </div>
                  <div className="progress"><div style={{ width: `${t.pct}%`, background: t.pct < 60 ? 'var(--red)' : t.pct < 80 ? 'var(--amber)' : 'var(--green)' }}></div></div>
                </div>
              ))}
            </div>
            {topicStats.some((t) => t.pct < 60) && (
              <p className="small text-amber mt-8">薄弱知识点已自动加入学习计划 🧭</p>
            )}
          </div>

          <div className="card-panel mt-16">
            <h3>🧭 AI 提升建议</h3>
            {advice ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {advice.split('\n').filter(Boolean).map((a, i) => (
                  <div key={i} className="flex gap-8" style={{ background: 'var(--primary-soft)', borderRadius: 8, padding: '8px 12px' }}>
                    <span style={{ color: 'var(--primary)', fontWeight: 700 }}>{i + 1}</span><span>{a}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted mb-8">基于你的薄弱点，让 AI 给出具体提升方案</p>
            )}
            <button className="btn btn-sm" disabled={adviceLoading} onClick={loadAdvice}>
              {adviceLoading ? <span className="spin"></span> : '生成提升建议'}
            </button>
          </div>

          <div className="card-panel mt-16">
            <h3>📋 答题回顾</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {answers.map((a, i) => (
                <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px' }}>
                  <b style={{ fontSize: 14 }}>{a.chosen === a.q.answerIndex ? '✅' : '❌'} {a.q.question}</b>
                  {a.chosen !== a.q.answerIndex && (
                    <div className="small text-green mt-8">正确答案：{String.fromCharCode(65 + a.q.answerIndex)}. {a.q.options[a.q.answerIndex]}</div>
                  )}
                  {a.q.explanation && <div className="small muted mt-8">解析：{a.q.explanation}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {render()}
    </div>
  );
}