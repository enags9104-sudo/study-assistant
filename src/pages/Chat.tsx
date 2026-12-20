import { useMemo, useRef, useState } from 'react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useStore, currentStreak } from '../store/useStore';
import { chatWithAi, learnerContext } from '../lib/ai';
import { buildKb, kbContext, type KbRef } from '../lib/kb';
import { fmtTime, todayStr } from '../lib/date';
import { useToasts } from '../components/Layout';
import Markdown from '../components/Markdown';

const TYPE_LABEL: Record<KbRef['type'], string> = { card: '卡片', note: '笔记', question: '题目' };

function RefChip({ ref }: { ref: KbRef }) {
  const inner = (
    <>
      <span>{TYPE_LABEL[ref.type]}《{ref.title.length > 24 ? ref.title.slice(0, 24) + '…' : ref.title}》</span>
    </>
  );
  if (ref.type === 'note') return <Link className="btn btn-sm" to="/notes">{inner}</Link>;
  if (ref.type === 'card') return <Link className="btn btn-sm" to={`/decks/${ref.sourceId}`}>{inner}</Link>;
  return <Link className="btn btn-sm" to="/quiz">{inner}</Link>;
}

export default function Chat() {
  const chat = useStore((s) => s.chat);
  const addChatMessage = useStore((s) => s.addChatMessage);
  const settings = useStore((s) => s.settings);
  const decks = useStore((s) => s.decks);
  const allCards = useStore((s) => s.cards);
  const allNotes = useStore((s) => s.notes);
  const allQuestions = useStore((s) => s.questions);
  const { push, render } = useToasts();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastRefs, setLastRefs] = useState<KbRef[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  const kbEnabled = settings.kbEnabled !== false;
  const kbChunks = useMemo(() => buildKb(decks, allCards, allNotes, allQuestions), [decks, allCards, allNotes, allQuestions]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat, loading]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    setLastRefs([]);
    addChatMessage({ role: 'user', content: text });
    setLoading(true);
    try {
      const history = [...useStore.getState().chat.slice(-20), { id: 'tmp', role: 'user' as const, content: text, createdAt: Date.now() }];
      const learner = useStore.getState().learner;
      const ctx = kbEnabled ? kbContext(kbChunks, text, 8) : { text: '', refs: [] as KbRef[] };
      const reply = await chatWithAi(settings, history, {
        totalReviews: useStore.getState().reviews.length,
        totalCards: useStore.getState().cards.length,
        totalCorrect: useStore.getState().attempts.filter((a) => a.correct).length,
        totalWrong: useStore.getState().attempts.filter((a) => !a.correct).length,
        accuracy: useStore.getState().attempts.length ? useStore.getState().attempts.filter((a) => a.correct).length / useStore.getState().attempts.length : 0,
        currentStreak: currentStreak(),
        todayReviewed: useStore.getState().reviews.filter((r) => todayStr(r.reviewedAt) === todayStr()).length,
        todayStudiedMin: useStore.getState().pomodoros.filter((p) => p.kind === 'focus' && todayStr(p.startedAt) === todayStr()).reduce((a, p) => a + p.minutes, 0),
      }, decks, learnerContext(learner), ctx.text);
      addChatMessage({ role: 'assistant', content: reply });
      setLastRefs(ctx.refs);
    } catch (e: any) {
      addChatMessage({ role: 'assistant', content: `⚠️ ${e.message || '请求失败'}` });
      push(e.message || '请求失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  const suggested = ['根据我的笔记和卡片，帮我梳理一下重点', '我对哪些知识点还掌握得不好？', '帮我解释一下这个知识点：'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 56px)' }}>
      <div className="page-header" style={{ marginBottom: 12 }}>
        <div>
          <div className="page-title">🤖 AI 答疑</div>
          <div className="page-sub">
            结合学习画像与{kbEnabled ? `本地知识库（${kbChunks.length} 条知识）` : '你的学习数据'}给出个性化回答
          </div>
        </div>
      </div>

      <div className="card-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
        <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {chat.map((m, i) => (
            <div key={m.id} style={{ display: 'flex', flexDirection: 'column', alignItems: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
              <div style={{
                maxWidth: '78%', padding: '10px 14px', borderRadius: 14,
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
              {m.role === 'assistant' && i === chat.length - 1 && lastRefs.length > 0 && (
                <div className="flex gap-8" style={{ marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className="small muted">📚 参考了 {lastRefs.length} 条本地知识：</span>
                  {lastRefs.map((r, j) => <RefChip key={j} ref={r} />)}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="flex">
              <div style={{ background: 'var(--surface-2)', borderRadius: 14, padding: '12px 16px' }} className="flex gap-8">
                <span className="spin"></span> 检索知识库并思考中…
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div style={{ borderTop: '1px solid var(--border)', padding: 12 }}>
          <div className="flex gap-8 mb-8" style={{ flexWrap: 'wrap' }}>
            {suggested.map((s, i) => (
              <button key={i} className="btn btn-sm" onClick={() => setInput(s)}>{s}</button>
            ))}
            <Link className="btn btn-sm" to="/kb" style={{ marginLeft: 'auto' }}>📚 查看知识库</Link>
          </div>
          <div className="flex gap-8">
            <textarea
              className="textarea" style={{ flex: 1, minHeight: 44, maxHeight: 120 }} rows={1}
              placeholder="输入你的问题，AI 会先检索你的笔记/卡片/题库再回答…"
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
      {render()}
    </div>
  );
}
