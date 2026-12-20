import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useStore, cardStateOf, newCardsCount, dueCardsByDeck } from '../store/useStore';
import { intervalDays } from '../lib/srs';
import { useToasts } from '../components/Layout';
import { generateCards } from '../lib/ai';

export default function DeckDetail() {
  const { id } = useParams();
  const deck = useStore((s) => s.decks.find((d) => d.id === id));
  const cards = useStore((s) => s.cards.filter((c) => c.deckId === id));
  const addCards = useStore((s) => s.addCards);
  const deleteCard = useStore((s) => s.deleteCard);
  const updateDeck = useStore((s) => s.updateDeck);
  const settings = useStore((s) => s.settings);
  const { push, render } = useToasts();

  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [batchText, setBatchText] = useState('');
  const [showAi, setShowAi] = useState(false);
  const [aiText, setAiText] = useState('');
  const [aiCount, setAiCount] = useState(6);
  const [aiLoading, setAiLoading] = useState(false);
  const [editName, setEditName] = useState(false);
  const [tempName, setTempName] = useState('');

  if (!deck) return <div className="empty"><div className="icon">😕</div>卡组不存在或已被删除</div>;

  const addOne = () => {
    if (!front.trim() || !back.trim()) return push('请填写正面和背面内容', 'error');
    addCards(deck.id, [{ front, back }]);
    setFront('');
    setBack('');
    push('卡片已添加');
  };

  const addBatch = () => {
    const lines = batchText.split('\n').filter((l) => l.trim());
    if (!lines.length) return push('请输入内容', 'error');
    const parsed = lines
      .map((l) => {
        const m = l.match(/^(.+?)[|\t；;](.+)$/);
        return m ? { front: m[1].trim(), back: m[2].trim() } : null;
      })
      .filter((x): x is { front: string; back: string } => x !== null && Boolean(x.front) && Boolean(x.back));
    if (!parsed.length) return push('每行请用「 | 」或「 Tab 」分隔正反面，如：苹果 | apple', 'error');
    addCards(deck.id, parsed);
    setBatchText('');
    push(`已添加 ${parsed.length} 张卡片`);
  };

  const runAi = async () => {
    if (!aiText.trim()) return push('请粘贴学习材料', 'error');
    setAiLoading(true);
    try {
      const result = await generateCards(settings, aiText, aiCount);
      addCards(deck.id, result);
      setShowAi(false);
      setAiText('');
      push(`AI 已生成 ${result.length} 张卡片 ✨`);
    } catch (e: any) {
      push(e.message || '生成失败', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const due = dueCardsByDeck(deck.id).length;
  const newCount = newCardsCount(deck.id);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="flex gap-8">
            <span style={{ width: 14, height: 14, borderRadius: 4, background: deck.color, display: 'inline-block' }}></span>
            {editName ? (
              <input
                className="input" style={{ width: 240, fontWeight: 700, fontSize: 17 }}
                value={tempName} autoFocus
                onChange={(e) => setTempName(e.target.value)}
                onBlur={() => { if (tempName.trim()) updateDeck(deck.id, { name: tempName.trim() }); setEditName(false); }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            ) : (
              <div className="page-title" style={{ cursor: 'pointer' }} onClick={() => { setTempName(deck.name); setEditName(true); }}>
                {deck.name} ✏️
              </div>
            )}
          </div>
          <div className="page-sub">共 {cards.length} 张卡片 · {due} 张待复习 · {newCount} 张新卡</div>
        </div>
        <div className="flex gap-8">
          <Link className="btn btn-primary" to={`/review?deck=${deck.id}`}>开始复习 ({due})</Link>
          <Link className="btn" to={`/quiz?deck=${deck.id}`}>本卡组练习</Link>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: '1fr 1.4fr', alignItems: 'start' }}>
        <div>
          <div className="card-panel mb-16">
            <h3>➕ 添加卡片</h3>
            <div className="form-row">
              <label className="label">正面（问题）</label>
              <textarea className="textarea" style={{ minHeight: 60 }} value={front} onChange={(e) => setFront(e.target.value)} placeholder="如：apple 的中文是什么？" />
            </div>
            <div className="form-row">
              <label className="label">背面（答案）</label>
              <textarea className="textarea" style={{ minHeight: 60 }} value={back} onChange={(e) => setBack(e.target.value)} placeholder="如：苹果" />
            </div>
            <button className="btn btn-primary btn-block" onClick={addOne}>添加卡片</button>

            <div className="mt-16">
              <label className="label">批量添加（每行：正面 | 背面）</label>
              <textarea className="textarea" style={{ minHeight: 100, fontFamily: 'monospace' }} value={batchText} onChange={(e) => setBatchText(e.target.value)} placeholder={'苹果 | apple\n香蕉 | banana'} />
              <button className="btn btn-block mt-8" onClick={addBatch}>批量导入</button>
            </div>

            <div className="mt-16 flex-between" style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '10px 14px' }}>
              <div>
                <div style={{ fontWeight: 500 }}>正反双面卡 🔄</div>
                <div className="small muted">开启后每次添加自动生成"正面"和"反面"两张卡片，记忆更牢固（借鉴 Mnemosyne 姊妹卡）</div>
              </div>
              <button
                className="btn btn-sm"
                style={{ flexShrink: 0, background: deck.reverseCards ? 'var(--green)' : 'var(--surface)', color: deck.reverseCards ? '#fff' : 'var(--text-2)', borderColor: deck.reverseCards ? 'var(--green)' : 'var(--border)' }}
                onClick={() => updateDeck(deck.id, { reverseCards: !deck.reverseCards })}
              >
                {deck.reverseCards ? '已开启' : '已关闭'}
              </button>
            </div>

            <div className="mt-16">
              <button className="btn btn-block" style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }} onClick={() => setShowAi((v) => !v)}>
                🤖 用 AI 从学习材料生成卡片
              </button>
              {showAi && (
                <div className="mt-16">
                  <label className="label">学习材料（粘贴课文、讲义、笔记）</label>
                  <textarea className="textarea" style={{ minHeight: 120 }} value={aiText} onChange={(e) => setAiText(e.target.value)} placeholder="粘贴你要学习的材料…" />
                  <div className="flex gap-8 mt-8">
                    <label className="label" style={{ margin: 0, flexShrink: 0 }}>数量</label>
                    <input className="input" type="number" min={1} max={20} style={{ width: 80 }} value={aiCount} onChange={(e) => setAiCount(Number(e.target.value))} />
                    <button className="btn btn-primary" style={{ flex: 1 }} disabled={aiLoading} onClick={runAi}>
                      {aiLoading ? <span className="spin"></span> : '生成'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div>
          <div className="card-panel">
            <h3>📇 卡片列表 <span className="small">{cards.length} 张</span></h3>
            {cards.length === 0 ? (
              <div className="empty"><div className="icon">🃏</div>还没有卡片，用左侧添加吧</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {cards.map((c) => {
                  const st = cardStateOf(c.id);
                  const dueNow = st.due <= Date.now();
                  return (
                    <div key={c.id} className="flex-between" style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px', gap: 12 }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 600, marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.front}</div>
                        <div className="small" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.back}</div>
                      </div>
                      <div style={{ flexShrink: 0, textAlign: 'right' }}>
                        <span className="small">
                          {st.reps === 0 ? '新卡' : `复习 ${st.reps} 次 · 间隔 ${intervalDays(st)} 天`}
                          {dueNow && <span className="text-red"> · 待复习</span>}
                        </span>
                        <div className="mt-8">
                          <button className="btn btn-sm btn-danger" onClick={() => { deleteCard(c.id); push('卡片已删除'); }}>删除</button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      {render()}
    </div>
  );
}
