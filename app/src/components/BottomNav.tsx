import { NavLink, useLocation } from 'react-router-dom';
import Icon from './Icon';

const ITEMS = [
  { to: '/', label: '홈', icon: 'home' },
  { to: '/path', label: '경로', icon: 'map' },
  { to: '/search', label: '검색', icon: 'search' },
  { to: '/study', label: '학습', icon: 'target' },
  { to: '/settings', label: '설정', icon: 'settings' },
];

export default function BottomNav() {
  const { pathname } = useLocation();
  const inStudy = /^\/(?:study|flashcards|daily|mastery|passive|review|lesson\/[^/]+\/practice)(?:\/|$)/.test(pathname);
  return (
    <nav data-app-bottom-nav aria-label="하단 메뉴" className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-xl">
        {ITEMS.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            aria-label={i.to === '/search' ? '표현 검색' : undefined}
            end={i.to === '/'}
            className={({ isActive }) => `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${isActive || (i.to === '/study' && inStudy) ? 'text-brand font-semibold' : 'text-slate-500'}`}
          >
            <Icon name={i.icon} size={20} />
            {i.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
