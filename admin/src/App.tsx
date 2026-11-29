import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { CityScopeDataProvider } from './context/CityScopeDataContext';
import { AuthorityProvider } from './context/AuthorityContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';
import { AuthorityShell } from './components/layout/AuthorityShell';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { IssuesPage } from './pages/IssuesPage';
import { LiveMapPage } from './pages/LiveMapPage';
import { ResolvedPage } from './pages/ResolvedPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { AccountsPage } from './pages/AccountsPage';
import { SettingsPage } from './pages/SettingsPage';
import { AuthorityLoginPage } from './pages/authority/AuthorityLoginPage';
import { AuthorityDashboardPage } from './pages/authority/AuthorityDashboardPage';
import { AuthorityIssuesPage } from './pages/authority/AuthorityIssuesPage';
import { AuthorityIssueDetailPage } from './pages/authority/AuthorityIssueDetailPage';
import { AuthorityProfilePage } from './pages/authority/AuthorityProfilePage';

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('CityScope UI error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="min-h-screen flex items-center justify-center bg-[#F7F2E6] dark:bg-[#141A18] p-6">
          <div className="max-w-lg w-full rounded-2xl border-2 border-[#E88D75] dark:border-[#8C4537] bg-[#FFFDF8] dark:bg-[#1B2321] p-6 shadow-sm space-y-3">
            <h1 className="font-display text-base font-bold text-[#303D3A] dark:text-[#F4EFE3]">
              ChaukasCitizen Application Error
            </h1>
            <p className="text-xs text-[#963626] dark:text-[#F2A694] font-mono break-words">
              {this.state.error.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-[#286D67] px-3.5 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] cursor-pointer"
            >
              Reload
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

function CitizenPortalRedirect() {
  const { pathname, search } = useLocation();
  const suffix = pathname.replace(/^\/citizen\/?/, '');
  const target = suffix ? `/portal/${suffix}${search}` : `/portal${search}`;

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location?.assign) {
      window.location.assign(target);
    }
  }, [target]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#F7F2E6] dark:bg-[#141A18] p-6">
      <a
        href={target}
        className="rounded-xl bg-[#286D67] px-4 py-2 text-xs font-semibold text-[#FFFDF8]"
      >
        {target}
      </a>
    </main>
  );
}

export function App() {
  return (
    <AppErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/citizen/*" element={<CitizenPortalRedirect />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/admin/login" element={<LoginPage />} />

              <Route
                path="/admin"
                element={
                  <ProtectedRoute requiredRole="admin">
                    <CityScopeDataProvider>
                      <AppShell />
                    </CityScopeDataProvider>
                  </ProtectedRoute>
                }
              >
                <Route index element={<OverviewPage />} />
                <Route path="issues" element={<IssuesPage />} />
                <Route path="map" element={<LiveMapPage />} />
                <Route path="resolved" element={<ResolvedPage />} />
                <Route path="analytics" element={<AnalyticsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="accounts" element={<AccountsPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/admin" replace />} />
              </Route>

              <Route path="/authority/login" element={<AuthorityLoginPage />} />
              <Route
                path="/authority"
                element={
                  <ProtectedRoute requiredRole="authority">
                    <AuthorityProvider>
                      <AuthorityShell />
                    </AuthorityProvider>
                  </ProtectedRoute>
                }
              >
                <Route index element={<AuthorityDashboardPage />} />
                <Route path="issues" element={<AuthorityIssuesPage />} />
                <Route path="issues/:id" element={<AuthorityIssueDetailPage />} />
                <Route path="profile" element={<AuthorityProfilePage />} />
                <Route path="*" element={<Navigate to="/authority" replace />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}

export default App;
