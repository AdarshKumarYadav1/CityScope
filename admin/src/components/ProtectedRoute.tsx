import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { CityScopeLogo } from './ui/CityScopeLogo';
import type { ReactNode } from 'react';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session, profile, loading } = useAuth();
  const { t } = useTranslation();

  // Prevent flashing protected content before session and admin role are verified
  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F7F8FA] dark:bg-slate-950 text-slate-600 dark:text-slate-300">
        <CityScopeLogo className="h-9 w-9 animate-pulse" />
        <span className="text-xs font-medium">{t('common.loading')}</span>
      </div>
    );
  }

  if (!session || !profile || profile.role !== 'admin') {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
