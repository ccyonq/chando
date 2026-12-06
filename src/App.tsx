/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LanguageProvider } from './i18n/LanguageContext';
import { ChandoProvider } from './context/ChandoContext';
import { Layout } from './components/Layout';
import { AuthModal } from './components/AuthModal';
import { DiscoverPage } from './pages/DiscoverPage';
import { ProfilePage } from './pages/ProfilePage';
import { NotificationsPage } from './pages/NotificationsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <HashRouter>
          <ChandoProvider>
            <Layout>
              <Routes>
                <Route path="/" element={<DiscoverPage />} />
                <Route path="/discover" element={<DiscoverPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/dashboard" element={<AdminDashboardPage />} />
                <Route path="/:username" element={<ProfilePage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
            <AuthModal />
          </ChandoProvider>
        </HashRouter>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
