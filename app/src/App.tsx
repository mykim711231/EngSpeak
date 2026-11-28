import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import TopBar from './components/TopBar';
import BottomNav from './components/BottomNav';
import HomePage from './pages/HomePage';
import PathPage from './pages/PathPage';
import LessonPage from './pages/LessonPage';
import PracticePage from './pages/PracticePage';
import DailyPage from './pages/DailyPage';
import MasteryPage from './pages/MasteryPage';
import ReviewPage from './pages/ReviewPage';
import SettingsPage from './pages/SettingsPage';
import StudyPage from './pages/StudyPage';
import FlashcardsPage from './pages/FlashcardsPage';
import PassivePage from './pages/PassivePage';
import SearchPage from './pages/SearchPage';
import HelpPage from './pages/HelpPage';
import AboutPage from './pages/AboutPage';
import AppUpdate from './components/AppUpdate';
import { useSettingsStore } from './stores/useSettingsStore';

export default function App() {
  const fontSize = useSettingsStore((s) => s.fontSize);
  const blueLight = useSettingsStore((s) => s.blueLight);
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--fs', fontSize === 'xl' ? '1.3' : fontSize === 'lg' ? '1.15' : '1');
    if (blueLight) root.dataset.bluelight = String(blueLight);
    else delete root.dataset.bluelight;
  }, [fontSize, blueLight]);
  return (
    <div className="mx-auto max-w-xl min-h-screen min-h-[100dvh]">
      <TopBar />
      <AppUpdate compact />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/path" element={<PathPage />} />
        <Route path="/lesson/:id" element={<LessonPage />} />
        <Route path="/lesson/:id/practice" element={<PracticePage />} />
        <Route path="/daily" element={<DailyPage />} />
        <Route path="/mastery" element={<MasteryPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/study" element={<StudyPage />} />
        <Route path="/flashcards" element={<FlashcardsPage />} />
        <Route path="/passive" element={<PassivePage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/help" element={<HelpPage />} />
        <Route path="/settings/about" element={<AboutPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <BottomNav />
    </div>
  );
}
