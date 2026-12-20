import { useState } from 'react';
import { useStore } from '../store/useStore';
import { useToasts } from '../components/Layout';

export default function Settings() {
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const resetAll = useStore((s) => s.resetAll);
  const chat = useStore((s) => s.chat);
  const decks = useStore((s) => s.decks);
  const { push, render } = useToasts();

  const [baseUrl, setBaseUrl] = useState(settings.aiBaseUrl);
  const [apiKey, setApiKey] = useState(settings.aiApiKey);
  const [model, setModel] = useState(settings.aiModel);
  const [kbEnabled, setKbEnabled] = useState(settings.kbEnabled !== false);
  const [desiredRetention, setDesiredRetention] = useState(settings.desiredRetention ?? 0.9);
  const [newCardsPerDay, setNewCardsPerDay] = useState(settings.newCardsPerDay ?? 20);
  const [maxReviewsPerDay, setMaxReviewsPerDay] = useState(settings.maxReviewsPerDay ?? 100);
  const [showKey, setShowKey] = useState(false);

  const save = () => {
    updateSettings({
      aiBaseUrl: baseUrl.trim(), aiApiKey: apiKey.trim(), aiModel: model.trim(), kbEnabled,
      desiredRetention, newCardsPerDay: Math.max(0, newCardsPerDay), maxReviewsPerDay: Math.max(0, maxReviewsPerDay),
    });
    push('设置已保存');
  };

  const exportData = () => {
    const s = useStore.getState();
    const data = {
      decks: s.decks, cards: s.cards, cardStates: s.cardStates, reviews: s.reviews,
      notes: s.notes, questions: s.questions, attempts: s.attempts, tasks: s.tasks,
      pomodoros: s.pomodoros, chat: s.chat, exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `学习助手数据备份-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    push('数据已导出');
  };

  const importData = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        // 直接写入本地存储并刷新
        const store = localStorage.getItem('study-assistant-store');
        if (!store) return;
        const parsed = JSON.parse(store);
        parsed.state = {
          ...parsed.state,
          decks: data.decks ?? parsed.state.decks,
          cards: data.cards ?? parsed.state.cards,
          cardStates: data.cardStates ?? parsed.state.cardStates,
          reviews: data.reviews ?? parsed.state.reviews,
          notes: data.notes ?? parsed.state.notes,
          questions: data.questions ?? parsed.state.questions,
          attempts: data.attempts ?? parsed.state.attempts,
          tasks: data.tasks ?? parsed.state.tasks,
          pomodoros: data.pomodoros ?? parsed.state.pomodoros,
          chat: data.chat ?? parsed.state.chat,
        };
        localStorage.setItem('study-assistant-store', JSON.stringify(parsed));
        push('导入成功，正在刷新…');
        setTimeout(() => window.location.reload(), 600);
      } catch {
        push('导入失败：文件格式不正确', 'error');
      }
    };
    reader.readAsText(file);
  };

  const clear = () => {
    if (window.confirm('确定清空所有数据吗？此操作不可恢复。建议先导出备份。')) {
      resetAll();
      push('已恢复初始状态');
    }
  };

  return (
    <div style={{ maxWidth: 640 }}>
      <div className="page-header">
        <div>
          <div className="page-title">⚙️ 设置</div>
        </div>
      </div>

      <div className="card-panel mb-16">
        <h3>🤖 AI 服务配置</h3>
        <p className="muted mb-16">支持任意 OpenAI 兼容接口（DeepSeek、OpenAI、通义千问、本地 Ollama 等）。API Key 仅保存在你的浏览器本地，不会上传到别处。</p>
        <div className="form-row">
          <label className="label">接口地址</label>
          <input className="input" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.deepseek.com" />
        </div>
        <div className="form-row">
          <label className="label">API Key</label>
          <div className="flex gap-8">
            <input className="input" type={showKey ? 'text' : 'password'} value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="sk-..." />
            <button className="btn" style={{ flexShrink: 0 }} onClick={() => setShowKey(!showKey)}>{showKey ? '隐藏' : '显示'}</button>
          </div>
        </div>
        <div className="form-row">
          <label className="label">模型名称</label>
          <input className="input" value={model} onChange={(e) => setModel(e.target.value)} placeholder="deepseek-v4-flash / gpt-4o-mini" />
        </div>
        <div className="form-row">
          <label className="label">📚 本地知识库</label>
          <div className="flex-between" style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '10px 14px' }}>
            <div>
              <div style={{ fontWeight: 500 }}>AI 答疑时自动检索笔记、卡片、题库</div>
              <div className="small muted">开启后，每次提问会检索相关内容并发送到 AI 服务用于回答；关闭则仅使用统计数据</div>
            </div>
            <button
              className="btn btn-sm"
              style={{ flexShrink: 0, background: kbEnabled ? 'var(--green)' : 'var(--surface)', color: kbEnabled ? '#fff' : 'var(--text-2)', borderColor: kbEnabled ? 'var(--green)' : 'var(--border)' }}
              onClick={() => setKbEnabled(!kbEnabled)}
            >
              {kbEnabled ? '已开启' : '已关闭'}
            </button>
          </div>
        </div>
        <div className="form-row">
          <label className="label">🎯 目标记忆率（FSRS，默认 90%）</label>
          <div className="flex gap-8" style={{ alignItems: 'center' }}>
            <input className="select" type="range" min={0.7} max={0.97} step={0.01} value={desiredRetention} onChange={(e) => setDesiredRetention(Number(e.target.value))} style={{ flex: 1, padding: 0 }} />
            <span className="small" style={{ width: 46 }}>{(desiredRetention * 100).toFixed(0)}%</span>
          </div>
          <p className="small muted mt-8">越高记忆越牢固但复习越频繁；越低复习越省力但易遗忘。FSRS 据此优化排程。</p>
        </div>
        <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div className="form-row">
            <label className="label">新卡上限 / 天</label>
            <input className="input" type="number" min={0} value={newCardsPerDay} onChange={(e) => setNewCardsPerDay(Number(e.target.value))} />
          </div>
          <div className="form-row">
            <label className="label">复习上限 / 天</label>
            <input className="input" type="number" min={0} value={maxReviewsPerDay} onChange={(e) => setMaxReviewsPerDay(Number(e.target.value))} />
          </div>
        </div>
        <p className="small muted mb-8">每日新卡与复习上限可防止"复习雪崩"，保护你的动力（借鉴 Anki 学习节流）。</p>
        <button className="btn btn-primary" onClick={save}>保存设置</button>
      </div>

      <div className="card-panel mb-16">
        <h3>💾 数据管理</h3>
        <p className="muted mb-16">所有数据都保存在本地浏览器中，可随时导出备份或从备份恢复。</p>
        <div className="flex gap-8">
          <button className="btn" onClick={exportData}>导出数据</button>
          <label className="btn" style={{ cursor: 'pointer' }}>
            导入备份
            <input type="file" accept=".json" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
          </label>
          <button className="btn btn-danger" onClick={clear}>清空数据</button>
        </div>
      </div>

      <div className="card-panel">
        <h3>ℹ️ 关于</h3>
        <p className="muted">
          学习助手 v1.0 · 本地优先的学习工具<br />
          当前数据：{decks.length} 个卡组 · {useStore.getState().cards.length} 张卡片 · {chat.length} 条对话
        </p>
      </div>
      {render()}
    </div>
  );
}
