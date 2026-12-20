import { useMemo } from 'react';
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, RadarChart, Radar,
  PolarGrid, PolarAngleAxis,
} from 'recharts';
import { useStore, deckMastery, deckAccuracy, currentStreak } from '../store/useStore';
import { lastNDays, todayStr } from '../lib/date';

function Heatmap() {
  const reviews = useStore((s) => s.reviews);
  const attempts = useStore((s) => s.attempts);
  // 近 12 周每日学习强度
  const start = new Date();
  start.setDate(start.getDate() - 11 * 7);
  start.setHours(0, 0, 0, 0);
  const days = Math.ceil((Date.now() - start.getTime()) / 86400000) + 1;
  const counts = new Map<string, number>();
  reviews.forEach((r) => { const d = todayStr(r.reviewedAt); counts.set(d, (counts.get(d) || 0) + 1); });
  attempts.forEach((a) => { const d = todayStr(a.answeredAt); counts.set(d, (counts.get(d) || 0) + 0.5); });

  const color = (c: number) => {
    if (c <= 0) return 'var(--surface-2)';
    if (c < 2) return '#c7d2fe';
    if (c < 5) return '#a5b4fc';
    if (c < 10) return '#818cf8';
    return '#6366f1';
  };

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 22px)', gap: 3, gridAutoRows: '22px' }}>
        {Array.from({ length: days }).map((_, i) => {
          const d = new Date(start.getTime() + i * 86400000);
          const key = todayStr(d.getTime());
          const c = counts.get(key) || 0;
          return <div key={key} title={`${key}：${c > 0 ? Math.floor(c) + ' 次学习' : '无记录'}`} style={{ background: color(c), borderRadius: 3 }} />;
        })}
      </div>
      <div className="small muted mt-8">近 12 周每日学习热力图 · 颜色越深学习越多（借鉴 GitHub 贡献图）</div>
    </div>
  );
}

