import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAuthorityData } from '../../context/AuthorityContext';
import { getLocalizedName } from '../../lib/format';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import type { LanguageCode } from '../../types/database';

export function AuthorityProfilePage() {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const { profile, session } = useAuth();
  const { assignments, departments, cities } = useAuthorityData();

  const deptsById = useMemo(
    () => new Map(departments.map((d) => [d.id, d])),
    [departments]
  );
  const citiesById = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-lg font-bold text-[#303D3A] dark:text-[#F4EFE3]">
          {t('authority.profileTitle')}
        </h1>
        <p className="text-xs text-[#52615D] dark:text-[#CBD4CE] mt-0.5">
          {t('authority.profileSubtitle')}
        </p>
      </div>

      <section className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#303D3A] dark:text-[#F4EFE3]">
              {profile?.full_name || session?.user.email || t('common.authority')}
            </h2>
            <p className="text-xs text-[#52615D] dark:text-[#CBD4CE] mt-0.5">{session?.user.email}</p>
            {profile?.phone && (
              <p className="text-xs text-[#6E7D78] dark:text-[#97A6A0]">{profile.phone}</p>
            )}
          </div>
          <LanguageSwitcher />
        </div>

        <div className="pt-3 border-t border-[#EFE7D6] dark:border-[#2C3834] flex flex-wrap gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#EDE4F6] text-[#59367B] border border-[#C9B3E3] dark:bg-[#312145] dark:text-[#D9C6F0] dark:border-[#59367B] px-2.5 py-1 font-semibold">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('common.authority')}</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#DCEFE4] text-[#1D5C48] border border-[#9CD0B4] dark:bg-[#19382E] dark:text-[#65CFC6] dark:border-[#286D67] px-2.5 py-1 font-semibold">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('common.active')}</span>
          </span>
        </div>
      </section>

      <section className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-5 space-y-4">
        <h2 className="font-display text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
          {t('authority.scopeCardTitle')}
        </h2>

        <div className="space-y-3">
          {assignments.map((assign) => {
            const dept = deptsById.get(assign.department_id);
            const city = assign.city_id ? citiesById.get(assign.city_id) : null;
            return (
              <div
                key={assign.id}
                className="rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#F7F2E6]/70 dark:bg-[#242E2B] p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                    <Building2 className="h-4 w-4 text-[#286D67] dark:text-[#65CFC6]" aria-hidden="true" />
                    <span>{dept ? getLocalizedName(dept, lang) : assign.department_id}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#52615D] dark:text-[#CBD4CE]">
                    <MapPin className="h-3.5 w-3.5 text-[#6E7D78]" aria-hidden="true" />
                    <span>{city ? getLocalizedName(city, lang) : t('authority.allCitiesScope')}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 text-[11px]">
                  {assign.can_verify && (
                    <span className="rounded-lg bg-[#FFFDF8] dark:bg-[#1B2321] border border-[#E2D9C5] dark:border-[#2C3834] px-2.5 py-0.5 font-semibold text-[#303D3A] dark:text-[#F4EFE3]">
                      ✓ {t('accounts.permVerify')}
                    </span>
                  )}
                  {assign.can_assign && (
                    <span className="rounded-lg bg-[#FFFDF8] dark:bg-[#1B2321] border border-[#E2D9C5] dark:border-[#2C3834] px-2.5 py-0.5 font-semibold text-[#303D3A] dark:text-[#F4EFE3]">
                      ✓ {t('accounts.permAssign')}
                    </span>
                  )}
                  {assign.can_resolve && (
                    <span className="rounded-lg bg-[#FFFDF8] dark:bg-[#1B2321] border border-[#E2D9C5] dark:border-[#2C3834] px-2.5 py-0.5 font-semibold text-[#303D3A] dark:text-[#F4EFE3]">
                      ✓ {t('accounts.permResolve')}
                    </span>
                  )}
                  {assign.can_reject && (
                    <span className="rounded-lg bg-[#FFFDF8] dark:bg-[#1B2321] border border-[#E2D9C5] dark:border-[#2C3834] px-2.5 py-0.5 font-semibold text-[#303D3A] dark:text-[#F4EFE3]">
                      ✓ {t('accounts.permReject')}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
