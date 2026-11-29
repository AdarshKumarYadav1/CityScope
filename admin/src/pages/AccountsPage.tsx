import { useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Building2,
  History,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCityScopeData } from '../context/CityScopeDataContext';
import { formatDateTime, getLocalizedName } from '../lib/format';
import { EmptyState, ErrorBanner } from '../components/ui/States';
import type { AdminAccountRow, AuthorityAssignmentRow, LanguageCode } from '../types/database';

type AccountTab = 'authorities' | 'citizens' | 'audit';

export function AccountsPage() {
  const { t, i18n } = useTranslation();
  const lang: LanguageCode = i18n.language === 'hi' ? 'hi' : 'en';
  const {
    accounts,
    authorityAssignments,
    auditLogs,
    departments,
    cities,
    adminBackendReady,
    loading,
    error,
    refreshAll,
    updateAccount,
    upsertAuthorityAssignment,
    provisionAuthority,
  } = useCityScopeData();

  const [activeTab, setActiveTab] = useState<AccountTab>('authorities');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [showProvisionForm, setShowProvisionForm] = useState(false);
  const [provisionMode, setProvisionMode] = useState<'create' | 'promote'>('create');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [cityId, setCityId] = useState('');
  const [canVerify, setCanVerify] = useState(true);
  const [canAssign, setCanAssign] = useState(true);
  const [canResolve, setCanResolve] = useState(true);
  const [canReject, setCanReject] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [assigningUser, setAssigningUser] = useState<AdminAccountRow | null>(null);
  const [assignDeptId, setAssignDeptId] = useState('');
  const [assignCityId, setAssignCityId] = useState('');
  const [assignPerms, setAssignPerms] = useState({
    verify: true,
    assign: true,
    resolve: true,
    reject: false,
  });

  const deptsById = useMemo(
    () => new Map(departments.map((d) => [d.id, d])),
    [departments]
  );
  const citiesById = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);

  const assignmentsByUser = useMemo(() => {
    const map = new Map<string, AuthorityAssignmentRow[]>();
    for (const a of authorityAssignments) {
      const arr = map.get(a.user_id) ?? [];
      arr.push(a);
      map.set(a.user_id, arr);
    }
    return map;
  }, [authorityAssignments]);

  const filteredAccounts = useMemo(() => {
    const roleFilter = activeTab === 'authorities' ? 'authority' : 'citizen';
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (acc.role !== roleFilter) return false;
      if (statusFilter === 'active' && !acc.is_active) return false;
      if (statusFilter === 'inactive' && acc.is_active) return false;
      if (q) {
        const hay = `${acc.full_name ?? ''} ${acc.email ?? ''} ${acc.phone ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [accounts, activeTab, search, statusFilter]);

  async function handleProvisionSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!email.trim() || !departmentId) {
      setFeedback({ type: 'error', message: t('settings.saveError') });
      return;
    }
    if (provisionMode === 'create' && (!fullName.trim() || password.length < 8)) {
      setFeedback({ type: 'error', message: t('accounts.passwordLabel') });
      return;
    }

    setSubmitting(true);
    const res = await provisionAuthority({
      mode: provisionMode,
      email,
      password: provisionMode === 'create' ? password : undefined,
      fullName,
      phone,
      departmentId,
      cityId: cityId || null,
      canVerify,
      canAssign,
      canResolve,
      canReject,
    });
    setSubmitting(false);

    if (res.ok) {
      setFeedback({ type: 'success', message: t('accounts.createSuccess') });
      setShowProvisionForm(false);
      setFullName('');
      setEmail('');
      setPassword('');
      setPhone('');
    } else {
      setFeedback({ type: 'error', message: res.error || t('settings.saveError') });
    }
  }

  async function handleToggleUserActive(acc: AdminAccountRow) {
    setFeedback(null);
    const res = await updateAccount({
      userId: acc.id,
      isActive: !acc.is_active,
    });
    if (!res.ok) {
      setFeedback({ type: 'error', message: res.error || t('settings.saveError') });
    } else {
      setFeedback({ type: 'success', message: t('settings.saveSuccess') });
    }
  }

  async function handleToggleUserRole(acc: AdminAccountRow) {
    setFeedback(null);
    const nextRole = acc.role === 'citizen' ? 'authority' : 'citizen';
    const res = await updateAccount({
      userId: acc.id,
      role: nextRole,
    });
    if (!res.ok) {
      setFeedback({ type: 'error', message: res.error || t('settings.saveError') });
    } else {
      setFeedback({ type: 'success', message: t('settings.saveSuccess') });
    }
  }

  async function handleToggleAssignmentActive(assign: AuthorityAssignmentRow) {
    setFeedback(null);
    const res = await upsertAuthorityAssignment({
      userId: assign.user_id,
      departmentId: assign.department_id,
      cityId: assign.city_id,
      canVerify: assign.can_verify,
      canAssign: assign.can_assign,
      canResolve: assign.can_resolve,
      canReject: assign.can_reject,
      isActive: !assign.is_active,
    });
    if (!res.ok) {
      setFeedback({ type: 'error', message: res.error || t('settings.saveError') });
    }
  }

  async function handleSaveAdditionalAssignment(e: FormEvent) {
    e.preventDefault();
    if (!assigningUser || !assignDeptId) return;
    setSubmitting(true);
    const res = await upsertAuthorityAssignment({
      userId: assigningUser.id,
      departmentId: assignDeptId,
      cityId: assignCityId || null,
      canVerify: assignPerms.verify,
      canAssign: assignPerms.assign,
      canResolve: assignPerms.resolve,
      canReject: assignPerms.reject,
      isActive: true,
    });
    setSubmitting(false);

    if (res.ok) {
      setFeedback({ type: 'success', message: t('accounts.createSuccess') });
      setAssigningUser(null);
    } else {
      setFeedback({ type: 'error', message: res.error || t('settings.saveError') });
    }
  }

  const inputCls =
    'w-full rounded-xl border border-[#CFC2A8] dark:border-[#364440] bg-[#F7F2E6]/50 dark:bg-[#242E2B] px-3 py-2 text-xs text-[#303D3A] dark:text-[#F4EFE3] placeholder:text-[#6E7D78] focus:border-[#286D67] dark:focus:border-[#65CFC6] focus:outline-none';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight text-[#303D3A] dark:text-[#F4EFE3]">
            {t('accounts.title')}
          </h2>
          <p className="text-xs text-[#52615D] dark:text-[#CBD4CE] mt-0.5">
            {t('accounts.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!departmentId && departments.length > 0) setDepartmentId(departments[0].id);
            setShowProvisionForm((prev) => !prev);
            setFeedback(null);
          }}
          className="cs-comic-btn inline-flex items-center gap-1.5 rounded-xl bg-[#286D67] px-3.5 py-2 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] cursor-pointer shrink-0 shadow-xs"
        >
          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('accounts.createTitle')}</span>
        </button>
      </div>

      {!adminBackendReady && (
        <div className="rounded-2xl border border-[#F1D995] dark:border-[#6E5824] bg-[#FAF0CE] dark:bg-[#3A2F16] px-4 py-3 text-xs font-medium text-[#7A5714] dark:text-[#F1D995]">
          {t('accounts.migrationNotice')}
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={() => void refreshAll()} />}

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'border-[#9CD0B4] bg-[#DCEFE4] text-[#1D5C48] dark:border-[#286D67] dark:bg-[#19382E] dark:text-[#65CFC6]'
              : 'border-[#E88D75] bg-[#FBE4DF] text-[#963626] dark:border-[#8C4537] dark:bg-[#40211D] dark:text-[#F2A694]'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Provision Municipal Authority Panel */}
      {showProvisionForm && (
        <form
          onSubmit={handleProvisionSubmit}
          className="rounded-2xl border-2 border-[#65CFC6]/60 dark:border-[#286D67] bg-[#FFFDF8] dark:bg-[#1B2321] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                {t('accounts.createTitle')}
              </h3>
              <p className="text-xs text-[#52615D] dark:text-[#CBD4CE]">
                {t('accounts.createSubtitle')}
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] p-0.5 bg-[#F7F2E6] dark:bg-[#242E2B] text-xs">
              <button
                type="button"
                onClick={() => setProvisionMode('create')}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                  provisionMode === 'create'
                    ? 'bg-[#FFFDF8] dark:bg-[#1B2321] text-[#303D3A] dark:text-[#F4EFE3] shadow-xs'
                    : 'text-[#6E7D78] dark:text-[#97A6A0]'
                }`}
              >
                {t('accounts.createModeNew')}
              </button>
              <button
                type="button"
                onClick={() => setProvisionMode('promote')}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                  provisionMode === 'promote'
                    ? 'bg-[#FFFDF8] dark:bg-[#1B2321] text-[#303D3A] dark:text-[#F4EFE3] shadow-xs'
                    : 'text-[#6E7D78] dark:text-[#97A6A0]'
                }`}
              >
                {t('accounts.createModePromote')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#303D3A] dark:text-[#DCE3DE] mb-1">
                {t('accounts.fullNameLabel')}
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#303D3A] dark:text-[#DCE3DE] mb-1">
                {t('accounts.emailLabel')}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCls}
              />
            </div>
            {provisionMode === 'create' && (
              <div>
                <label className="block text-xs font-bold text-[#303D3A] dark:text-[#DCE3DE] mb-1">
                  {t('accounts.passwordLabel')}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputCls}
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-[#303D3A] dark:text-[#DCE3DE] mb-1">
                {t('accounts.phoneLabel')}
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#303D3A] dark:text-[#DCE3DE] mb-1">
                {t('accounts.departmentLabel')}
              </label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className={inputCls}
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {getLocalizedName(d, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#303D3A] dark:text-[#DCE3DE] mb-1">
                {t('accounts.cityLabel')}
              </label>
              <select
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                className={inputCls}
              >
                <option value="">{t('accounts.allCitiesOption')}</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getLocalizedName(c, lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-[#303D3A] dark:text-[#DCE3DE]">
              {t('accounts.permsLabel')}
            </span>
            <div className="flex flex-wrap gap-4 text-xs text-[#303D3A] dark:text-[#CBD4CE]">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={canVerify} onChange={(e) => setCanVerify(e.target.checked)} />
                <span>{t('accounts.permVerify')}</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={canAssign} onChange={(e) => setCanAssign(e.target.checked)} />
                <span>{t('accounts.permAssign')}</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={canResolve} onChange={(e) => setCanResolve(e.target.checked)} />
                <span>{t('accounts.permResolve')}</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={canReject} onChange={(e) => setCanReject(e.target.checked)} />
                <span>{t('accounts.permReject')}</span>
              </label>
            </div>
          </div>

          {provisionMode === 'create' && (
            <p className="text-[11px] text-[#6E7D78] dark:text-[#97A6A0]">
              {t('accounts.edgeFunctionNotice')}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowProvisionForm(false)}
              className="cs-comic-btn-sm rounded-xl border border-[#CFC2A8] dark:border-[#3E4D48] px-3 py-1.5 text-xs font-semibold text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6] dark:hover:bg-[#242E2B] cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cs-comic-btn rounded-xl bg-[#286D67] px-4 py-1.5 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? t('accounts.creatingButton') : t('accounts.createButton')}
            </button>
          </div>
        </form>
      )}

      {/* Tabs + Filters */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-1 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('authorities')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'authorities'
                ? 'bg-[#DCEFE4]/70 text-[#1D5C48] border border-[#9CD0B4] dark:bg-[#19382E] dark:text-[#65CFC6] dark:border-[#286D67]'
                : 'text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6] dark:hover:bg-[#242E2B]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('accounts.tabAuthorities')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('citizens')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'citizens'
                ? 'bg-[#DCEFE4]/70 text-[#1D5C48] border border-[#9CD0B4] dark:bg-[#19382E] dark:text-[#65CFC6] dark:border-[#286D67]'
                : 'text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6] dark:hover:bg-[#242E2B]'
            }`}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('accounts.tabCitizens')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-[#DCEFE4]/70 text-[#1D5C48] border border-[#9CD0B4] dark:bg-[#19382E] dark:text-[#65CFC6] dark:border-[#286D67]'
                : 'text-[#52615D] dark:text-[#CBD4CE] hover:bg-[#EFE7D6] dark:hover:bg-[#242E2B]'
            }`}
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('accounts.tabAudit')}</span>
          </button>
        </div>

        {activeTab !== 'audit' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6E7D78]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('accounts.searchPlaceholder')}
                className="h-8 w-56 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] pl-8 pr-3 text-xs text-[#303D3A] dark:text-[#F4EFE3] placeholder:text-[#6E7D78] focus:border-[#286D67] dark:focus:border-[#65CFC6] focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
              className="h-8 rounded-xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#242E2B] px-2.5 text-xs text-[#303D3A] dark:text-[#F4EFE3]"
            >
              <option value="all">{t('common.allStatuses')}</option>
              <option value="active">{t('common.active')}</option>
              <option value="inactive">{t('common.inactive')}</option>
            </select>
          </div>
        )}
      </div>

      {/* Add Assignment Sub-modal */}
      {assigningUser && (
        <form
          onSubmit={handleSaveAdditionalAssignment}
          className="rounded-2xl border-2 border-[#65CFC6]/60 dark:border-[#286D67] bg-[#FFFDF8] dark:bg-[#1B2321] p-4 space-y-3"
        >
          <div className="font-display text-xs font-bold text-[#303D3A] dark:text-[#F4EFE3]">
            {t('accounts.addAssignment')}: {assigningUser.full_name || assigningUser.email}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={assignDeptId}
              onChange={(e) => setAssignDeptId(e.target.value)}
              className={inputCls}
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {getLocalizedName(d, lang)}
                </option>
              ))}
            </select>
            <select
              value={assignCityId}
              onChange={(e) => setAssignCityId(e.target.value)}
              className={inputCls}
            >
              <option value="">{t('accounts.allCitiesOption')}</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {getLocalizedName(c, lang)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-[#303D3A] dark:text-[#CBD4CE]">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={assignPerms.verify}
                onChange={(e) => setAssignPerms((p) => ({ ...p, verify: e.target.checked }))}
              />
              <span>{t('accounts.permVerify')}</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={assignPerms.assign}
                onChange={(e) => setAssignPerms((p) => ({ ...p, assign: e.target.checked }))}
              />
              <span>{t('accounts.permAssign')}</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={assignPerms.resolve}
                onChange={(e) => setAssignPerms((p) => ({ ...p, resolve: e.target.checked }))}
              />
              <span>{t('accounts.permResolve')}</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={assignPerms.reject}
                onChange={(e) => setAssignPerms((p) => ({ ...p, reject: e.target.checked }))}
              />
              <span>{t('accounts.permReject')}</span>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAssigningUser(null)}
              className="cs-comic-btn-sm rounded-xl border border-[#CFC2A8] dark:border-[#3E4D48] px-3 py-1.5 text-xs font-semibold text-[#52615D] dark:text-[#CBD4CE] cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cs-comic-btn-sm rounded-xl bg-[#286D67] px-3 py-1.5 text-xs font-semibold text-[#FFFDF8] hover:bg-[#1F5752] cursor-pointer"
            >
              {t('common.save')}
            </button>
          </div>
        </form>
      )}

      {/* Authorities or Citizens List */}
      {activeTab !== 'audit' ? (
        loading ? null : filteredAccounts.length === 0 ? (
          <EmptyState title={t('accounts.noUsersFound')} />
        ) : (
          <div className="space-y-3">
            {filteredAccounts.map((acc) => {
              const userAssigns = assignmentsByUser.get(acc.id) ?? [];
              return (
                <div
                  key={acc.id}
                  className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                          {acc.full_name || acc.email || acc.id.slice(0, 8)}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-semibold border ${
                            acc.is_active
                              ? 'bg-[#DCEFE4] text-[#1D5C48] border-[#9CD0B4] dark:bg-[#19382E] dark:text-[#65CFC6] dark:border-[#286D67]'
                              : 'bg-[#FBE4DF] text-[#963626] border-[#E88D75] dark:bg-[#40211D] dark:text-[#F2A694] dark:border-[#8C4537]'
                          }`}
                        >
                          {acc.is_active ? t('accounts.activeBadge') : t('accounts.disabledBadge')}
                        </span>
                        {activeTab === 'citizens' && (
                          <span className="inline-flex items-center rounded-lg bg-[#EFE7D6] dark:bg-[#242E2B] border border-[#E2D9C5] dark:border-[#364440] px-2 py-0.5 text-[11px] font-semibold text-[#52615D] dark:text-[#CBD4CE]">
                            {t('accounts.reportsSubmitted', { count: acc.report_count })}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#6E7D78] dark:text-[#97A6A0] flex flex-wrap gap-3">
                        {acc.email && <span>{acc.email}</span>}
                        {acc.phone && <span>{acc.phone}</span>}
                        <span>{formatDateTime(acc.created_at, lang)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeTab === 'authorities' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAssigningUser(acc);
                            setAssignDeptId(departments[0]?.id ?? '');
                            setAssignCityId('');
                          }}
                          className="cs-comic-btn-sm inline-flex items-center gap-1 rounded-xl border border-[#CFC2A8] dark:border-[#3E4D48] bg-[#F7F2E6] dark:bg-[#242E2B] px-2.5 py-1.5 text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] hover:bg-[#EFE7D6] dark:hover:bg-[#2E3A36] cursor-pointer"
                        >
                          <Building2 className="h-3.5 w-3.5 text-[#286D67] dark:text-[#65CFC6]" aria-hidden="true" />
                          <span>{t('accounts.addAssignment')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleToggleUserRole(acc)}
                        className="cs-comic-btn-sm inline-flex items-center gap-1 rounded-xl border border-[#CFC2A8] dark:border-[#3E4D48] bg-[#F7F2E6] dark:bg-[#242E2B] px-2.5 py-1.5 text-xs font-semibold text-[#303D3A] dark:text-[#F4EFE3] hover:bg-[#EFE7D6] dark:hover:bg-[#2E3A36] cursor-pointer"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-[#7952A6]" aria-hidden="true" />
                        <span>
                          {acc.role === 'citizen'
                            ? t('accounts.promoteToAuthority')
                            : t('accounts.demoteToCitizen')}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleUserActive(acc)}
                        className={`cs-comic-btn-sm inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          acc.is_active
                            ? 'border-[#E88D75] bg-[#FBE4DF]/70 text-[#963626] hover:bg-[#FBE4DF] dark:border-[#8C4537] dark:bg-[#40211D] dark:text-[#F2A694]'
                            : 'border-[#9CD0B4] bg-[#DCEFE4]/70 text-[#1D5C48] hover:bg-[#DCEFE4] dark:border-[#286D67] dark:bg-[#19382E] dark:text-[#65CFC6]'
                        }`}
                      >
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{acc.is_active ? t('common.deactivate') : t('common.activate')}</span>
                      </button>
                    </div>
                  </div>

                  {activeTab === 'authorities' && (
                    <div className="pt-2 border-t border-[#EFE7D6] dark:border-[#2C3834]">
                      {userAssigns.length === 0 ? (
                        <span className="text-xs text-[#6E7D78] dark:text-[#97A6A0]">
                          {t('accounts.noAssignments')}
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {userAssigns.map((assign) => {
                            const dept = deptsById.get(assign.department_id);
                            const city = assign.city_id ? citiesById.get(assign.city_id) : null;
                            return (
                              <div
                                key={assign.id}
                                className={`inline-flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs ${
                                  assign.is_active
                                    ? 'border-[#9CD0B4] bg-[#DCEFE4]/70 text-[#1D5C48] dark:border-[#286D67] dark:bg-[#19382E] dark:text-[#65CFC6]'
                                    : 'border-[#E2D9C5] bg-[#EFE7D6] text-[#6E7D78] dark:border-[#2C3834] dark:bg-[#242E2B] dark:text-[#97A6A0]'
                                }`}
                              >
                                <span className="font-bold">
                                  {dept ? getLocalizedName(dept, lang) : assign.department_id}
                                </span>
                                <span className="text-[11px] opacity-85">
                                  ({city ? getLocalizedName(city, lang) : t('accounts.allCitiesOption')})
                                </span>
                                <span className="text-[10px] font-medium opacity-80">
                                  {[
                                    assign.can_verify ? t('accounts.permVerify') : null,
                                    assign.can_assign ? t('accounts.permAssign') : null,
                                    assign.can_resolve ? t('accounts.permResolve') : null,
                                    assign.can_reject ? t('accounts.permReject') : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleAssignmentActive(assign)}
                                  className="ml-1 underline text-[11px] font-semibold cursor-pointer"
                                >
                                  {assign.is_active ? t('common.deactivate') : t('common.activate')}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : auditLogs.length === 0 ? (
        <EmptyState title={t('accounts.noAuditLogs')} />
      ) : (
        <div className="rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#FFFDF8] dark:bg-[#1B2321] divide-y divide-[#EFE7D6] dark:divide-[#26312E]">
          {auditLogs.map((log) => (
            <div key={log.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-mono-num font-bold text-[#303D3A] dark:text-[#F4EFE3]">
                  {log.action}
                </span>
                <span className="mx-1.5 text-[#6E7D78]">•</span>
                <span className="text-[#52615D] dark:text-[#CBD4CE]">
                  {log.target_type} {log.target_id ? `#${log.target_id.slice(0, 8)}` : ''}
                </span>
              </div>
              <div className="text-[#6E7D78] dark:text-[#97A6A0]">
                {log.actor_role} • {formatDateTime(log.created_at, lang)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
