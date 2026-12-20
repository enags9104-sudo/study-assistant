import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useStore } from './store/useStore';
import Dashboard from './pages/Dashboard';
import Decks from './pages/Decks';
import DeckDetail from './pages/DeckDetail';
import Review from './pages/Review';
import Notes from './pages/Notes';
import Quiz from './pages/Quiz';
import Assessment from './pages/Assessment';
import Plan from './pages/Plan';
import Analytics from './pages/Analytics';
import Chat from './pages/Chat';
import Tutor from './pages/Tutor';
import Interview from './pages/Interview';
import Kb from './pages/Kb';
import Settings from './pages/Settings';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.querySelector('.main')?.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const init = useStore((s) => s.init);
  useEffect(() => {
    init();
  }, [init]);

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/decks" element={<Decks />} />
          <Route path="/decks/:id" element={<DeckDetail />} />
          <Route path="/review" element={<Review />} />
          <Route path="/notes" element={<Notes />} />
          <Route path="/quiz" element={<Quiz />} />
          <Route path="/assessment" element={<Assessment />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="/tutor" element={<Tutor />} />
          <Route path="/interview" element={<Interview />} />
          <Route path="/kb" element={<Kb />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </>
  );
}
