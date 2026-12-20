import { Link, useNavigate } from 'react-router-dom';
import { useStore, dueCount, todayReviewed, currentStreak, overallAccuracy, todayStudiedMin, todayAttempts, weakDecks, totalMastery } from '../store/useStore';
import { getStudyAdvice, learnerContext } from '../lib/ai';
import { useState } from 'react';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 12) return '早上好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export default function Dashboard() {
  const navigate = useNavigate();
  const decks = useStore((s) => s.decks);
  const tasks = useStore((s) => s.tasks);
  const settings = useStore((s) => s.settings);
  const aiAdvice = useStore((s) => s.aiAdvice);
  const setAiAdvice = useStore((s) => s.setAiAdvice);
  const [adviceLoading, setAdviceLoading] = useState(false);
  const [adviceError, setAdviceError] = useState('');

  const due = dueCount();
  const reviewed = todayReviewed();
  const streak = currentStreak();
  const accuracy = overallAccuracy();
  const minutes = todayStudiedMin();
  const { correct, total } = todayAttempts();
  const weak = weakDecks();
  const mastery = totalMastery();
  const today = new Date().toISOString().slice(0, 10);
  const todayTasks = tasks.filter((t) => t.date === today);
  const todayDone = todayTasks.filter((t) => t.status === 'done').length;

  const loadAdvice = async () => {
    setAdviceLoading(true);
    setAdviceError('');
      try {
        const advice = await getStudyAdvice(settings, {
          totalReviews: useStore.getState().reviews.length,
          totalCards: useStore.getState().cards.length,
          totalCorrect: useStore.getState().attempts.filter((a) => a.correct).length,
          totalWrong: useStore.getState().attempts.filter((a) => !a.correct).length,
          accuracy: accuracy ?? 0,
          currentStreak: streak,
          todayReviewed: reviewed,
          todayStudiedMin: minutes,
        }, weak, due, learnerContext(useStore.getState().learner));
      setAiAdvice(advice.split('\n').filter(Boolean).map((s) => s.replace(/^\d+[.、]\s*/, '')));
    } catch (e: any) {
      setAdviceError(e.message || '生成失败');
    } finally {
      setAdviceLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">{greeting()}，继续加油 ✨</div>
          <div className="page-sub">今天也有新的知识等着你</div>
        </div>
        <div className="flex gap-8">
          <Link className="btn btn-primary" to="/review">开始复习 {due > 0 ? `(${due})` : ''}</Link>
        </div>
      </div>

      <div className="grid grid-4 mb-16">
        <div className="stat">
          <div className="stat-label">今日待复习</div>
          <div className="stat-value">{due}</div>
          <div className="stat-sub">张卡片已到复习时间</div>
        </div>
        <div className="stat">
          <div className="stat-label">今日已复习</div>
          <div className="stat-value">{reviewed}</div>
          <div className="stat-sub">张卡片 · 专注 {minutes} 分钟</div>
        </div>
        <div className="stat">
          <div className="stat-label">连续学习</div>
          <div className="stat-value">{streak}<span style={{ fontSize: 14 }}> 天</span></div>
          <div className="stat-sub">坚持就是胜利</div>
        </div>
        <div className="stat">
          <div className="stat-label">练习正确率</div>
          <div className="stat-value" style={{ color: accuracy === null ? undefined : accuracy >= 0.6 ? 'var(--green)' : 'var(--red)' }}>
            {accuracy === null ? '--' : `${(accuracy * 100).toFixed(0)}%`}
          </div>
          <div className="stat-sub">{total > 0 ? `今日 ${correct}/${total} 题` : '暂无练习记录'}</div>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: '1.4fr 1fr' }}>
        <div>
          <div className="card-panel mb-16">
            <h3>📌 今日计划 <span className="small">{todayDone}/{todayTasks.length} 已完成</span></h3>
            {todayTasks.length === 0 ? (
              <div className="empty">
                <div className="icon">🗓️</div>
                今天还没有任务，去「学习计划」添加一个吧
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {todayTasks.slice(0, 6).map((t) => (
                  <div key={t.id} className="flex-between" style={{ padding: '8px 10px', background: 'var(--surface-2)', borderRadius: 8 }}>
                    <span style={{ textDecoration: t.status === 'done' ? 'line-through' : 'none', color: t.status === 'done' ? 'var(--text-3)' : 'inherit' }}>
                      {t.title}
                      {t.targetCount ? <span className="small"> ({t.doneCount}/{t.targetCount})</span> : null}
                    </span>
                    <span className="tag">{t.type === 'review' ? '复习' : t.type === 'quiz' ? '练习' : t.type === 'new-cards' ? '新卡' : t.type === 'note' ? '笔记' : '任务'}</span>
                  </div>
                ))}
                {todayTasks.length > 6 && <div className="small">还有 {todayTasks.length - 6} 项…</div>}
              </div>
            )}
            <div className="mt-8"><Link to="/plan" className="btn btn-sm">管理计划</Link></div>
          </div>

          <div className="card-panel mb-16">
            <h3>📊 整体掌握度</h3>
            <div className="flex gap-12">
              <div style={{ width: 110, height: 110, flexShrink: 0 }}>
                <div style={{
                  width: 110, height: 110, borderRadius: '50%',
                  background: `conic-gradient(var(--primary) ${mastery * 360}deg, var(--surface-2) 0)`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative',
                }}>
                  <div style={{ position: 'absolute', inset: 12, background: 'var(--surface)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
                    <b style={{ fontSize: 20 }}>{Math.round(mastery * 100)}%</b>
                    <span className="small">掌握度</span>
                  </div>
                </div>
              </div>
              <div style={{ flex: 1 }}>
                {decks.length === 0 ? <div className="muted">还没有卡组</div> : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {decks.slice(0, 4).map((d) => {
                      const cards = useStore.getState().cards.filter((c) => c.deckId === d.id);
                      const dueNow = useStore.getState().cards.filter((c) => c.deckId === d.id && (useStore.getState().cardStates[c.id]?.due ?? 0) <= Date.now()).length;
                      return (
                        <Link key={d.id} to={`/decks/${d.id}`} style={{ color: 'inherit' }}>
                          <div className="flex-between mb-8">
                            <span className="flex gap-8" style={{ minWidth: 0 }}>
                              <span style={{ width: 10, height: 10, borderRadius: 3, background: d.color, flexShrink: 0 }}></span>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</span>
                            </span>
                            <span className="small">{cards.length} 卡{dueNow > 0 ? ` · ${dueNow} 到期` : ''}</span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="card-panel mb-16">
            <h3>🧭 智能学习建议</h3>
            {aiAdvice.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {aiAdvice.map((a, i) => (
                  <div key={i} className="flex gap-8" style={{ background: 'var(--primary-soft)', borderRadius: 8, padding: '8px 12px' }}>
                    <span style={{ color: 'var(--primary)', fontWeight: 700 }}>{i + 1}</span>
                    <span>{a}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="muted mb-8">
                根据你的学习数据，AI 可以为你生成个性化建议：复习安排、薄弱环节补强、时间管理…
              </div>
            )}
            {adviceError && <div className="text-red small mb-8">{adviceError}</div>}
            <button className="btn btn-sm" disabled={adviceLoading} onClick={loadAdvice}>
              {adviceLoading ? <span className="spin"></span> : aiAdvice.length ? '重新生成' : '生成学习建议'}
            </button>
          </div>

          <div className="card-panel mb-16">
            <h3>⚠️ 薄弱环节</h3>
            {weak.length === 0 ? (
              <div className="muted">很棒！暂未发现薄弱环节 👏</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {weak.map((d) => (
                  <div key={d.id} className="flex-between" style={{ background: 'var(--red-soft)', borderRadius: 8, padding: '8px 12px' }}>
                    <span>{d.name}</span>
                    <button className="btn btn-sm" onClick={() => navigate(`/quiz?deck=${d.id}`)}>去练习</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card-panel mb-16" style={{ borderColor: useStore.getState().learner.status === 'completed' ? 'var(--green)' : 'var(--primary)', borderStyle: 'dashed' }}>
            <h3>🎓 学情访谈</h3>
            {useStore.getState().learner.status === 'completed' ? (
              <>
                <p className="muted mb-8">已生成学习画像，AI 服务已为你个性化定制</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                  {[['🎯', 'goal'], ['📚', 'subjects'], ['⏰', 'weeklyHours']].map(([icon, key]) =>
                    (useStore.getState().learner as any)[key] ? (
                      <div key={key} className="small"><span>{icon}</span> {(useStore.getState().learner as any)[key]}</div>
                    ) : null
                  )}
                </div>
                <Link className="btn btn-sm" to="/interview">查看 / 编辑画像</Link>
              </>
            ) : (
              <>
                <p className="muted mb-8">让 AI 问你几个问题，了解你的学习情况，之后所有 AI 建议都会更懂你</p>
                <Link className="btn btn-sm btn-primary" to="/interview">开始访谈（约 6 个问题）</Link>
              </>
            )}
          </div>

          <div className="card-panel">
            <h3>🚀 快捷操作</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Link className="btn" to="/review">🧠 记忆复习</Link>
              <Link className="btn" to="/quiz">📝 开始练习</Link>
              <Link className="btn" to="/decks">🗂️ 新建卡组</Link>
              <Link className="btn" to="/notes">📒 写笔记</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
