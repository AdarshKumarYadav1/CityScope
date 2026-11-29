import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { CityScopeLogo } from './ui/CityScopeLogo';
import type { ReactNode } from 'react';

interface ProtectedRouteProps {
  children: ReactNode;
  requiredRole?: 'admin' | 'authority';
}

export function ProtectedRoute({ children, requiredRole = 'admin' }: ProtectedRouteProps) {
  const { session, profile, authorityAssignments, loading } = useAuth();
  const { t } = useTranslation();

  // Prevent flashing protected content before session and role are verified
  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F7F2E6] dark:bg-[#141A18] text-[#52615D] dark:text-[#CBD4CE]">
        <CityScopeLogo className="h-10 w-10 animate-pulse" />
        <span className="text-xs font-semibold">{t('common.loading')}</span>
      </div>
    );
  }

  if (!session || !profile || profile.is_active === false) {
    return <Navigate to={requiredRole === 'authority' ? '/authority/login' : '/login'} replace />;
  }

  if (requiredRole === 'admin') {
    if (profile.role === 'authority') {
      return <Navigate to="/authority" replace />;
    }
    if (profile.role !== 'admin') {
      return <Navigate to="/login" replace />;
    }
    return <>{children}</>;
  }

  // Municipal Authority portal strict guard
  if (profile.role !== 'authority' || authorityAssignments.length === 0) {
    return <Navigate to="/authority/login" replace />;
  }

  return <>{children}</>;
}
