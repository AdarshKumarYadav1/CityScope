import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import type { ReactNode } from 'react';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session, profile, loading } = useAuth();
  const { t } = useTranslation();

  // Prevent flashing protected content before session and admin role are verified
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        {t('common.loading')}
      </div>
    );
  }

  if (!session || !profile || profile.role !== 'admin') {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
