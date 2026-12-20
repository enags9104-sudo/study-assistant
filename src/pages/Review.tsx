import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useStore, autoPlanFromData, remainingNewToday, remainingReviewsToday, todayReviewed } from '../store/useStore';
import { isDue, isNew } from '../lib/srs';
import type { Card } from '../types';

const GRADES = [
  { q: 0, label: '忘记', desc: '想不起来', color: 'var(--red)', bg: 'var(--red-soft)' },
  { q: 1, label: '困难', desc: '勉强答对', color: 'var(--amber)', bg: 'var(--amber-soft)' },
  { q: 2, label: '良好', desc: '顺利答对', color: 'var(--blue)', bg: 'var(--blue-soft)' },
  { q: 3, label: '简单', desc: '轻松回忆', color: 'var(--green)', bg: 'var(--green-soft)' },
];

export default function Review() {
  const [params] = useSearchParams();
  const deckFilter = params.get('deck') || '';
  const decks = useStore((s) => s.decks);
  const cards = useStore((s) => s.cards);
  const cardStates = useStore((s) => s.cardStates);
  const submitReview = useStore((s) => s.submitReview);

  const [includeNew, setIncludeNew] = useState(false);
  const [queue, setQueue] = useState<Card[]>([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [result, setResult] = useState<{ q: number; correct: boolean }[]>([]);
  const [finished, setFinished] = useState(false);

  const deck = decks.find((d) => d.id === deckFilter);

  const dueCards = useMemo(() => {
    return cards.filter((c) => {
      if (deckFilter && c.deckId !== deckFilter) return false;
      return isDue(cardStates[c.id]);
    });
  }, [cards, cardStates, deckFilter]);

  const newCards = useMemo(() => {
    if (!includeNew) return [];
    return cards.filter((c) => {
      if (deckFilter && c.deckId !== deckFilter) return false;
      return isNew(cardStates[c.id]);
    });
  }, [cards, cardStates, deckFilter, includeNew]);

  // 节流：每日复习上限 + 新卡上限
  const reviewQuota = remainingReviewsToday();
  const newQuota = remainingNewToday();
  const reviewCap = Math.max(0, Math.min(dueCards.length, reviewQuota, useStore.getState().settings.maxReviewsPerDay || 100));
  const newCap = Math.max(0, Math.min(newCards.length, newQuota));

  const current = queue[index];

  useEffect(() => {
    setQueue([]);
    setIndex(0);
    setFlipped(false);
    setResult([]);
    setFinished(false);
  }, [deckFilter, includeNew]);

  const start = () => {
    const duePart = dueCards.slice(0, reviewCap);
    const newPart = newCards.filter((c) => !dueCards.some((d) => d.id === c.id)).slice(0, newCap);
    const q = [...duePart, ...newPart];
    setQueue(q);
    setIndex(0);
    setFlipped(false);
    setResult([]);
    setFinished(false);
  };

  const grade = (quality: number) => {
    const card = current;
    submitReview(card.id, card.deckId, quality);
    const correct = quality >= 2;
    const newResult = [...result, { q: quality, correct }];
    setResult(newResult);
    if (index + 1 >= queue.length) {
      setFinished(true);
      const s = useStore.getState();
      const today = new Date().toISOString().slice(0, 10);
      // 复习达标后更新自动任务进度
      s.tasks.forEach((t) => {
        if (t.type === 'review' && t.date === today && t.status === 'pending') {
          s.addDoneCount(t.id, 1);
        }
      });
      autoPlanFromData();
    } else {
      setIndex(index + 1);
      setFlipped(false);
    }
  };

  const correct = result.filter((r) => r.correct).length;

  if (finished) {
    return (
      <div style={{ maxWidth: 560, margin: '40px auto' }}>
        <div className="card-panel" style={{ textAlign: 'center', padding: 40 }}>
          <div style={{ fontSize: 48, marginBottom: 10 }}>{correct / result.length >= 0.8 ? '🎉' : correct / result.length >= 0.5 ? '💪' : '📚'}</div>
          <h2>复习完成！</h2>
          <p className="muted mb-16">本次共复习 {result.length} 张卡片，记住 {correct} 张（{Math.round((correct / result.length) * 100)}%）</p>
          <div className="flex gap-8" style={{ justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={start}>再复习一轮</button>
            <Link className="btn" to="/">返回仪表盘</Link>
          </div>
          {correct / result.length < 0.7 && (
            <p className="small text-amber mt-16">记忆还不太牢固，已为你安排巩固计划，明天记得再来复习 💪</p>
          )}
        </div>
      </div>
    );
  }

  if (!queue.length) {
    return (
      <div style={{ maxWidth: 560, margin: '40px auto' }}>
        <div className="page-header">
          <div>
            <div className="page-title">🧠 记忆复习</div>
            <div className="page-sub">{deck ? `卡组：${deck.name}` : '全部卡组'} · 基于 FSRS 遗忘模型 · 今日已复习 {todayReviewed()}</div>
          </div>
        </div>
        <div className="card-panel" style={{ textAlign: 'center', padding: 40 }}>
          <div style={{ fontSize: 48, marginBottom: 10 }}>🗓️</div>
          <h3>待复习：{dueCards.length} 张卡片</h3>
          <p className="muted mb-16">新卡可学：{newCards.length} 张（今日额度剩 {newQuota}）</p>
          <label className="flex gap-8" style={{ justifyContent: 'center', marginBottom: 20, cursor: 'pointer' }}>
            <input type="checkbox" checked={includeNew} onChange={(e) => setIncludeNew(e.target.checked)} disabled={newQuota <= 0} />
            <span>包含新卡片{newQuota <= 0 ? '（今日新卡额度已用尽）' : ''}</span>
          </label>
          {dueCards.length + (includeNew ? newCap : 0) === 0 ? (
            <p className="small">今日待复习、额度内新卡均已清空，做得很棒！休息一下再去补充内容吧～</p>
          ) : (
            <button className="btn btn-primary btn-block" onClick={start}>开始复习 ({reviewCap + newCap})</button>
          )}
          {dueCards.length > reviewCap && (
            <p className="small text-amber mt-8">超出每日复习上限 {useStore.getState().settings.maxReviewsPerDay}，今日先复习 {reviewCap} 张，其余明天会自动回来（或到设置调高上限）</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 640, margin: '0 auto' }}>
      <div className="flex-between mb-16">
        <div className="small">复习进度 {index + 1} / {queue.length}</div>
        <div className="progress" style={{ flex: 1, margin: '0 16px' }}>
          <div style={{ width: `${((index + (flipped ? 1 : 0)) / queue.length) * 100}%` }}></div>
        </div>
        <div className="small">本次记住 {correct} 张</div>
      </div>

      <div
        className="card-panel"
        style={{ minHeight: 320, cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', padding: 36 }}
        onClick={() => setFlipped(true)}
      >
        {!flipped ? (
          <>
            <span className="tag mb-16">{decks.find((d) => d.id === current.deckId)?.name || ''}</span>
            <div style={{ fontSize: 22, fontWeight: 600, textAlign: 'center', wordBreak: 'break-word' }}>{current.front}</div>
            <div className="muted mt-24 small">点击卡片查看答案</div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 17, textAlign: 'center', wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>{current.back}</div>
            <div className="muted mt-24 small">这次记得怎么样？</div>
          </>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginTop: 18 }}>
        {GRADES.map((g) => (
          <button
            key={g.q}
            className="btn"
            style={{ background: g.bg, borderColor: 'transparent', color: g.color, padding: '12px 8px', display: flipped ? undefined : 'none' }}
            disabled={!flipped}
            onClick={() => grade(g.q)}
          >
            <div style={{ fontWeight: 700, fontSize: 14 }}>{g.label}</div>
            <div style={{ fontSize: 11, opacity: 0.85 }}>{g.desc}</div>
          </button>
        ))}
      </div>
      {!flipped && <div className="small muted mt-16" style={{ textAlign: 'center' }}>先回忆，再点击卡片查看答案</div>}
    </div>
  );
}
