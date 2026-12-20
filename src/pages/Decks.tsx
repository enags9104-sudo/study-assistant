import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore, deckMastery, deckAccuracy, dueCardsByDeck } from '../store/useStore';
import { useToasts } from '../components/Layout';
import { generateCourseCards, generateCourseQuiz } from '../lib/ai';
import { COURSE_PRESETS } from '../lib/subjects';

const COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];

export default function Decks() {
  const navigate = useNavigate();
  const decks = useStore((s) => s.decks);
  const cards = useStore((s) => s.cards);
  const settings = useStore((s) => s.settings);
  const addDeck = useStore((s) => s.addDeck);
  const addCards = useStore((s) => s.addCards);
  const addQuestions = useStore((s) => s.addQuestions);
  const deleteDeck = useStore((s) => s.deleteDeck);
  const { push, render } = useToasts();
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [color, setColor] = useState(COLORS[0]);

  const [showCourse, setShowCourse] = useState(false);
  const [courseName, setCourseName] = useState('');
  const [courseLevel, setCourseLevel] = useState('大学一年级基础课程');
  const [genCount, setGenCount] = useState(10);
  const [genLoading, setGenLoading] = useState(false);
  const [genStep, setGenStep] = useState('');

  const create = () => {
    if (!name.trim()) return push('请输入卡组名称', 'error');
    addDeck(name.trim(), desc.trim(), color);
    setShowModal(false);
    setName('');
    setDesc('');
    push('卡组创建成功 🎉');
  };

  const pickPreset = (name: string) => {
    setCourseName(name.trim());
  };

  const generateCourse = async () => {
    const subject = courseName.trim();
    if (!subject) return push('请输入或选择一个课程', 'error');
    setGenLoading(true);
    try {
      // 1) 生成卡片
      setGenStep('正在生成课程记忆卡片…');
      const deckCards = await generateCourseCards(settings, subject, courseLevel, genCount);
      const deckId = addDeck(subject, `大学课程《${subject}》：${courseLevel}`, COLORS[Math.floor(Math.random() * COLORS.length)]);
      addCards(deckId, deckCards);

      // 2) 生成练习题
      setGenStep('正在生成课程题库…');
      const quiz = await generateCourseQuiz(settings, subject, courseLevel, Math.min(genCount, 15));
      addQuestions(deckId, quiz, 'ai');

      setShowCourse(false);
      push(`已为《${subject}》生成 ${deckCards.length} 张卡片、${quiz.length} 道题 🎉`);
      navigate(`/decks/${deckId}`);
    } catch (e: any) {
      push(e.message || '课程内容生成失败，请检查 AI 配置', 'error');
    } finally {
      setGenLoading(false);
      setGenStep('');
    }
  };

  const del = (id: string, n: string) => {
    if (window.confirm(`确定删除卡组「${n}」吗？该卡组下的卡片也会被删除。`)) {
      deleteDeck(id);
      push('卡组已删除');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">🗂️ 卡组管理</div>
          <div className="page-sub">共 {decks.length} 个卡组 · {cards.length} 张卡片</div>
        </div>
        <div className="flex gap-8">
          <button className="btn" onClick={() => setShowCourse(true)}>🎓 按课程创建</button>
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ 新建卡组</button>
        </div>
      </div>

      {decks.length === 0 ? (
        <div className="card-panel empty">
          <div className="icon">🗂️</div>
          <div style={{ marginBottom: 12 }}>还没有卡组。作为大学新生，推荐点击「🎓 按课程创建」快速建立你的第一门课（例如高等数学）。</div>
          <div className="flex gap-8" style={{ justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={() => setShowCourse(true)}>🎓 按课程创建</button>
            <button className="btn" onClick={() => setShowModal(true)}>手动新建</button>
          </div>
        </div>
      ) : (
        <div className="grid grid-3">
          {decks.map((d) => {
            const deckCards = cards.filter((c) => c.deckId === d.id);
            const due = dueCardsByDeck(d.id).length;
            const master = deckMastery(d.id);
            const acc = deckAccuracy(d.id);
            return (
              <div key={d.id} className="card-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="flex-between">
                  <div className="flex gap-8" style={{ minWidth: 0 }}>
                    <span style={{ width: 14, height: 14, borderRadius: 4, background: d.color, flexShrink: 0 }}></span>
                    <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</b>
                  </div>
                  <div className="flex gap-8">
                    <button className="btn btn-sm btn-danger" onClick={() => del(d.id, d.name)}>删除</button>
                  </div>
                </div>
                <div className="small" style={{ minHeight: 20 }}>{d.description || '暂无描述'}</div>
                <div>
                  <div className="flex-between small mb-8">
                    <span>{deckCards.length} 张卡片</span>
                    <span className={due > 0 ? 'text-red' : 'muted'}>{due > 0 ? `${due} 张待复习` : '今日无到期'}</span>
                  </div>
                  <div className="progress">
                    <div style={{ width: `${master * 100}%` }}></div>
                  </div>
                  <div className="flex-between small mt-8">
                    <span>掌握度 {Math.round(master * 100)}%</span>
                    <span>{acc === null ? '未练习' : `正确率 ${(acc * 100).toFixed(0)}%`}</span>
                  </div>
                </div>
                <div className="flex gap-8 mt-8">
                  <Link className="btn btn-sm btn-primary" style={{ flex: 1 }} to={`/decks/${d.id}`}>管理卡片</Link>
                  <Link className="btn btn-sm" to={`/review?deck=${d.id}`}>复习</Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showModal && (
        <div className="modal-mask" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>新建卡组</h3>
            <div className="form-row">
              <label className="label">名称</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="如：英语单词、高等数学" autoFocus />
            </div>
            <div className="form-row">
              <label className="label">描述（可选）</label>
              <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="这个卡组用来学什么？" />
            </div>
            <div className="form-row">
              <label className="label">颜色</label>
              <div className="flex gap-8">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setColor(c)}
                    style={{
                      width: 26, height: 26, borderRadius: 8, background: c, border: 'none',
                      outline: color === c ? '3px solid var(--text)' : 'none', cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowModal(false)}>取消</button>
              <button className="btn btn-primary" onClick={create}>创建</button>
            </div>
          </div>
        </div>
      )}

      {showCourse && (
        <div className="modal-mask" onClick={() => !genLoading && setShowCourse(false)}>
          <div className="modal" style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
            <h3>🎓 按大学课程创建</h3>
            <p className="muted mb-16">选择一个课程，AI 会自动生成该课程的基础记忆卡片 + 题库题目，让你马上开始学。</p>

            <div className="form-row">
              <label className="label">选择课程（或自定义）</label>
              <input className="input mb-8" value={courseName} onChange={(e) => setCourseName(e.target.value)} placeholder="输入课程名称，如：高等数学、大学英语" disabled={genLoading} />
              <div style={{ maxHeight: 200, overflowY: 'auto', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {COURSE_PRESETS.map((c) => (
                  <button
                    key={c.name}
                    className="tag"
                    style={{
                      cursor: 'pointer', border: '1px solid var(--border)',
                      background: courseName === c.name ? 'var(--primary)' : 'var(--surface-2)',
                      color: courseName === c.name ? '#fff' : 'var(--text-2)', padding: '4px 10px',
                    }}
                    title={c.desc + '（' + c.tags + '）'}
                    onClick={() => pickPreset(c.name)}
                    disabled={genLoading}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-row">
              <label className="label">水平 / 阶段</label>
              <select className="select" value={courseLevel} onChange={(e) => setCourseLevel(e.target.value)} disabled={genLoading}>
                <option>大学一年级基础课程</option>
                <option>大学二年级进阶课程</option>
                <option>大学专业课（深入学习）</option>
              </select>
            </div>
            <div className="form-row">
              <label className="label">初始题量：{genCount} 张卡片（最多 15 道题）</label>
              <input className="select" type="range" min={5} max={20} step={5} value={genCount} onChange={(e) => setGenCount(Number(e.target.value))} style={{ padding: 0 }} disabled={genLoading} />
            </div>

            <div className="modal-actions" style={{ alignItems: 'center' }}>
              <span className="small muted" style={{ marginRight: 'auto' }}>{genStep}</span>
              <button className="btn" onClick={() => setShowCourse(false)} disabled={genLoading}>取消</button>
              <button className="btn btn-primary" onClick={generateCourse} disabled={genLoading || !courseName.trim()}>
                {genLoading ? <span className="spin"></span> : '🚀 生成课程内容'}
              </button>
            </div>
          </div>
        </div>
      )}
      {render()}
    </div>
  );
}
