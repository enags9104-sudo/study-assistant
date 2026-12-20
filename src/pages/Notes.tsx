import { useState } from 'react';
import Markdown from '../components/Markdown';
import { useStore } from '../store/useStore';
import { useToasts } from '../components/Layout';
import { fmtTs } from '../lib/date';

export default function Notes() {
  const notes = useStore((s) => s.notes);
  const decks = useStore((s) => s.decks);
  const addNote = useStore((s) => s.addNote);
  const updateNote = useStore((s) => s.updateNote);
  const deleteNote = useStore((s) => s.deleteNote);
  const { push, render } = useToasts();

  const [activeId, setActiveId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [deckIds, setDeckIds] = useState<string[]>([]);
  const [preview, setPreview] = useState(false);
  const [search, setSearch] = useState('');
  const [isNew, setIsNew] = useState(false);

  const active = notes.find((n) => n.id === activeId);

  const open = (id: string, fresh = false) => {
    if (fresh) {
      setActiveId('new');
      setTitle('');
      setContent('');
      setDeckIds([]);
      setIsNew(true);
      setPreview(false);
      return;
    }
    const n = notes.find((x) => x.id === id);
    if (n) {
      setActiveId(id);
      setTitle(n.title);
      setContent(n.content);
      setDeckIds(n.deckIds);
      setIsNew(false);
    }
  };

  const save = () => {
    if (!title.trim()) return push('请输入标题', 'error');
    if (isNew) {
      const id = addNote(title.trim(), content);
      updateNote(id, { deckIds });
      open(id);
      push('笔记已保存');
    } else if (active) {
      updateNote(active.id, { title: title.trim(), content, deckIds });
      push('已保存');
    }
  };

  const del = () => {
    if (!active) return;
    if (window.confirm('确定删除这篇笔记吗？')) {
      deleteNote(active.id);
      setActiveId(null);
      push('笔记已删除');
    }
  };

  const filtered = notes.filter(
    (n) => n.title.toLowerCase().includes(search.toLowerCase()) || n.content.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 16, height: 'calc(100vh - 56px)', alignItems: 'start' }}>
      <div className="card-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '100%' }}>
        <div className="flex gap-8">
          <input className="input" placeholder="搜索笔记…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="btn btn-primary" style={{ flexShrink: 0 }} onClick={() => open('', true)}>+ 新建</button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.length === 0 && <div className="empty"><div className="icon">📒</div>暂无笔记</div>}
          {filtered.map((n) => (
            <button
              key={n.id}
              onClick={() => open(n.id)}
              style={{
                textAlign: 'left', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px',
                background: activeId === n.id ? 'var(--primary-soft)' : 'var(--surface)', cursor: 'pointer',
                borderColor: activeId === n.id ? 'var(--primary)' : 'var(--border)',
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title}</div>
              <div className="small">{fmtTs(n.updatedAt)} · {n.content.length} 字</div>
            </button>
          ))}
        </div>
      </div>

      <div className="card-panel" style={{ minHeight: 400 }}>
        {activeId === null ? (
          <div className="empty"><div className="icon">📝</div>选择或新建一篇笔记</div>
        ) : (
          <>
            <div className="flex-between mb-16">
              <input
                className="input" style={{ fontSize: 18, fontWeight: 700, border: 'none', padding: 0, outline: 'none', width: '60%' }}
                placeholder="笔记标题"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <div className="flex gap-8">
                {!isNew && <button className={`btn btn-sm${preview ? ' btn-primary' : ''}`} onClick={() => setPreview(!preview)}>预览</button>}
                <button className="btn btn-sm btn-primary" onClick={save}>保存</button>
                {!isNew && <button className="btn btn-sm btn-danger" onClick={del}>删除</button>}
              </div>
            </div>

            <div className="form-row">
              <label className="label">关联卡组（可选）</label>
              <div className="flex gap-8" style={{ flexWrap: 'wrap' }}>
                {decks.length === 0 && <span className="small">暂无卡组</span>}
                {decks.map((d) => {
                  const on = deckIds.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      className="tag"
                      style={{ cursor: 'pointer', background: on ? 'var(--primary)' : 'var(--surface-2)', color: on ? '#fff' : 'var(--text-2)', border: 'none', padding: '4px 12px' }}
                      onClick={() => setDeckIds(on ? deckIds.filter((x) => x !== d.id) : [...deckIds, d.id])}
                    >
                      {d.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {preview && !isNew ? (
              <Markdown text={content} />
            ) : (
              <textarea
                className="textarea" style={{ minHeight: 420, fontFamily: 'monospace' }}
                placeholder={'支持 Markdown 语法：\n# 标题\n- 列表\n**加粗** 等'}
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            )}
          </>
        )}
      </div>
      {render()}
    </div>
  );
}
