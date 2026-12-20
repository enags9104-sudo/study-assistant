import { useEffect, useRef, useState } from 'react';
import { useStore, autoPlanFromData, weakDecks, dueCount } from '../store/useStore';
import { useToasts } from '../components/Layout';
import { fmtDate, lastNDays, todayStr, weekdayLabel } from '../lib/date';
import type { TaskType } from '../types';

const TASK_TYPES: { value: TaskType; label: string }[] = [
  { value: 'review', label: '复习卡片' },
  { value: 'new-cards', label: '学习新卡' },
  { value: 'quiz', label: '做题练习' },
  { value: 'note', label: '整理笔记' },
  { value: 'custom', label: '自定义' },
];

export default function Plan() {
  const decks = useStore((s) => s.decks);
  const tasks = useStore((s) => s.tasks);
  const addTask = useStore((s) => s.addTask);
  const deleteTask = useStore((s) => s.deleteTask);
  const completeTask = useStore((s) => s.completeTask);
  const addPomodoro = useStore((s) => s.addPomodoro);
  const { push, render } = useToasts();

  const [selected, setSelected] = useState(todayStr());
  const [showModal, setShowModal] = useState(false);
  const [tTitle, setTTitle] = useState('');
  const [tType, setTType] = useState<TaskType>('review');
  const [tDeck, setTDeck] = useState('');
  const [tCount, setTCount] = useState(10);

  // 番茄钟
  const [pomodoroMin, setPomodoroMin] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [running, setRunning] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => { if (timerRef.current) window.clearInterval(timerRef.current); };
  }, []);

  const startTimer = (kind: 'focus' | 'break') => {
    if (running && timerRef.current !== null) window.clearInterval(timerRef.current);
    const total = (kind === 'focus' ? pomodoroMin : 5) * 60;
    setSecondsLeft(total);
    setRunning(true);
    const startedAt = Date.now();
    const totalMs = total * 1000;
    timerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const left = Math.max(0, Math.round((totalMs - elapsed) / 1000));
      setSecondsLeft(left);
      if (left <= 0) {
        if (timerRef.current !== null) window.clearInterval(timerRef.current);
        timerRef.current = null;
        setRunning(false);
        addPomodoro(kind === 'focus' ? pomodoroMin : 5, kind);
        push(kind === 'focus' ? '专注完成，休息一下 🌿' : '休息结束，继续加油 💪');
      }
    }, 1000);
  };

  const stopTimer = () => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    setRunning(false);
    setSecondsLeft(0);
  };

  const saveTask = () => {
    if (!tTitle.trim()) return push('请输入任务名称', 'error');
    addTask({
      title: tTitle.trim(), type: tType, deckId: tDeck || undefined,
      targetCount: tType === 'review' || tType === 'quiz' || tType === 'new-cards' ? tCount : undefined,
      date: selected, auto: false,
    });
    setShowModal(false);
    setTTitle('');
    push('任务已添加');
  };

  const toggle = (id: string, done: boolean) => {
    completeTask(id, done);
    if (done) push('任务完成，太棒了 🎉');
  };

  const weak = weakDecks();
  const due = dueCount();
  const todayTasks = tasks.filter((t) => t.date === selected).sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done'));
  const doneCount = todayTasks.filter((t) => t.status === 'done').length;
  const todayFocusMin = useStore((s) => s.pomodoros).filter((p) => p.kind === 'focus' && todayStr(p.startedAt) === selected).reduce((a, p) => a + p.minutes, 0);

  const mm = Math.floor(secondsLeft / 60);
  const ss = secondsLeft % 60;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">📅 学习计划</div>
          <div className="page-sub">动态规划：系统会根据复习和练习表现自动调整任务</div>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ 添加任务</button>
      </div>

      <div className="grid" style={{ gridTemplateColumns: '1fr 340px', alignItems: 'start' }}>
        <div>
          <div className="flex gap-8 mb-16" style={{ overflowX: 'auto', paddingBottom: 4 }}>
            {lastNDays(7).map((d) => {
              const list = tasks.filter((t) => t.date === d);
              const done = list.filter((t) => t.status === 'done').length;
              return (
                <button
                  key={d}
                  onClick={() => setSelected(d)}
                  style={{
                    flexShrink: 0, border: '1px solid var(--border)', borderRadius: 12, padding: '10px 16px', minWidth: 86,
                    background: selected === d ? 'var(--primary)' : 'var(--surface)', color: selected === d ? '#fff' : 'var(--text)',
                    cursor: 'pointer', textAlign: 'center',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{d === todayStr() ? '今天' : weekdayLabel(d)}</div>
                  <div className="small" style={{ fontSize: 11, opacity: 0.85 }}>{d.slice(5)}</div>
                  <div className="small" style={{ fontSize: 11, opacity: 0.85 }}>{list.length ? `${done}/${list.length} 完成` : '休息'}</div>
                </button>
              );
            })}
          </div>

          <div className="card-panel">
            <h3>{fmtDate(selected)} · 任务清单 <span className="small">{doneCount}/{todayTasks.length} 已完成 · 专注 {todayFocusMin} 分钟</span></h3>
            {todayTasks.length === 0 ? (
              <div className="empty"><div className="icon">🗓️</div>这一天还没有任务</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {todayTasks.map((t) => (
                  <div key={t.id} className="flex-between" style={{
                    padding: '10px 14px', borderRadius: 10,
                    background: t.status === 'done' ? 'var(--green-soft)' : 'var(--surface-2)',
                    border: '1px solid transparent',
                    borderColor: t.auto ? 'var(--amber)' : 'transparent',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                      <input
                        type="checkbox" checked={t.status === 'done'} style={{ accentColor: 'var(--green)', width: 17, height: 17, cursor: 'pointer' }}
                        onChange={(e) => toggle(t.id, e.target.checked)}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 500, textDecoration: t.status === 'done' ? 'line-through' : 'none', color: t.status === 'done' ? 'var(--text-3)' : 'inherit' }}>
                          {t.title}
                          {t.auto && <span className="small text-amber">（智能生成）</span>}
                        </div>
                        <div className="small">
                          {t.type === 'review' ? '复习卡片' : t.type === 'new-cards' ? '学习新卡' : t.type === 'quiz' ? '做题练习' : t.type === 'note' ? '整理笔记' : '自定义'}
                          {t.deckId && decks.find((d) => d.id === t.deckId) && ` · ${decks.find((d) => d.id === t.deckId)!.name}`}
                          {t.targetCount ? ` · ${t.doneCount}/${t.targetCount}` : ''}
                        </div>
                      </div>
                    </div>
                    <button className="btn btn-sm btn-danger" onClick={() => { deleteTask(t.id); push('任务已删除'); }}>删</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card-panel mt-16" style={{ borderColor: 'var(--amber)' }}>
            <h3>🧭 智能规划建议</h3>
            {due > 0 && (
              <div className="flex-between mb-8" style={{ background: 'var(--amber-soft)', borderRadius: 8, padding: '8px 12px' }}>
                <span>今天有 <b>{due}</b> 张卡片到期，建议安排一轮复习</span>
                <button className="btn btn-sm" onClick={() => window.location.href = '/review'}>去复习</button>
              </div>
            )}
            {weak.length > 0 && (
              <div className="mb-8">
                <div className="muted mb-8">以下卡组表现较弱，建议加强练习：</div>
                {weak.map((d) => (
                  <div key={d.id} className="flex-between" style={{ background: 'var(--red-soft)', borderRadius: 8, padding: '8px 12px', marginBottom: 6 }}>
                    <span>{d.name}</span>
                    <button className="btn btn-sm" onClick={() => window.location.href = `/quiz?deck=${d.id}`}>去练习</button>
                  </div>
                ))}
              </div>
            )}
            {due === 0 && weak.length === 0 && (
              <div className="muted">当前节奏很好，保持下去！</div>
            )}
            <button className="btn btn-sm mt-8" onClick={() => { autoPlanFromData(); push('已重新评估并更新计划'); }}>重新评估并更新计划</button>
          </div>
        </div>

        <div>
          <div className="card-panel" style={{ textAlign: 'center' }}>
            <h3 style={{ justifyContent: 'center' }}>🍅 番茄钟</h3>
            {secondsLeft > 0 ? (
              <>
                <div style={{ fontSize: 56, fontWeight: 700, letterSpacing: 2, margin: '10px 0' }}>
                  {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
                </div>
                <div className="muted mb-16">专注中，保持节奏…</div>
                <button className="btn" onClick={stopTimer}>结束计时</button>
              </>
            ) : (
              <>
                <div style={{ fontSize: 56, fontWeight: 700, letterSpacing: 2, margin: '10px 0', color: 'var(--text-3)' }}>00:00</div>
                <div className="flex gap-8 mb-16" style={{ justifyContent: 'center' }}>
                  {[15, 25, 50].map((m) => (
                    <button key={m} className={`btn btn-sm${pomodoroMin === m ? ' btn-primary' : ''}`} onClick={() => setPomodoroMin(m)}>{m} 分钟</button>
                  ))}
                </div>
                <div className="flex gap-8" style={{ justifyContent: 'center' }}>
                  <button className="btn btn-primary" onClick={() => startTimer('focus')}>▶ 开始专注</button>
                  <button className="btn" onClick={() => startTimer('break')}>休息 5 分钟</button>
                </div>
              </>
            )}
            <p className="small muted mt-16">专注时间会自动计入学习数据</p>
          </div>

          <div className="card-panel mt-16">
            <h3>🏷️ 我的卡组</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {decks.length === 0 && <div className="muted">暂无卡组</div>}
              {decks.map((d) => (
                <div key={d.id} className="flex-between small">
                  <span className="flex gap-8">
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: d.color }}></span>{d.name}
                  </span>
                  <button className="btn btn-sm" onClick={() => {
                    addTask({ title: `复习「${d.name}」`, type: 'review', deckId: d.id, targetCount: 10, date: todayStr(), auto: false });
                    push('已添加复习任务');
                  }}>加任务</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {showModal && (
        <div className="modal-mask" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>添加任务（{fmtDate(selected)}）</h3>
            <div className="form-row">
              <label className="label">任务名称</label>
              <input className="input" value={tTitle} onChange={(e) => setTTitle(e.target.value)} placeholder="如：复习英语单词" autoFocus />
            </div>
            <div className="form-row">
              <label className="label">类型</label>
              <select className="select" value={tType} onChange={(e) => setTType(e.target.value as TaskType)}>
                {TASK_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="form-row">
              <label className="label">关联卡组（可选）</label>
              <select className="select" value={tDeck} onChange={(e) => setTDeck(e.target.value)}>
                <option value="">不关联</option>
                {decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            {(tType === 'review' || tType === 'quiz' || tType === 'new-cards') && (
              <div className="form-row">
                <label className="label">目标数量</label>
                <input className="input" type="number" min={1} value={tCount} onChange={(e) => setTCount(Number(e.target.value))} />
              </div>
            )}
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowModal(false)}>取消</button>
              <button className="btn btn-primary" onClick={saveTask}>添加</button>
            </div>
          </div>
        </div>
      )}
      {render()}
    </div>
  );
}