export default function Analytics() {
  const reviews = useStore((s) => s.reviews);
  const attempts = useStore((s) => s.attempts);
  const pomodoros = useStore((s) => s.pomodoros);
  const decks = useStore((s) => s.decks);
  const cards = useStore((s) => s.cards);
  const streak = currentStreak();

  const days = lastNDays(7);
  const chart = days.map((d) => {
    const revs = reviews.filter((r) => todayStr(r.reviewedAt) === d).length;
    const atts = attempts.filter((a) => todayStr(a.answeredAt) === d);
    const correct = atts.filter((a) => a.correct).length;
    const focus = pomodoros.filter((p) => p.kind === 'focus' && todayStr(p.startedAt) === d).reduce((a, p) => a + p.minutes, 0);
    return { day: d.slice(5), 复习: revs, 答对: correct, 答错: atts.length - correct, 专注分钟: focus };
  });

  const deckData = useMemo(() => decks.map((d) => ({
    name: d.name.length > 6 ? d.name.slice(0, 6) + '…' : d.name,
    掌握度: Math.round(deckMastery(d.id) * 100),
  })), [decks]);

  const wrongQuiz = attempts.filter((a) => !a.correct).length;
  const allAtts = attempts.length;
  const pieData = [
    { name: '答对', value: allAtts - wrongQuiz },
    { name: '答错', value: wrongQuiz },
  ];
  const PIE_COLORS = ['#10b981', '#ef4444'];

  const totalFocus = pomodoros.filter((p) => p.kind === 'focus').reduce((a, p) => a + p.minutes, 0);
  const doneTasks = useStore((s) => s.tasks).filter((t) => t.status === 'done').length;
  const totalTasks = useStore((s) => s.tasks).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">📊 学习数据</div>
          <div className="page-sub">可视化你的成长轨迹（ECharts 级图表：Recharts）</div>
        </div>
      </div>

      <div className="grid grid-4 mb-16">
        <div className="stat"><div className="stat-label">累计复习</div><div className="stat-value">{reviews.length}</div><div className="stat-sub">次卡片复习</div></div>
        <div className="stat"><div className="stat-label">练习正确率</div><div className="stat-value" style={{ color: allAtts && (allAtts - wrongQuiz) / allAtts >= 0.6 ? 'var(--green)' : 'var(--red)' }}>{allAtts ? `${Math.round(((allAtts - wrongQuiz) / allAtts) * 100)}%` : '--'}</div><div className="stat-sub">共 {allAtts} 次作答</div></div>
        <div className="stat"><div className="stat-label">专注学习</div><div className="stat-value">{Math.round(totalFocus / 60)}<span style={{ fontSize: 14 }}> 小时</span></div><div className="stat-sub">累计 {totalFocus} 分钟</div></div>
        <div className="stat"><div className="stat-label">任务完成率</div><div className="stat-value">{totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0}%</div><div className="stat-sub">{doneTasks}/{totalTasks} 个任务 · 连续 {streak} 天</div></div>
      </div>

      <div className="card-panel mb-16"><h3>🔥 学习热力图</h3><Heatmap /></div>

      <div className="grid grid-2 mb-16">
        <div className="card-panel">
          <h3>🧠 近 7 天复习量</h3>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={chart}>
              <defs>
                <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.6} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={26} />
              <Tooltip />
              <Area type="monotone" dataKey="复习" stroke="#6366f1" fill="url(#g1)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="card-panel">
          <h3>📝 近 7 天答题（对/错）</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={26} />
              <Tooltip />
              <Legend />
              <Bar dataKey="答对" stackId="a" fill="#10b981" />
              <Bar dataKey="答错" stackId="a" fill="#ef4444" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-2 mb-16">
        <div className="card-panel">
          <h3>⏱️ 近 7 天专注时长（分钟）</h3>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={26} />
              <Tooltip />
              <Line type="monotone" dataKey="专注分钟" stroke="#f59e0b" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="card-panel">
          <h3>🥧 答题正确率</h3>
          {allAtts === 0 ? <div className="empty"><div className="icon">📝</div>暂无答题数据</div> : (
            <>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={pieData} dataKey="value" innerRadius={55} outerRadius={85} paddingAngle={3}>
                    {pieData.map((e, i) => <Cell key={e.name} fill={PIE_COLORS[i]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex gap-16" style={{ justifyContent: 'center' }}>
                <span className="small"><span style={{ color: PIE_COLORS[0] }}>●</span> 答对 {allAtts - wrongQuiz}</span>
                <span className="small"><span style={{ color: PIE_COLORS[1] }}>●</span> 答错 {wrongQuiz}</span>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card-panel">
          <h3>🗂️ 各卡组掌握度</h3>
          {deckData.length === 0 ? <div className="empty"><div className="icon">🗂️</div>暂无卡组</div> : (
            <ResponsiveContainer width="100%" height={240}>
              <RadarChart data={deckData} outerRadius={80}>
                <PolarGrid />
                <PolarAngleAxis dataKey="name" tick={{ fontSize: 11 }} />
                <Radar name="掌握度" dataKey="掌握度" stroke="#6366f1" fill="#6366f1" fillOpacity={0.4} />
                <Tooltip />
              </RadarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="card-panel">
          <h3>📁 卡组明细</h3>
          {decks.length === 0 ? <div className="muted">暂无卡组</div> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {decks.map((d) => {
                const m = Math.round(deckMastery(d.id) * 100);
                const acc = deckAccuracy(d.id);
                const cnt = cards.filter((c) => c.deckId === d.id).length;
                return (
                  <div key={d.id}>
                    <div className="flex-between small mb-8">
                      <span className="flex gap-8" style={{ minWidth: 0 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 2, background: d.color, flexShrink: 0 }}></span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</span>
                      </span>
                      <span>掌握 {m}% · {acc === null ? '未练习' : `练习 ${Math.round(acc * 100)}%`} · {cnt} 卡</span>
                    </div>
                    <div className="progress"><div style={{ width: `${m}%`, background: d.color }}></div></div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}