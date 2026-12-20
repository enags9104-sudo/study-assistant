import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStore, autoPlanFromData, deckAccuracy } from '../store/useStore';
import { useToasts } from '../components/Layout';
import { generateQuiz } from '../lib/ai';
import type { QuizQuestion } from '../types';

type Phase = 'start' | 'taking' | 'result';

export default function Quiz() {
  const [params] = useSearchParams();
  const presetDeck = params.get('deck') || '';
  const decks = useStore((s) => s.decks);
  const questions = useStore((s) => s.questions);
  const addQuestions = useStore((s) => s.addQuestions);
  const deleteQuestion = useStore((s) => s.deleteQuestion);
  const recordAttempt = useStore((s) => s.recordAttempt);
  const settings = useStore((s) => s.settings);
  const { push, render } = useToasts();

  const [tab, setTab] = useState<'practice' | 'bank' | 'wrong'>('practice');
  const [phase, setPhase] = useState<Phase>('start');
  const [deckFilter, setDeckFilter] = useState(presetDeck);
  const [qCount, setQCount] = useState(5);
  const [session, setSession] = useState<QuizQuestion[]>([]);
  const [cur, setCur] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [answers, setAnswers] = useState<{ q: QuizQuestion; chosen: number }[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiText, setAiText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [mq, setMq] = useState({ topic: '', question: '', options: ['', '', '', ''], answerIndex: 0, explanation: '' });

  const pool = useMemo(() => {
    if (deckFilter) return questions.filter((q) => q.deckId === deckFilter);
    return questions;
  }, [questions, deckFilter]);

  const wrongBook = useMemo(() => {
    return questions.filter((q) => q.wrongCount > 0 && (q.timesAnswered === 0 || q.correctCount / q.timesAnswered < 0.6)).sort((a, b) => b.wrongCount - a.wrongCount);
  }, [questions]);

  const start = () => {
    if (!pool.length) return push('题库为空，先去生成或添加题目吧', 'error');
    const n = Math.min(qCount, pool.length);
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, n);
    setSession(shuffled);
    setAnswers([]);
    setCur(0);
    setChosen(null);
    setPhase('taking');
  };

  const answer = (i: number) => {
    if (chosen !== null) return;
    setChosen(i);
    const q = session[cur];
    const correct = i === q.answerIndex;
    recordAttempt(q.id, q.deckId, correct, i);
    const newAnswers = [...answers, { q, chosen: i }];
    setAnswers(newAnswers);
    if (cur + 1 >= session.length) {
      setTimeout(() => {
        setPhase('result');
        autoPlanFromData();
      }, 1200);
    } else {
      setTimeout(() => {
        setCur(cur + 1);
        setChosen(null);
      }, 1200);
    }
  };

  const runAi = async () => {
    if (!aiText.trim()) return push('请粘贴学习材料', 'error');
    setAiLoading(true);
    try {
      const result = await generateQuiz(settings, aiText, qCount);
      addQuestions(deckFilter || 'all', result, 'ai');
      setAiOpen(false);
      setAiText('');
      push(`AI 已生成 ${result.length} 道题目 ✨`);
    } catch (e: any) {
      push(e.message || '生成失败', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const saveManual = () => {
    if (!mq.question.trim() || mq.options.some((o) => !o.trim())) return push('请填写题目和全部选项', 'error');
    addQuestions(deckFilter || 'all', [{ ...mq, options: mq.options.map((o) => o.trim()) }], 'manual');
    setManualOpen(false);
    setMq({ topic: '', question: '', options: ['', '', '', ''], answerIndex: 0, explanation: '' });
    push('题目已添加');
  };

  const accuracyOf = (q: QuizQuestion) => (q.timesAnswered ? Math.round((q.correctCount / q.timesAnswered) * 100) : null);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">📝 做题练习</div>
          <div className="page-sub">共 {questions.length} 道题 · 错题 {wrongBook.length} 道</div>
        </div>
      </div>

      {phase !== 'start' && (
        <button className="btn btn-sm mb-16" onClick={() => setPhase('start')}>← 退出练习</button>
      )}

      {phase === 'start' && (
        <>
          <div className="flex gap-8 mb-16">
            {(['practice', 'bank', 'wrong'] as const).map((t) => (
              <button key={t} className={`btn${tab === t ? ' btn-primary' : ''}`} onClick={() => setTab(t)}>
                {t === 'practice' ? '开始练习' : t === 'bank' ? '题库管理' : `错题本 (${wrongBook.length})`}
              </button>
            ))}
          </div>

          {tab === 'practice' && (
            <div style={{ maxWidth: 460 }}>
              <div className="card-panel">
                <h3>练习设置</h3>
                <div className="form-row">
                  <label className="label">题目范围</label>
                  <select className="select" value={deckFilter} onChange={(e) => setDeckFilter(e.target.value)}>
                    <option value="">全部题目（{questions.length} 道）</option>
                    {decks.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}（{questions.filter((q) => q.deckId === d.id).length} 道）</option>
                    ))}
                  </select>
                </div>
                <div className="form-row">
                  <label className="label">题目数量</label>
                  <select className="select" value={qCount} onChange={(e) => setQCount(Number(e.target.value))}>
                    {[5, 10, 15, 20].map((n) => <option key={n} value={n}>{n} 题</option>)}
                  </select>
                </div>
                <button className="btn btn-primary btn-block" onClick={start}>开始答题</button>
                <p className="small mt-8">完成后会根据正确率动态调整你的学习计划</p>
              </div>
            </div>
          )}

          {tab === 'bank' && (
            <>
              <div className="flex gap-8 mb-16">
                <button className="btn btn-primary" onClick={() => setAiOpen((v) => !v)}>🤖 AI 生成题目</button>
                <button className="btn" onClick={() => setManualOpen((v) => !v)}>手动添加</button>
              </div>

              {aiOpen && (
                <div className="card-panel mb-16">
                  <h3>🤖 AI 出题</h3>
                  <div className="form-row">
                    <label className="label">学习材料（粘贴课文、讲义、笔记内容）</label>
                    <textarea className="textarea" style={{ minHeight: 140 }} value={aiText} onChange={(e) => setAiText(e.target.value)} placeholder="粘贴学习材料…" />
                  </div>
                  <button className="btn btn-primary" disabled={aiLoading} onClick={runAi}>
                    {aiLoading ? <span className="spin"></span> : '生成题目'}
                  </button>
                </div>
              )}

              {manualOpen && (
                <div className="card-panel mb-16">
                  <h3>手动添加题目</h3>
                  <div className="form-row">
                    <label className="label">主题</label>
                    <input className="input" value={mq.topic} onChange={(e) => setMq({ ...mq, topic: e.target.value })} placeholder="如：英语、高数" />
                  </div>
                  <div className="form-row">
                    <label className="label">题目</label>
                    <input className="input" value={mq.question} onChange={(e) => setMq({ ...mq, question: e.target.value })} />
                  </div>
                  <div className="form-row">
                    <label className="label">选项与正确答案</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      {mq.options.map((opt, i) => (
                        <div key={i} className="flex gap-8">
                          <input
                            type="radio" checked={mq.answerIndex === i} style={{ accentColor: 'var(--primary)' }}
                            onChange={() => setMq({ ...mq, answerIndex: i })}
                          />
                          <input className="input" value={opt} placeholder={`选项 ${String.fromCharCode(65 + i)}`} onChange={(e) => {
                            const options = [...mq.options];
                            options[i] = e.target.value;
                            setMq({ ...mq, options });
                          }} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="form-row">
                    <label className="label">解析（可选）</label>
                    <textarea className="textarea" value={mq.explanation} onChange={(e) => setMq({ ...mq, explanation: e.target.value })} />
                  </div>
                  <button className="btn btn-primary" onClick={saveManual}>保存题目</button>
                </div>
              )}

              <div className="grid grid-2">
                {pool.length === 0 && <div className="card-panel empty"><div className="icon">📝</div>题库为空</div>}
                {pool.map((q) => {
                  const acc = accuracyOf(q);
                  return (
                    <div key={q.id} className="card-panel" style={{ padding: 14 }}>
                      <div className="flex-between mb-8">
                        <span className="tag">{decks.find((d) => d.id === q.deckId)?.name || '通用'}</span>
                        <div className="flex gap-8">
                          <span className={`small${acc !== null && acc < 60 ? ' text-red' : ''}`}>{acc === null ? '未做过' : `正确率 ${acc}%`} · 做过 {q.timesAnswered} 次</span>
                          <button className="btn btn-sm btn-danger" onClick={() => { deleteQuestion(q.id); push('已删除'); }}>删</button>
                        </div>
                      </div>
                      <div style={{ fontWeight: 600, marginBottom: 6 }}>{q.question}</div>
                      <div className="small">{q.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join('　')}</div>
                      {q.explanation && <div className="small muted mt-8">解析：{q.explanation}</div>}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'wrong' && (
            <div className="grid grid-2">
              {wrongBook.length === 0 ? (
                <div className="card-panel empty"><div className="icon">🎉</div>错题本空空如也，继续保持！</div>
              ) : (
                wrongBook.map((q) => {
                  const acc = accuracyOf(q);
                  return (
                    <div key={q.id} className="card-panel" style={{ borderColor: 'var(--red)', padding: 14 }}>
                      <div className="flex-between mb-8">
                        <span className="tag" style={{ background: 'var(--red-soft)', color: 'var(--red)' }}>错了 {q.wrongCount} 次</span>
                        <span className="small">{decks.find((d) => d.id === q.deckId)?.name || '通用'} · 正确率 {acc}%</span>
                      </div>
                      <div style={{ fontWeight: 600, marginBottom: 6 }}>{q.question}</div>
                      <div className="small text-green">✅ 正确答案：{String.fromCharCode(65 + q.answerIndex)}. {q.options[q.answerIndex]}</div>
                      {q.explanation && <div className="small muted mt-8">解析：{q.explanation}</div>}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}

      {phase === 'taking' && session[cur] && (
        <div style={{ maxWidth: 680, margin: '0 auto' }}>
          <div className="flex-between mb-16">
            <span className="small">第 {cur + 1} / {session.length} 题</span>
            <div className="progress" style={{ flex: 1, margin: '0 16px' }}>
              <div style={{ width: `${(cur / session.length) * 100}%` }}></div>
            </div>
            <span className="small">已答对 {answers.filter((a) => a.chosen === a.q.answerIndex).length} 题</span>
          </div>

          <div className="card-panel mb-16">
            <div className="tag mb-8">{decks.find((d) => d.id === session[cur].deckId)?.name || '通用题库'} · {session[cur].topic}</div>
            <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 18 }}>{session[cur].question}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {session[cur].options.map((opt, i) => {
                const q = session[cur];
                const isChosen = chosen === i;
                const isCorrect = i === q.answerIndex;
                let bg = 'var(--surface-2)';
                let border = 'transparent';
                if (chosen !== null) {
                  if (isCorrect) { bg = 'var(--green-soft)'; border = 'var(--green)'; }
                  else if (isChosen) { bg = 'var(--red-soft)'; border = 'var(--red)'; }
                  else bg = 'var(--surface-2)';
                }
                return (
                  <button
                    key={i}
                    className="flex gap-12"
                    style={{ padding: '12px 16px', borderRadius: 10, background: bg, border: `1px solid ${border}`, textAlign: 'left', fontSize: 14.5 }}
                    onClick={() => answer(i)}
                  >
                    <b>{String.fromCharCode(65 + i)}</b>
                    <span>{opt}</span>
                    {chosen !== null && isCorrect && <span className="ml-auto">✅</span>}
                    {chosen !== null && isChosen && !isCorrect && <span className="ml-auto">❌</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {chosen !== null && session[cur].explanation && (
            <div className="card-panel" style={{ background: 'var(--primary-soft)', borderColor: 'var(--primary)' }}>
              <b>解析：</b>{session[cur].explanation}
            </div>
          )}
        </div>
      )}

      {phase === 'result' && (
        <div style={{ maxWidth: 680, margin: '0 auto' }}>
          {(() => {
            const correct = answers.filter((a) => a.chosen === a.q.answerIndex).length;
            const rate = correct / answers.length;
            const weakDecksHit = [...new Set(answers.filter((a) => a.chosen !== a.q.answerIndex).map((a) => a.q.deckId))];
            return (
              <>
                <div className="card-panel" style={{ textAlign: 'center', padding: 36 }}>
                  <div style={{ fontSize: 52 }}>{rate >= 0.8 ? '🌟' : rate >= 0.6 ? '👍' : '💪'}</div>
                  <h2 style={{ fontSize: 24 }}>{Math.round(rate * 100)} 分</h2>
                  <p className="muted mb-16">答对 {correct} / {answers.length} 题</p>
                  <button className="btn btn-primary" onClick={() => setPhase('start')}>返回</button>
                </div>
                {weakDecksHit.length > 0 && (
                  <div className="card-panel mt-16" style={{ borderColor: 'var(--amber)' }}>
                    <h3>🧭 学习规划已更新</h3>
                    <p className="muted">以下卡组的题目错误较多，已自动加入今日巩固任务：</p>
                    <div className="flex gap-8 mt-8" style={{ flexWrap: 'wrap' }}>
                      {weakDecksHit.map((id) => {
                        const d = decks.find((x) => x.id === id);
                        if (!d) return null;
                        const acc = deckAccuracy(id);
                        return <span key={id} className="tag">{d.name}（正确率 {((acc ?? 0) * 100).toFixed(0)}%）</span>;
                      })}
                    </div>
                    <p className="small mt-8">去「学习计划」查看今天的任务 👉</p>
                  </div>
                )}
                <div className="card-panel mt-16">
                  <h3>📋 答题回顾</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {answers.map((a, i) => (
                      <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px' }}>
                        <div className="flex-between mb-8">
                          <b style={{ fontSize: 14 }}>{a.chosen === a.q.answerIndex ? '✅' : '❌'} {a.q.question}</b>
                        </div>
                        {a.chosen !== a.q.answerIndex && (
                          <div className="small text-green mb-8">正确答案：{String.fromCharCode(65 + a.q.answerIndex)}. {a.q.options[a.q.answerIndex]}</div>
                        )}
                        {a.q.explanation && <div className="small muted">解析：{a.q.explanation}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      )}
      {render()}
    </div>
  );
}
