import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { buildKb, searchKb, type KbChunk } from '../lib/kb';

const TYPE_META: Record<KbChunk['type'], { label: string; icon: string; color: string }> = {
  card: { label: '记忆卡片', icon: '🃏', color: 'var(--primary)' },
  note: { label: '笔记', icon: '📒', color: 'var(--blue)' },
  question: { label: '题目', icon: '📝', color: 'var(--green)' },
};

function linkOf(c: KbChunk) {
  if (c.type === 'note') return `/notes`;
  if (c.type === 'card') return `/decks/${c.sourceId}`;
  return `/quiz`;
}

export default function Kb() {
  const s = useStore();
  const chunks = useMemo(() => buildKb(s.decks, s.cards, s.notes, s.questions), [s.decks, s.cards, s.notes, s.questions]);
  const [query, setQuery] = useState('');

  const counts = useMemo(() => ({
    card: chunks.filter((c) => c.type === 'card').length,
    note: chunks.filter((c) => c.type === 'note').length,
    question: chunks.filter((c) => c.type === 'question').length,
  }), [chunks]);

  const totalChars = chunks.reduce((a, c) => a + c.content.length, 0);
  const results = useMemo(() => (query.trim() ? searchKb(chunks, query, 20) : []), [chunks, query]);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">📚 本地知识库</div>
          <div className="page-sub">AI 答疑时自动检索以下内容作为参考 · 数据不会上传到任何服务器，仅在你调用 AI 时发送相关内容</div>
        </div>
      </div>

      <div className="grid grid-4 mb-16">
        <div className="stat"><div className="stat-label">🃏 记忆卡片</div><div className="stat-value">{counts.card}</div><div className="stat-sub">条知识</div></div>
        <div className="stat"><div className="stat-label">📒 笔记片段</div><div className="stat-value">{counts.note}</div><div className="stat-sub">按章节切分</div></div>
        <div className="stat"><div className="stat-label">📝 题库题目</div><div className="stat-value">{counts.question}</div><div className="stat-sub">含答案与解析</div></div>
        <div className="stat"><div className="stat-label">📏 知识总量</div><div className="stat-value">{totalChars > 10000 ? `${(totalChars / 1000).toFixed(1)}k` : totalChars}</div><div className="stat-sub">字符</div></div>
      </div>

      <div className="card-panel mb-16">
        <h3>🔍 检索知识库</h3>
        <input
          className="input" placeholder="输入关键词，如：单词、公式、历史…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus={results.length === 0}
        />
        {query.trim() && results.length === 0 && (
          <div className="empty"><div className="icon">🔍</div>没有找到相关知识点</div>
        )}
        {results.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
            {results.map(({ chunk, score }) => {
              const meta = TYPE_META[chunk.type];
              return (
                <Link key={chunk.id} to={linkOf(chunk)} style={{ color: 'inherit' }}>
                  <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px' }}>
                    <div className="flex-between mb-8">
                      <span className="tag" style={{ background: 'var(--primary-soft)', color: 'var(--primary-2)' }}>
                        {meta.icon} {meta.label} · {chunk.sourceName}
                      </span>
                      <span className="small">相关度 {Math.round(score * 100)}%</span>
                    </div>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>{chunk.title}</div>
                    <div className="small muted" style={{ whiteSpace: 'pre-wrap', maxHeight: 72, overflow: 'hidden' }}>{chunk.content.slice(0, 200)}…</div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-3">
        <div className="card-panel">
          <h3>🃏 卡片来源</h3>
          {s.decks.length === 0 ? <div className="muted">暂无卡组</div> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {s.decks.map((d) => (
                <Link key={d.id} to={`/decks/${d.id}`} style={{ color: 'inherit' }}>
                  <div className="flex-between" style={{ background: 'var(--surface-2)', borderRadius: 8, padding: '8px 12px' }}>
                    <span className="flex gap-8" style={{ minWidth: 0 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 2, background: d.color, flexShrink: 0 }}></span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</span>
                    </span>
                    <span className="small">{s.cards.filter((c) => c.deckId === d.id).length} 张</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card-panel">
          <h3>📒 笔记列表</h3>
          {s.notes.length === 0 ? <div className="muted">暂无笔记</div> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {s.notes.map((n) => (
                <Link key={n.id} to="/notes" style={{ color: 'inherit' }}>
                  <div className="flex-between" style={{ background: 'var(--surface-2)', borderRadius: 8, padding: '8px 12px' }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title}</span>
                    <span className="small">{n.content.length} 字</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card-panel">
          <h3>📝 题目来源</h3>
          <div className="muted">题库共 {s.questions.length} 道题，含选项、答案与解析，已全部纳入知识库。去练习会不断扩充题库。</div>
          <Link className="btn btn-sm mt-8" to="/quiz">去练习 / 添加题目</Link>
        </div>
      </div>
    </div>
  );
}
