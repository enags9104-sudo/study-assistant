import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { interviewTurn } from '../lib/ai';
import { useToasts } from '../components/Layout';

const MAX_TURNS = 6;

const FIELD_DEFS: { key: keyof Pick<import('../types').LearnerProfile, 'goal' | 'subjects' | 'weeklyHours' | 'preferredTime' | 'level' | 'weakPoints' | 'notes'>; label: string }[] = [
  { key: 'goal', label: '🎯 学习目标' },
  { key: 'subjects', label: '📚 学习内容' },
  { key: 'weeklyHours', label: '⏰ 每周投入' },
  { key: 'preferredTime', label: '🕒 偏好时段' },
  { key: 'level', label: '📈 当前水平' },
  { key: 'weakPoints', label: '⚠️ 薄弱点' },
  { key: 'notes', label: '💡 其他' },
];

export default function Interview() {
  const learner = useStore((s) => s.learner);
  const settings = useStore((s) => s.settings);
  const startInterview = useStore((s) => s.startInterview);
  const addInterviewTurn = useStore((s) => s.addInterviewTurn);
  const completeInterview = useStore((s) => s.completeInterview);
  const resetInterview = useStore((s) => s.resetInterview);
  const { push, render } = useToasts();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [learner.turns.length, loading]);

  const askNext = async (history: import('../types').InterviewTurn[]) => {
    setLoading(true);
    try {
      const result = await interviewTurn(settings, history, history.length ? currentQuestion : '');
      if (result.done && result.profile) {
        completeInterview({ ...result.profile });
        push('学习画像已生成 🎉');
      } else {
        setCurrentQuestion(result.question || '可以再多聊一点你的情况吗？');
      }
    } catch (e: any) {
      push(e.message || '请求失败', 'error');
      setCurrentQuestion('刚才没听清，请再说一遍好吗？');
    } finally {
      setLoading(false);
    }
  };

  const begin = () => {
    startInterview();
    setCurrentQuestion('');
    askNext([]);
  };

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    addInterviewTurn({ question: currentQuestion, answer: text });
    const history = [...useStore.getState().learner.turns];
    if (history.length >= MAX_TURNS) {
      setLoading(true);
      try {
        const result = await interviewTurn(settings, history, '');
        if (result.done && result.profile) {
          completeInterview({ ...result.profile });
          push('学习画像已生成 🎉');
        } else {
          setCurrentQuestion(result.question || '还有什么想补充的吗？');
        }
      } catch (e: any) {
        push(e.message || '请求失败', 'error');
      } finally {
        setLoading(false);
      }
      return;
    }
    askNext(history);
  };

  const saveProfile = () => {
    completeInterview({ ...draft });
    setEditing(false);
    push('学习画像已更新');
  };

  if (learner.status === 'not-started') {
    return (
      <div style={{ maxWidth: 620, margin: '60px auto' }}>
        <div className="card-panel" style={{ textAlign: 'center', padding: 44 }}>
          <div style={{ fontSize: 56, marginBottom: 14 }}>🎓</div>
          <h2>学情访谈</h2>
          <p className="muted" style={{ margin: '12px 0 24px', lineHeight: 1.8 }}>
            让 AI 问你几个问题，了解你的学习目标、内容、时间安排和薄弱点。<br />
            完成后会生成你的<b>学习画像</b>，之后 AI 答疑、学习建议都会为你量身定制。
          </p>
          <div className="grid grid-2 mb-24" style={{ textAlign: 'left' }}>
            {['🎯 学习目标与方向', '📚 学习科目与内容', '⏰ 每周可投入时间', '⚠️ 当前水平与薄弱点'].map((t) => (
              <div key={t} className="flex gap-8" style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '10px 14px' }}>
                <span>{t}</span>
              </div>
            ))}
          </div>
          <button className="btn btn-primary" style={{ padding: '11px 32px', fontSize: 15 }} onClick={begin}>开始访谈</button>
        </div>
      </div>
    );
  }

  if (learner.status === 'completed') {
    return (
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <div className="page-header">
          <div>
            <div className="page-title">🎓 我的学习画像</div>
            <div className="page-sub">AI 基于访谈为你整理，持续更新后画像会更准</div>
          </div>
        </div>

        <div className="card-panel mb-16">
          <h3>🗒️ 访谈记录（{learner.turns.length} 轮）</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {learner.turns.map((t, i) => (
              <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px' }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Q：{t.question}</div>
                <div className="muted">A：{t.answer}</div>
              </div>
            ))}
          </div>
        </div>

        {editing ? (
          <div className="card-panel mb-16">
            <h3>✏️ 编辑学习画像</h3>
            {FIELD_DEFS.map((f) => (
              <div className="form-row" key={f.key}>
                <label className="label">{f.label}</label>
                <textarea
                  className="textarea" style={{ minHeight: 60 }} value={draft[f.key] ?? ''}
                  onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                />
              </div>
            ))}
            <div className="flex gap-8">
              <button className="btn btn-primary" onClick={saveProfile}>保存</button>
              <button className="btn" onClick={() => setEditing(false)}>取消</button>
            </div>
          </div>
        ) : (
          <div className="card-panel mb-16">
            <div className="flex-between mb-16">
              <h3 style={{ margin: 0 }}>📋 画像摘要</h3>
              <button className="btn btn-sm" onClick={() => { setDraft(FIELD_DEFS.reduce((acc, f) => ({ ...acc, [f.key]: learner[f.key] }), {})); setEditing(true); }}>编辑</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {FIELD_DEFS.map((f) => (
                <div key={f.key} style={{ borderBottom: '1px dashed var(--border)', paddingBottom: 8 }}>
                  <div className="small muted">{f.label}</div>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{learner[f.key] || '—'}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-8">
          <Link className="btn btn-primary" to="/chat">带着画像去 AI 答疑</Link>
          <button className="btn btn-danger" onClick={() => { if (window.confirm('重新访谈将清空当前画像，确定吗？')) resetInterview(); }}>重新访谈</button>
        </div>
        {render()}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 56px)', maxWidth: 720, margin: '0 auto' }}>
      <div className="page-header" style={{ marginBottom: 12 }}>
        <div>
          <div className="page-title">🎓 学情访谈</div>
          <div className="page-sub">已完成 {learner.turns.length} / 约 {MAX_TURNS} 轮 · 回答越详细，画像越准确</div>
        </div>
        <button className="btn btn-sm" onClick={() => { if (window.confirm('确定退出访谈吗？进度会保留。')) resetInterview(); }}>退出</button>
      </div>

      <div className="card-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
        <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="flex gap-8">
            <div style={{ background: 'var(--surface-2)', borderRadius: 14, padding: '10px 14px', maxWidth: '80%' }}>
              你好！我是学情访谈助手 👋 我会问你几个问题来了解你的学习情况，最后为你生成专属学习画像。准备好了就开始吧～
            </div>
          </div>
          {learner.turns.map((t, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="flex gap-8">
                <div style={{ background: 'var(--surface-2)', borderRadius: 14, padding: '10px 14px', maxWidth: '80%' }}>{t.question}</div>
              </div>
              <div className="flex" style={{ justifyContent: 'flex-end' }}>
                <div style={{ background: 'var(--primary)', color: '#fff', borderRadius: 14, padding: '10px 14px', maxWidth: '80%', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{t.answer}</div>
              </div>
            </div>
          ))}
          {currentQuestion && learner.turns.length < MAX_TURNS && (
            <div className="flex gap-8">
              <div style={{ background: 'var(--surface-2)', borderRadius: 14, padding: '10px 14px', maxWidth: '80%', whiteSpace: 'pre-wrap' }}>{currentQuestion}</div>
            </div>
          )}
          {loading && (
            <div className="flex gap-8">
              <div style={{ background: 'var(--surface-2)', borderRadius: 14, padding: '10px 14px' }} className="flex gap-8">
                <span className="spin"></span> AI 思考中…
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div style={{ borderTop: '1px solid var(--border)', padding: 12 }}>
          <div className="flex gap-8" style={{ flexWrap: 'wrap', marginBottom: 8 }}>
            {['大约每周 5 小时', '英语和数学', '晚上学习效率高', '基础比较薄弱'].map((s) => (
              <button key={s} className="btn btn-sm" onClick={() => { if (!loading) { setInput(s); } }}>{s}</button>
            ))}
          </div>
          <div className="flex gap-8">
            <textarea
              className="textarea" style={{ flex: 1, minHeight: 44, maxHeight: 120 }} rows={1}
              placeholder="回答 AI 的问题…"
              value={input}
              disabled={loading}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            />
            <button className="btn btn-primary" disabled={loading || !input.trim()} onClick={send} style={{ height: 44, alignSelf: 'flex-end' }}>
              {loading ? <span className="spin"></span> : '发送'}
            </button>
          </div>
          <p className="small muted mt-8">约 {MAX_TURNS} 轮后自动生成画像 · 已保存你的回答，随时可退出</p>
        </div>
      </div>
      {render()}
    </div>
  );
}
