/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ChandoProvider } from './context/ChandoContext';
import { Layout } from './components/Layout';
import { AuthModal } from './components/AuthModal';
import { DiscoverPage } from './pages/DiscoverPage';
import { ProfilePage } from './pages/ProfilePage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SetupGuidePage } from './pages/SetupGuidePage';

export default function App() {
  return (
    <ErrorBoundary>
      <HashRouter>
        <ChandoProvider>
          <Layout>
            <Routes>
              <Route path="/" element={<DiscoverPage />} />
              <Route path="/discover" element={<DiscoverPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/guide" element={<SetupGuidePage />} />
              <Route path="/:username" element={<ProfilePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
          <AuthModal />
        </ChandoProvider>
      </HashRouter>
    </ErrorBoundary>
  );
}
