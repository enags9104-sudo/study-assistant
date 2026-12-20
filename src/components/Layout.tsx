import { useState } from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { dueCount } from '../store/useStore';

const NAV = [
  { to: '/', label: '仪表盘', icon: '🏠' },
  { to: '/review', label: '记忆复习', icon: '🧠', badge: true },
  { to: '/decks', label: '卡组管理', icon: '🗂️' },
  { to: '/quiz', label: '做题练习', icon: '📝' },
  { to: '/assessment', label: '水平测评', icon: '🎯' },
  { to: '/notes', label: '笔记', icon: '📒' },
  { to: '/kb', label: '本地知识库', icon: '📚' },
  { to: '/plan', label: '学习计划', icon: '📅' },
  { to: '/analytics', label: '学习数据', icon: '📊' },
  { to: '/tutor', label: '智能助教', icon: '🎓' },
  { to: '/interview', label: '学情访谈', icon: '🎓' },
  { to: '/chat', label: 'AI 答疑', icon: '🤖' },
  { to: '/settings', label: '设置', icon: '⚙️' },
];

export function Layout() {
  const due = dueCount();

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-badge">学</div>
          <span>学习助手</span>
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span>{n.icon}</span>
              <span>{n.label}</span>
              {n.badge && due > 0 && <span className="nav-badge">{due}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">数据保存在本地浏览器<br />祝学习愉快 🚀</div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}

export interface ToastItem { id: number; text: string; type: 'info' | 'error' }

let toastSeq = 0;

export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const push = (text: string, type: 'info' | 'error' = 'info') => {
    const id = ++toastSeq;
    setToasts((t) => [...t, { id, text, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  };
  const render = () => (
    <div className="toast-wrap">
      {toasts.map((t) => (
        <div key={t.id} className={`toast${t.type === 'error' ? ' error' : ''}`}>{t.text}</div>
      ))}
    </div>
  );
  return { push, render };
}
