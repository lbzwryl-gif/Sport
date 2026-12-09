import { lazy, Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { HomeScreen } from '../features/home/HomeScreen';
import { SectionPreview } from '../features/sections/SectionPreview';
import { OfflinePill } from '../pwa/OfflinePill';
import { requestPersistentStorage } from '../pwa/install';
import { BottomNav } from './BottomNav';
import { RouteFallback } from './screens';
import './shell.css';

const ProfileScreen = lazy(() =>
  import('../features/profile/ProfileScreen').then((module) => ({ default: module.ProfileScreen })),
);

/** The signed-in frame: one scroll area, the floating navigation, and the seven tabs plus the profile. */
export function AppShell() {
  const { pathname } = useLocation();
  const scrollRef = useRef<HTMLDivElement>(null);

  // A layout effect, so it runs before a screen's own effects (for example "scroll to the backup section").
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  }, [pathname]);

  // Lets toasts sit above the navigation while it is on screen.
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-nav', '');
    return () => root.removeAttribute('data-nav');
  }, []);

  // Asks the browser to keep the data when space runs low. iOS decides; the profile screen shows the answer.
  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  return (
    <div className="shell">
      <OfflinePill />
      <div className="shell__scroll" ref={scrollRef} data-scroll-root>
        <main>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route index element={<HomeScreen />} />
              <Route path="body" element={<SectionPreview section="body" />} />
              <Route path="workout" element={<SectionPreview section="workout" />} />
              <Route path="nutrition" element={<SectionPreview section="nutrition" />} />
              <Route path="scans" element={<SectionPreview section="scans" />} />
              <Route path="ai-lab" element={<SectionPreview section="ai" />} />
              <Route path="progress" element={<SectionPreview section="progress" />} />
              <Route path="profile" element={<ProfileScreen />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
