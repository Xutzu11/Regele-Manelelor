import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Disc3,
  Flag,
  Gamepad2,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Shield,
  Trophy,
} from 'lucide-react';
import type {
  AdminCatalogResponse,
  AdminDailyDetailsResponse,
  AdminGamesStatsResponse,
  AdminOverviewResponse,
  ProblemReportRecord,
  ReportCategory,
  ReportStatus,
} from '@regele/shared';
import { AdminLoginView } from './admin/AdminLoginView.js';
import { AdminOverviewTab } from './admin/AdminOverviewTab.js';
import { AdminReportsTab } from './admin/AdminReportsTab.js';
import { AdminCatalogTab, type CatalogGroupFilter } from './admin/AdminCatalogTab.js';
import { AdminDailyTab } from './admin/AdminDailyTab.js';
import { AdminGamesTab } from './admin/AdminGamesTab.js';

type AdminTab = 'overview' | 'daily' | 'games' | 'reports' | 'catalog';

export function AdminPanel() {
  const [authChecked, setAuthChecked] = useState(false);
  const [adminUser, setAdminUser] = useState<{ id: number; username: string; role: string } | null>(
    null
  );

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [dailyDetails, setDailyDetails] = useState<AdminDailyDetailsResponse | null>(null);
  const selectedDailyDateRef = useRef<string | null>(null);
  const dailyReqIdRef = useRef(0);
  const [dailyLoading, setDailyLoading] = useState(false);
  const [gamesStats, setGamesStats] = useState<AdminGamesStatsResponse | null>(null);
  const [catalogData, setCatalogData] = useState<AdminCatalogResponse | null>(null);
  const [catalogGroup, setCatalogGroup] = useState<CatalogGroupFilter>('all');
  const [reports, setReports] = useState<ProblemReportRecord[]>([]);
  const [reportCounts, setReportCounts] = useState({ open: 0, resolved: 0, total: 0 });
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'all'>('open');
  const [categoryFilter, setCategoryFilter] = useState<ReportCategory | 'all'>('all');
  const statusFilterRef = useRef<ReportStatus | 'all'>('open');
  statusFilterRef.current = statusFilter;
  const categoryFilterRef = useRef<ReportCategory | 'all'>('all');
  categoryFilterRef.current = categoryFilter;
  const [loadingData, setLoadingData] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const loadOverview = useCallback(async () => {
    const resp = await fetch('/api/admin/overview', { credentials: 'include' });
    if (resp.status === 401) {
      setAdminUser(null);
      return;
    }
    if (resp.ok) {
      const data = (await resp.json()) as AdminOverviewResponse;
      setOverview(data);
      setReportCounts(data.reports);
    }
  }, []);

  const loadReports = useCallback(
    async (
      status: ReportStatus | 'all' = statusFilterRef.current,
      category: ReportCategory | 'all' = categoryFilterRef.current
    ) => {
      const params = new URLSearchParams();
      if (status !== 'all') params.set('status', status);
      if (category !== 'all') params.set('category', category);
      const resp = await fetch(`/api/admin/reports?${params.toString()}`, {
        credentials: 'include',
      });
      if (resp.status === 401) {
        setAdminUser(null);
        return;
      }
      if (resp.ok) {
        const data = (await resp.json()) as {
          reports: ProblemReportRecord[];
          counts: { open: number; resolved: number; total: number };
        };
        setReports(data.reports);
        setReportCounts(data.counts);
      }
    },
    []
  );

  const loadCatalog = useCallback(async () => {
    const resp = await fetch('/api/admin/catalog', { credentials: 'include' });
    if (resp.status === 401) {
      setAdminUser(null);
      return;
    }
    if (resp.ok) {
      setCatalogData((await resp.json()) as AdminCatalogResponse);
    }
  }, []);

  const loadDailyDetails = useCallback(async (dateKey?: string | null) => {
    if (dateKey !== undefined) {
      selectedDailyDateRef.current = dateKey;
    }
    const targetDate = dateKey !== undefined ? dateKey : selectedDailyDateRef.current;
    const reqId = ++dailyReqIdRef.current;
    setDailyLoading(true);
    try {
      const qs = targetDate ? `?date=${encodeURIComponent(targetDate)}` : '';
      const resp = await fetch(`/api/admin/daily${qs}`, { credentials: 'include' });
      if (reqId !== dailyReqIdRef.current) return;
      if (resp.status === 401) {
        setAdminUser(null);
        return;
      }
      if (resp.ok) {
        const data = (await resp.json()) as AdminDailyDetailsResponse;
        if (reqId !== dailyReqIdRef.current) return;
        setDailyDetails(data);
        selectedDailyDateRef.current = data.dateKey;
      }
    } finally {
      if (reqId === dailyReqIdRef.current) {
        setDailyLoading(false);
      }
    }
  }, []);

  const loadGamesStats = useCallback(async () => {
    const resp = await fetch('/api/admin/games?limit=50', { credentials: 'include' });
    if (resp.status === 401) {
      setAdminUser(null);
      return;
    }
    if (resp.ok) {
      setGamesStats((await resp.json()) as AdminGamesStatsResponse);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoadingData(true);
    try {
      await Promise.all([
        loadOverview(),
        loadReports(statusFilterRef.current, categoryFilterRef.current),
        loadCatalog(),
        loadDailyDetails(selectedDailyDateRef.current),
        loadGamesStats(),
      ]);
    } finally {
      setLoadingData(false);
    }
  }, [loadOverview, loadReports, loadCatalog, loadDailyDetails, loadGamesStats]);

  useEffect(() => {
    fetch('/api/admin/me', { credentials: 'include' })
      .then(async (r) => {
        if (r.ok) {
          const data = (await r.json()) as {
            authenticated: boolean;
            admin: { id: number; username: string; role: string };
          };
          if (data.authenticated) setAdminUser(data.admin);
        }
      })
      .catch(() => {})
      .finally(() => setAuthChecked(true));
  }, []);

  const adminUserId = adminUser?.id ?? null;

  useEffect(() => {
    if (!adminUserId) return;
    void refreshAll();
  }, [adminUserId, refreshAll]);

  const didMountFiltersRef = useRef(false);
  useEffect(() => {
    if (!adminUserId) {
      didMountFiltersRef.current = false;
      return;
    }
    if (!didMountFiltersRef.current) {
      didMountFiltersRef.current = true;
      return;
    }
    void loadReports(statusFilter, categoryFilter);
  }, [adminUserId, statusFilter, categoryFilter, loadReports]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError(null);
    try {
      const resp = await fetch('/api/admin/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        admin?: { id: number; username: string; role: string };
        error?: string;
      };
      if (!resp.ok || !data.admin) {
        setLoginError(data.error || 'Autentificare eșuată.');
        return;
      }
      setPassword('');
      setAdminUser(data.admin);
    } catch {
      setLoginError('Eroare de conexiune la server.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    setAdminUser(null);
    setOverview(null);
    setDailyDetails(null);
    setGamesStats(null);
    setReports([]);
  };

  const handleToggleResolve = async (report: ProblemReportRecord) => {
    setActionBusyId(report.id);
    const nextStatus: ReportStatus = report.status === 'open' ? 'resolved' : 'open';
    try {
      const resp = await fetch(`/api/admin/reports/${report.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (resp.ok) await Promise.all([loadReports(), loadOverview()]);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteReport = async (id: number) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setActionBusyId(id);
    setConfirmDeleteId(null);
    try {
      const resp = await fetch(`/api/admin/reports/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (resp.ok) await Promise.all([loadReports(), loadOverview()]);
    } finally {
      setActionBusyId(null);
    }
  };

  if (!authChecked) {
    return (
      <div className="bg-royal-velvet flex min-h-[100dvh] items-center justify-center px-4">
        <div className="flex items-center gap-2 text-xs font-bold text-[#E6D5A9]/75">
          <RefreshCw className="h-4 w-4 animate-spin text-[#F5C542]" />
          Se verifică sesiunea...
        </div>
      </div>
    );
  }

  if (!adminUser) {
    return (
      <AdminLoginView
        username={username}
        password={password}
        loading={loginLoading}
        error={loginError}
        onUsernameChange={setUsername}
        onPasswordChange={setPassword}
        onSubmit={handleLogin}
      />
    );
  }

  return (
    <div className="bg-royal-velvet min-h-[100dvh] w-full px-4 pt-safe-5 pb-safe-5 text-[#FBF7EE]">
      <div className="mx-auto max-w-4xl space-y-4">
        <header className="card-royal-glow flex flex-wrap items-center justify-between gap-3 rounded-3xl px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#F5C542]/45 bg-[#F5C542]/15 text-[#FCE38A]">
              <Shield className="h-5 w-5" />
            </span>
            <div>
              <h1 className="font-royal text-sm sm:text-base font-black tracking-[0.16em] text-gold-24k">
                ADMIN PANEL
              </h1>
              <p className="text-[11px] font-semibold text-[#C8B998]/75">
                Logat ca <span className="text-[#FCE38A]">{adminUser.username}</span>
                {overview ? ` · ${overview.storageBackend}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-xs font-bold text-[#E6D5A9] transition-colors hover:border-[#F5C542]/45 hover:text-[#FCE38A]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <a
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-xs font-bold text-[#E6D5A9] transition-colors hover:border-[#F5C542]/45 hover:text-[#FCE38A]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Joc
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-950/45 px-3 py-2 text-xs font-bold text-rose-200 transition-colors hover:bg-rose-900/60"
            >
              <LogOut className="h-3.5 w-3.5" />
              Ieșire
            </button>
          </div>
        </header>

        <nav className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-2xl border border-[#F5C542]/18 bg-black/40 p-1.5">
          {(
            [
              ['overview', 'Sumar', LayoutDashboard],
              ['daily', 'Zilnică', Trophy],
              ['games', 'Jocuri', Gamepad2],
              ['reports', 'Probleme', Flag],
              ['catalog', 'Catalog', Disc3],
            ] as const
          ).map(([tab, label, Icon]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition-all ${
                activeTab === tab
                  ? 'border border-[#F5C542]/45 bg-[#F5C542]/20 text-[#FCE38A]'
                  : 'text-[#C8B998]/70 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {tab === 'reports' && reportCounts.open > 0 && (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-black leading-none text-white">
                  {reportCounts.open}
                </span>
              )}
            </button>
          ))}
        </nav>

        {activeTab === 'overview' && (
          <AdminOverviewTab
            overview={overview}
            reportCounts={reportCounts}
            onOpenReports={() => {
              setStatusFilter('open');
              setActiveTab('reports');
            }}
            onOpenCatalog={() => setActiveTab('catalog')}
            onOpenDaily={() => setActiveTab('daily')}
            onOpenGames={() => setActiveTab('games')}
          />
        )}

        {activeTab === 'daily' && (
          <AdminDailyTab
            data={dailyDetails}
            loading={dailyLoading}
            onSelectDate={(dateKey) => void loadDailyDetails(dateKey)}
          />
        )}

        {activeTab === 'games' && (
          <AdminGamesTab
            stats={gamesStats}
            liveRooms={overview?.live.rooms ?? []}
            connectedPlayers={overview?.live.connectedPlayers ?? 0}
            loading={loadingData}
          />
        )}

        {activeTab === 'reports' && (
          <AdminReportsTab
            reports={reports}
            reportCounts={reportCounts}
            statusFilter={statusFilter}
            categoryFilter={categoryFilter}
            actionBusyId={actionBusyId}
            confirmDeleteId={confirmDeleteId}
            onStatusFilterChange={setStatusFilter}
            onCategoryFilterChange={setCategoryFilter}
            onToggleResolve={(rep) => void handleToggleResolve(rep)}
            onDeleteReport={(id) => void handleDeleteReport(id)}
          />
        )}

        {activeTab === 'catalog' && catalogData && (
          <AdminCatalogTab
            catalogData={catalogData}
            catalogGroup={catalogGroup}
            onCatalogGroupChange={setCatalogGroup}
          />
        )}
      </div>
    </div>
  );
}
