import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore, currentStreak } from '../store/useStore';
import { tutorChat, extractTutorUpdate } from '../lib/ai';
import { fmtTime, todayStr } from '../lib/date';
import { useToasts } from '../components/Layout';
import Markdown from '../components/Markdown';

const SUGGESTED = [
  '考考我对最近学习内容的掌握',
  '针对我的薄弱点出几道题测一下',
  '什么是导数？用最直白的方式讲给我听',
  '我接下来 30 分钟该怎么学最有效？',
  '陪我复习一下高等数学第一章',
];

function ChipList({ title, items, color }: { title: string; items: string[]; color: string }) {
  if (!items.length) return null;
  return (
    <div className="mb-8">
      <div className="small muted" style={{ marginBottom: 4 }}>{title}</div>
      <div className="flex gap-6" style={{ flexWrap: 'wrap' }}>
        {items.map((s) => (
          <span key={s} className="tag" style={{ border: `1px solid ${color}33`, color, background: `${color}11` }}>{s}</span>
        ))}
      </div>
    </div>
  );
}

export default function Tutor() {
  const tutorChatLog = useStore((s) => s.tutorChat);
  const tutor = useStore((s) => s.tutor);
  const learner = useStore((s) => s.learner);
  const addTutorMessage = useStore((s) => s.addTutorMessage);
  const applyTutorUpdate = useStore((s) => s.applyTutorUpdate);
  const logTutorQuiz = useStore((s) => s.logTutorQuiz);
  const { push, render } = useToasts();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPanel, setShowPanel] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [tutorChatLog, loading]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    addTutorMessage({ role: 'user', content: text });
    setLoading(true);
    try {
      const st = useStore.getState();
      const history = [...st.tutorChat.slice(-20)];
      const reply = await tutorChat(
        st.settings,
        history,
        {
          totalReviews: st.reviews.length,
          totalCards: st.cards.length,
          totalCorrect: st.attempts.filter((a) => a.correct).length,
          totalWrong: st.attempts.filter((a) => !a.correct).length,
          accuracy: st.attempts.length ? st.attempts.filter((a) => a.correct).length / st.attempts.length : 0,
          currentStreak: currentStreak(),
          todayReviewed: st.reviews.filter((r) => todayStr(r.reviewedAt) === todayStr()).length,
          todayStudiedMin: st.pomodoros.filter((p) => p.kind === 'focus' && todayStr(p.startedAt) === todayStr()).reduce((a, p) => a + p.minutes, 0),
        },
        st.decks,
        st.learner?.status === 'completed'
          ? `\n学习者画像：
- 学习目标：${st.learner.goal || '未提及'}
- 学习内容：${st.learner.subjects || '未提及'}
- 每周可投入：${st.learner.weeklyHours || '未提及'}
- 当前水平：${st.learner.level || '未提及'}
- 薄弱点：${st.learner.weakPoints || '未提及'}`
          : '',
        st.tutor
      );
      addTutorMessage({ role: 'assistant', content: reply });
      // 随对话不断完善画像（后台静默更新）
      const dialog = history
        .concat({ id: 't', role: 'assistant', content: reply, createdAt: Date.now() })
        .slice(-8)
        .map((m) => `${m.role === 'user' ? '学生' : '助教'}：${m.content}`)
        .join('\n\n');
      extractTutorUpdate(st.settings, dialog, useStore.getState().tutor)
        .then((up) => {
          if (!up) return;
          applyTutorUpdate(up);
          if (up.quiz && up.quiz.topic) logTutorQuiz(up.quiz);
        })
        .catch(() => {});
    } catch (e: any) {
      addTutorMessage({ role: 'assistant', content: `⚠️ ${e.message || '请求失败'}` });
      push(e.message || '请求失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  const acc = tutor.totalQuiz ? Math.round((tutor.correctQuiz / tutor.totalQuiz) * 100) : 0;

  return (
    <div style={{ display: 'flex', height: 'calc(100vh - 56px)', gap: 12 }}>
      {/* 对话区 */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div className="page-header" style={{ marginBottom: 12 }}>
          <div>
            <div className="page-title">🎓 智能助教 · 对话学习</div>
            <div className="page-sub">
              和助教说话就能学：自由提问 + 自动出题考察你的掌握水平，画像随对话不断完善
            </div>
          </div>
          <div className="flex gap-8">
            <Link className="btn btn-sm" to="/assessment">🔍 先测水平</Link>
            <Link className="btn btn-sm" to="/interview">📋 完善画像</Link>
            <button className="btn btn-sm" onClick={() => setShowPanel((v) => !v)}>
              {showPanel ? '🙈 收起画像' : '👤 查看画像'}
            </button>
          </div>
        </div>

        <div className="card-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
          <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {tutorChatLog.length === 0 && (
              <div className="small muted" style={{ alignSelf: 'center', textAlign: 'center', padding: '40px 0', maxWidth: 480, lineHeight: 2 }}>
                💡 <b>怎么用：</b>直接跟助教聊就行。
                <br />想被考察就说「考考我」，想学某个知识点就直接问，
                <br />助教会边讲边出题，并把你的表现记入右侧「学习画像」持续完善。
              </div>
            )}
            {tutorChatLog.map((m) => (
              <div key={m.id} style={{ display: 'flex', flexDirection: 'column', alignItems: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                <div style={{
                  maxWidth: '80%', padding: '10px 14px', borderRadius: 14,
                  background: m.role === 'user' ? 'var(--primary)' : 'var(--surface-2)',
                  color: m.role === 'user' ? '#fff' : 'var(--text)',
                }}>
                  {m.role === 'user' ? (
                    <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{m.content}</div>
                  ) : (
                    <Markdown text={m.content} />
                  )}
                  <div className="small" style={{ fontSize: 10, opacity: 0.7, marginTop: 4 }}>{fmtTime(m.createdAt)}</div>
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex gap-8" style={{ alignSelf: 'flex-start' }}>
                <div style={{ background: 'var(--surface-2)', borderRadius: 14, padding: '12px 16px' }} className="flex gap-8">
                  <span className="spin"></span> 助教思考中，可能正在出题…
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div style={{ borderTop: '1px solid var(--border)', padding: 12 }}>
            <div className="flex gap-8 mb-8" style={{ flexWrap: 'wrap' }}>
              {SUGGESTED.map((s, i) => (
                <button key={i} className="btn btn-sm" onClick={() => setInput(s)}>{s}</button>
              ))}
            </div>
            <div className="flex gap-8">
              <textarea
                className="textarea" style={{ flex: 1, minHeight: 44, maxHeight: 120 }} rows={1}
                placeholder="跟助教聊聊你的困惑，或让它考考你…"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              />
              <button className="btn btn-primary" disabled={loading} onClick={send} style={{ height: 44, alignSelf: 'flex-end' }}>
                {loading ? <span className="spin"></span> : '发送'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 学习画像面板 */}
      {showPanel && (
        <div className="card-panel" style={{ width: 300, overflowY: 'auto', flexShrink: 0 }}>
          <div className="page-title" style={{ fontSize: 15, marginBottom: 12 }}>👤 我的学习画像</div>

          <div className="small muted mb-8">📊 考察掌握度</div>
          <div className="progress mb-4">
            <div style={{ width: `${acc}%` }}></div>
          </div>
          <div className="small muted" style={{ marginBottom: 16 }}>
            已测 {tutor.totalQuiz} 题 · 答对 {tutor.correctQuiz} 题 · 正确率 {acc}%
          </div>

          {learner.status === 'completed' ? (
            <div className="mb-12">
              <div className="small muted mb-4">📋 学情访谈</div>
              <div className="small" style={{ lineHeight: 1.8 }}>
                {learner.goal && <div>🎯 {learner.goal}</div>}
                {learner.subjects && <div>📚 {learner.subjects}</div>}
                {learner.weakPoints && <div>⚠️ {learner.weakPoints}</div>}
              </div>
            </div>
          ) : (
            <div className="mb-12">
              <div className="small muted mb-4">📋 学情访谈</div>
              <div className="small muted" style={{ lineHeight: 1.8 }}>
                还没做访谈，去<Link to="/interview" style={{ color: 'var(--primary)' }}>学情访谈</Link>填一下，画像更完整
              </div>
            </div>
          )}

          <ChipList title="📚 正在学习的科目" items={tutor.subjects} color="#6366f1" />
          <ChipList title="✅ 已掌握" items={tutor.mastered} color="#10b981" />
          <ChipList title="🔄 学习中 / 强化中" items={tutor.learning} color="#f59e0b" />
          <ChipList title="⚠️ 薄弱点" items={tutor.weak} color="#ef4444" />

          {tutor.level && <div className="small mb-8">📐 水平评估：{tutor.level}</div>}
          {tutor.style && <div className="small mb-8">✨ 学习风格：{tutor.style}</div>}
          {tutor.goal && <div className="small mb-8">🎯 近期目标：{tutor.goal}</div>}
          {tutor.meta && <div className="small muted mb-8">{tutor.meta}</div>}

          {tutor.quiz.length > 0 && (
            <div className="mt-12">
              <div className="small muted mb-4">🧪 最近考察记录</div>
              {tutor.quiz.slice(0, 6).map((q, i) => (
                <div key={i} className="small" style={{ display: 'flex', gap: 6, marginBottom: 6, lineHeight: 1.5 }}>
                  <span style={{ color: q.correct ? '#10b981' : '#ef4444', flexShrink: 0 }}>{q.correct ? '✓' : '✗'}</span>
                  <span>{q.topic}{q.note ? ` · ${q.note}` : ''}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {render()}
    </div>
  );
}