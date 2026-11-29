import type { ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-4" aria-busy="true">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center gap-4 animate-pulse">
          <div className="h-4 flex-1 rounded-md bg-[#EFE7D6] dark:bg-[#242E2B]" />
          <div className="h-4 w-28 rounded-md bg-[#EFE7D6] dark:bg-[#242E2B]" />
          <div className="h-4 w-24 rounded-md bg-[#EFE7D6] dark:bg-[#242E2B]" />
          <div className="h-4 w-20 rounded-md bg-[#EFE7D6] dark:bg-[#242E2B]" />
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-4 animate-pulse space-y-3"
        >
          <div className="h-3 w-24 rounded bg-[#EFE7D6] dark:bg-[#242E2B]" />
          <div className="h-7 w-16 rounded bg-[#EFE7D6] dark:bg-[#242E2B]" />
          <div className="h-3 w-32 rounded bg-[#EFE7D6] dark:bg-[#242E2B]" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  useMascot = true,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  useMascot?: boolean;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
      {icon ? (
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6] dark:bg-[#242E2B] text-[#286D67] dark:text-[#65CFC6]">
          {icon}
        </div>
      ) : useMascot ? (
        <img
          src="/illustrations/teal-pigeon.png"
          alt=""
          aria-hidden="true"
          className="h-16 w-16 object-contain rounded-2xl bg-[#F7F2E6] dark:bg-[#242E2B] p-1.5 border border-[#E2D9C5] dark:border-[#2C3834]"
        />
      ) : null}
      <h3 className="mt-3 text-sm font-semibold text-[#303D3A] dark:text-[#F4EFE3]">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-xs leading-relaxed text-[#6E7D78] dark:text-[#97A6A0]">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E88D75] dark:border-[#8C4537] bg-[#FBE4DF] dark:bg-[#40211D] px-4 py-3 text-sm text-[#963626] dark:text-[#F2A694]"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <AlertCircle className="h-4 w-4 shrink-0 text-[#B43C2E] dark:text-[#E88D75]" aria-hidden="true" />
        <span className="truncate">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="cs-comic-btn-sm inline-flex items-center gap-1.5 rounded-xl border border-[#E88D75] dark:border-[#8C4537] bg-[#FFFDF8] dark:bg-[#1B2321] px-3 py-1 text-xs font-semibold text-[#963626] dark:text-[#F2A694] hover:bg-[#F7F2E6] dark:hover:bg-[#242E2B] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          {t('common.retry')}
        </button>
      )}
    </div>
  );
}
