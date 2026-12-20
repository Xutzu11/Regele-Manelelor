import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Crown,
  Database,
  Disc3,
  Flag,
  LayoutDashboard,
  Lock,
  LogOut,
  Music,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  AdminCatalogAlbumStat,
  AdminCatalogResponse,
  AdminOverviewResponse,
  ProblemReportRecord,
  ReportCategory,
  ReportStatus,
} from '@regele/shared';

type AdminTab = 'overview' | 'reports' | 'catalog' | 'live';
type CatalogGroupFilter = 'all' | 'general_themes' | 'era' | 'artist';

const CATEGORY_LABELS: Record<ReportCategory, { label: string; color: string }> = {
  not_manea: {
    label: 'Nu e manea',
    color: 'border-rose-400/45 bg-rose-950/60 text-rose-200',
  },
  audio_broken: {
    label: 'Audio defect',
    color: 'border-amber-400/45 bg-amber-950/60 text-amber-200',
  },
  wrong_title_or_match: {
    label: 'Titlu / răspuns',
    color: 'border-purple-400/45 bg-purple-950/60 text-purple-200',
  },
  ui_or_connection: {
    label: 'Bug / conexiune',
    color: 'border-sky-400/45 bg-sky-950/60 text-sky-200',
  },
  suggestion: {
    label: 'Sugestie',
    color: 'border-emerald-400/45 bg-emerald-950/60 text-emerald-200',
  },
  other_bug: {
    label: 'Altele',
    color: 'border-white/20 bg-white/10 text-[#E6D5A9]',
  },
};

const SCREEN_LABELS: Record<string, string> = {
  home: 'Acasă',
  lobby: 'Lobby',
  playing: 'În timpul piesei',
  reveal: 'După piesă (Reveal)',
  podium: 'Podium',
  daily: 'Maneaua Zilei',
};

function formatRoTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('ro-RO', {
      timeZone: 'Europe/Bucharest',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString('ro-RO');
  }
}

export function AdminPanel() {
  const [authChecked, setAuthChecked] = useState(false);
  const [adminUser, setAdminUser] = useState<{ id: number; username: string; role: string } | null>(
    null
  );

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [catalogData, setCatalogData] = useState<AdminCatalogResponse | null>(null);
  const [catalogGroup, setCatalogGroup] = useState<CatalogGroupFilter>('all');
  const [reports, setReports] = useState<ProblemReportRecord[]>([]);
  const [reportCounts, setReportCounts] = useState({ open: 0, resolved: 0, total: 0 });
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'all'>('open');
  const [categoryFilter, setCategoryFilter] = useState<ReportCategory | 'all'>('all');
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
      setAdminUser(data.admin);
    }
  }, []);

  const loadReports = useCallback(
    async (status = statusFilter, category = categoryFilter) => {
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
    [statusFilter, categoryFilter]
  );

  const loadCatalog = useCallback(async () => {
    const resp = await fetch('/api/admin/catalog', { credentials: 'include' });
    if (resp.status === 401) {
      setAdminUser(null);
      return;
    }
    if (resp.ok) {
      const data = (await resp.json()) as AdminCatalogResponse;
      setCatalogData(data);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoadingData(true);
    try {
      await Promise.all([loadOverview(), loadReports(), loadCatalog()]);
    } finally {
      setLoadingData(false);
    }
  }, [loadOverview, loadReports, loadCatalog]);

  // Check existing cookie session on mount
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

  // Load dashboard data once authenticated
  useEffect(() => {
    if (!adminUser) return;
    void refreshAll();
  }, [adminUser, refreshAll]);

  // Reload reports when filters change
  useEffect(() => {
    if (!adminUser) return;
    void loadReports(statusFilter, categoryFilter);
  }, [adminUser, statusFilter, categoryFilter, loadReports]);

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
        ok?: boolean;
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
      if (resp.ok) {
        await Promise.all([loadReports(), loadOverview()]);
      }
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
      if (resp.ok) {
        await Promise.all([loadReports(), loadOverview()]);
      }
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

  // ---- Login Gate ----
  if (!adminUser) {
    return (
      <div className="bg-royal-velvet flex min-h-[100dvh] flex-col items-center justify-center px-4 py-8">
        <div className="card-royal-glow w-full max-w-sm rounded-3xl p-6">
          <div className="mb-5 flex flex-col items-center text-center">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#F5C542]/45 bg-[#F5C542]/15 text-[#FCE38A]">
              <Shield className="h-6 w-6" />
            </span>
            <h1 className="font-royal text-lg font-black tracking-[0.18em] text-gold-24k">
              ADMIN PANEL
            </h1>
            <p className="mt-1 text-xs text-[#C8B998]/70">Regele Manelelor · Acces restricționat</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#C8B998]/80">
                Utilizator
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                required
                className="w-full rounded-xl border border-[#F5C542]/25 bg-black/50 px-3.5 py-2.5 text-sm font-semibold text-[#FBF7EE] focus:border-[#F5C542] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#C8B998]/80">
                Parolă
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                className="w-full rounded-xl border border-[#F5C542]/25 bg-black/50 px-3.5 py-2.5 text-sm font-semibold text-[#FBF7EE] focus:border-[#F5C542] focus:outline-none"
              />
            </div>

            {loginError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-center text-xs font-semibold text-rose-200">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading || !username.trim() || !password}
              className="btn-gold-24k mt-1 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-extrabold uppercase tracking-widest disabled:opacity-50"
            >
              <Lock className="h-3.5 w-3.5" />
              {loginLoading ? 'Se verifică...' : 'Autentificare'}
            </button>
          </form>

          <div className="mt-4 text-center">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8B998]/65 hover:text-[#FCE38A]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Înapoi la joc
            </a>
          </div>
        </div>
      </div>
    );
  }

  // ---- Authenticated Admin Dashboard ----
  return (
    <div className="bg-royal-velvet min-h-[100dvh] w-full px-4 pt-safe-5 pb-safe-5 text-[#FBF7EE]">
      <div className="mx-auto max-w-4xl space-y-4">
        {/* Top Bar */}
        <header className="card-royal-glow flex flex-wrap items-center justify-between gap-3 rounded-3xl px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#F5C542]/45 bg-[#F5C542]/15 text-[#FCE38A]">
              <Crown className="h-5 w-5" />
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

        {/* Section Navigation */}
        <nav className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-[#F5C542]/18 bg-black/40 p-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition-all ${
              activeTab === 'overview'
                ? 'border border-[#F5C542]/45 bg-[#F5C542]/20 text-[#FCE38A]'
                : 'text-[#C8B998]/70 hover:text-white'
            }`}
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            Sumar
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition-all ${
              activeTab === 'reports'
                ? 'border border-[#F5C542]/45 bg-[#F5C542]/20 text-[#FCE38A]'
                : 'text-[#C8B998]/70 hover:text-white'
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            Probleme
            {reportCounts.open > 0 && (
              <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-black leading-none text-white">
                {reportCounts.open}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition-all ${
              activeTab === 'catalog'
                ? 'border border-[#F5C542]/45 bg-[#F5C542]/20 text-[#FCE38A]'
                : 'text-[#C8B998]/70 hover:text-white'
            }`}
          >
            <Disc3 className="h-3.5 w-3.5" />
            Catalog
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold transition-all ${
              activeTab === 'live'
                ? 'border border-[#F5C542]/45 bg-[#F5C542]/20 text-[#FCE38A]'
                : 'text-[#C8B998]/70 hover:text-white'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            Live & Zilnică
          </button>
        </nav>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="card-royal-glow rounded-2xl p-4">
                <div className="flex items-center justify-between text-[#C8B998]/75">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Deschise</span>
                  <AlertTriangle className="h-4 w-4 text-rose-400" />
                </div>
                <div className="mt-1.5 text-2xl font-black text-rose-300">
                  {reportCounts.open}
                </div>
                <div className="text-[11px] text-[#C8B998]/60">
                  {reportCounts.resolved} rezolvate
                </div>
              </div>

              <div className="card-royal-glow rounded-2xl p-4">
                <div className="flex items-center justify-between text-[#C8B998]/75">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Online acum</span>
                  <Users className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="mt-1.5 text-2xl font-black text-emerald-300">
                  {overview?.live.connectedPlayers ?? 0}
                </div>
                <div className="text-[11px] text-[#C8B998]/60">
                  {overview?.live.activeRooms ?? 0} camere active
                </div>
              </div>

              <div className="card-royal-glow rounded-2xl p-4">
                <div className="flex items-center justify-between text-[#C8B998]/75">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Zilnică azi</span>
                  <Trophy className="h-4 w-4 text-[#F5C542]" />
                </div>
                <div className="mt-1.5 text-2xl font-black text-[#FCE38A]">
                  {overview?.daily.stats.totalPlayers ?? 0}
                </div>
                <div className="text-[11px] text-[#C8B998]/60">
                  {overview?.daily.stats.guessRatePct ?? 0}% au ghicit
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className="card-royal-glow rounded-2xl p-4 text-left transition-all hover:border-[#F5C542]/60"
              >
                <div className="flex items-center justify-between text-[#C8B998]/75">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Catalog</span>
                  <Music className="h-4 w-4 text-purple-300" />
                </div>
                <div className="mt-1.5 text-2xl font-black text-[#FBF7EE]">
                  {(overview?.catalog.totalSongs ?? 0).toLocaleString('ro-RO')}
                </div>
                <div className="text-[11px] text-[#C8B998]/60">
                  {overview?.catalog.artistPlaylists ?? 0} artiști
                </div>
              </button>
            </div>

            {/* Quick action shortcuts */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('open');
                  setActiveTab('reports');
                }}
                className="card-royal-glow flex items-center justify-between rounded-3xl p-5 text-left transition-all hover:border-[#F5C542]/60 active:scale-[0.99]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/15 text-rose-300">
                    <Flag className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="text-sm font-extrabold text-[#FBF7EE]">Probleme raportate</div>
                    <div className="text-xs text-[#C8B998]/75">
                      {reportCounts.open > 0
                        ? `${reportCounts.open} raportări noi de verificat`
                        : 'Nicio problemă deschisă momentan'}
                    </div>
                  </div>
                </div>
                <span className="rounded-xl border border-rose-400/35 bg-rose-950/50 px-3 py-1 text-xs font-black text-rose-200">
                  {reportCounts.open}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('live')}
                className="card-royal-glow flex items-center justify-between rounded-3xl p-5 text-left transition-all hover:border-[#F5C542]/60 active:scale-[0.99]"
              >
                <div className="flex items-center gap-3.5">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#F5C542]/40 bg-[#F5C542]/15 text-[#FCE38A]">
                    <Trophy className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="text-sm font-extrabold text-[#FBF7EE]">
                      Live & Maneaua Zilei
                    </div>
                    <div className="text-xs text-[#C8B998]/75">
                      {overview?.daily.songTitle
                        ? `${overview.daily.songArtist} — ${overview.daily.songTitle}`
                        : 'Camere active și clasamentul zilei'}
                    </div>
                  </div>
                </div>
                <span className="rounded-xl border border-[#F5C542]/35 bg-[#F5C542]/12 px-3 py-1 text-xs font-black text-[#FCE38A]">
                  Ziua #{overview?.daily.dayNumber ?? '-'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: REPORTED PROBLEMS */}
        {activeTab === 'reports' && (
          <div className="space-y-3">
            {/* Filters */}
            <div className="card-royal-glow flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    ['open', `Deschise (${reportCounts.open})`],
                    ['resolved', `Rezolvate (${reportCounts.resolved})`],
                    ['all', `Toate (${reportCounts.total})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                      statusFilter === key
                        ? 'border border-[#F5C542]/45 bg-[#F5C542]/20 text-[#FCE38A]'
                        : 'border border-white/10 bg-black/35 text-[#C8B998]/75 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as ReportCategory | 'all')}
                className="rounded-xl border border-white/15 bg-black/50 px-3 py-1.5 text-xs font-bold text-[#E6D5A9] focus:border-[#F5C542] focus:outline-none"
              >
                <option value="all">Toate categoriile</option>
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            {reports.length === 0 ? (
              <div className="card-royal-glow flex flex-col items-center justify-center rounded-3xl py-12 text-center">
                <CheckCircle2 className="mb-2 h-8 w-8 text-emerald-400/75" />
                <p className="text-sm font-bold text-[#FBF7EE]">Nicio problemă în filtrul curent</p>
                <p className="mt-0.5 text-xs text-[#C8B998]/65">Totul arată curat.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {reports.map((rep) => {
                  const catInfo = CATEGORY_LABELS[rep.category] ?? CATEGORY_LABELS.other_bug;
                  const isBusy = actionBusyId === rep.id;
                  return (
                    <div
                      key={rep.id}
                      className={`card-royal-glow rounded-2xl p-4 transition-opacity ${
                        rep.status === 'resolved' ? 'opacity-70' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-black text-[#C8B998]/55">
                            #{rep.id}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${catInfo.color}`}
                          >
                            {catInfo.label}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              rep.status === 'open'
                                ? 'border-rose-400/40 bg-rose-950/40 text-rose-200'
                                : 'border-emerald-400/40 bg-emerald-950/40 text-emerald-200'
                            }`}
                          >
                            {rep.status === 'open' ? 'Deschis' : 'Rezolvat'}
                          </span>
                          <span className="text-[11px] font-semibold text-[#C8B998]/65">
                            · {SCREEN_LABELS[rep.contextScreen] || rep.contextScreen}
                            {rep.roomCode ? ` (${rep.roomCode})` : ''}
                          </span>
                        </div>

                        <span className="text-[11px] font-semibold text-[#C8B998]/60">
                          {formatRoTime(rep.createdAt)}
                        </span>
                      </div>

                      {/* Song info if attached */}
                      {(rep.songTitle || rep.songId) && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-[#F5C542]/20 bg-black/40 px-3 py-2 text-xs">
                          <Music className="h-3.5 w-3.5 shrink-0 text-[#F5C542]" />
                          <span className="font-bold text-[#FCE38A]">
                            {rep.songArtist ? `${rep.songArtist} — ` : ''}
                            {rep.songTitle || 'Piesă necunoscută'}
                          </span>
                          {rep.songId && (
                            <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[#C8B998]">
                              song_id: {rep.songId}
                            </span>
                          )}
                        </div>
                      )}

                      {rep.details && (
                        <p className="mt-2 rounded-xl border border-white/8 bg-black/30 px-3 py-2 text-xs text-[#FBF7EE]/90">
                          {rep.details}
                        </p>
                      )}

                      {/* Footer: meta + actions */}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[11px] text-[#C8B998]/65">
                          {rep.reporterName ? `De la: ${rep.reporterName}` : 'Anonim'}
                          {rep.resolvedBy && rep.resolvedAt
                            ? ` · Rezolvat de ${rep.resolvedBy} (${formatRoTime(rep.resolvedAt)})`
                            : ''}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleResolve(rep)}
                            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all active:scale-95 disabled:opacity-50 ${
                              rep.status === 'open'
                                ? 'border-emerald-400/45 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/70'
                                : 'border-amber-400/35 bg-amber-950/45 text-amber-200 hover:bg-amber-900/60'
                            }`}
                          >
                            {rep.status === 'open' ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Rezolvat
                              </>
                            ) : (
                              <>
                                <RotateCcw className="h-3.5 w-3.5" />
                                Redeschide
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteReport(rep.id)}
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all active:scale-95 disabled:opacity-50 ${
                              confirmDeleteId === rep.id
                                ? 'border-rose-400 bg-rose-600 text-white'
                                : 'border-white/12 bg-black/40 text-[#C8B998]/75 hover:border-rose-400/45 hover:text-rose-200'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {confirmDeleteId === rep.id ? 'Sigur?' : ''}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CATALOG BREAKDOWN (Hituri / Mediu / Total per Album & Artist) */}
        {activeTab === 'catalog' && catalogData && (
          <div className="space-y-4">
            {/* Group Filter Strip */}
            <div className="card-royal-glow flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['all', 'Toate'],
                    ['general_themes', 'General & Tematice'],
                    ['era', 'Epoci'],
                    ['artist', `Artiști (${catalogData.albums.filter((a) => a.category === 'artist').length})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCatalogGroup(key)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                      catalogGroup === key
                        ? 'border border-[#F5C542]/45 bg-[#F5C542]/20 text-[#FCE38A]'
                        : 'border border-white/10 bg-black/35 text-[#C8B998]/75 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-semibold text-[#C8B998]/70">
                Hituri: 20% (min 30, max 1.000) · Mediu: 40% (min 45, max 2.500)
              </span>
            </div>

            {(() => {
              const generalThemes = catalogData.albums.filter(
                (a) => a.category === 'all' || a.category === 'mood' || a.category === 'curated'
              );
              const eras = catalogData.albums.filter((a) => a.category === 'era');
              const artists = catalogData.albums
                .filter((a) => a.category === 'artist')
                .sort((a, b) => b.totalCount - a.totalCount);

              const sections: Array<{ key: CatalogGroupFilter; title: string; items: AdminCatalogAlbumStat[] }> = [
                { key: 'general_themes', title: 'General & Tematice', items: generalThemes },
                { key: 'era', title: 'Epoci', items: eras },
                { key: 'artist', title: `Artiști (${artists.length})`, items: artists },
              ];

              return sections
                .filter((sec) => catalogGroup === 'all' || catalogGroup === sec.key)
                .map((sec) => (
                  <div key={sec.key} className="card-royal-glow overflow-hidden rounded-3xl">
                    <div className="flex items-center justify-between border-b border-white/10 bg-black/35 px-4 py-3">
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#FCE38A]">
                        {sec.title}
                      </h2>
                      <span className="text-[11px] font-semibold text-[#C8B998]/65">
                        {sec.items.length} intrări
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/8 bg-black/20 text-[10px] font-extrabold uppercase tracking-wider text-[#C8B998]/70">
                            <th className="px-4 py-2.5">Album / Artist</th>
                            <th className="px-3 py-2.5 text-right text-[#FCE38A]">Hituri</th>
                            <th className="px-3 py-2.5 text-right text-purple-200">Mediu</th>
                            <th className="px-4 py-2.5 text-right text-[#FBF7EE]">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/6">
                          {sec.items.map((item) => (
                            <tr
                              key={item.slug}
                              className={`transition-colors hover:bg-white/[0.03] ${
                                item.slug === 'toate-piesele' ? 'bg-[#F5C542]/[0.06]' : ''
                              }`}
                            >
                              <td className="px-4 py-2.5 font-bold text-[#FBF7EE]">
                                {item.name}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-bold text-[#FCE38A] tabular-nums">
                                {item.hitsCount.toLocaleString('ro-RO')}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-semibold text-purple-200/90 tabular-nums">
                                {item.mediumCount.toLocaleString('ro-RO')}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-extrabold text-[#FBF7EE] tabular-nums">
                                {item.totalCount.toLocaleString('ro-RO')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ));
            })()}
          </div>
        )}

        {/* TAB 4: LIVE ROOMS & MANEAUA ZILEI */}
        {activeTab === 'live' && overview && (
          <div className="space-y-4">
            {/* Maneaua Zilei Today */}
            <div className="card-royal-glow rounded-3xl p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="h-4.5 w-4.5 text-[#F5C542]" />
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#FCE38A]">
                    Maneaua Zilei · Ziua #{overview.daily.dayNumber} ({overview.daily.dateKey})
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/40 px-2.5 py-0.5 text-[11px] text-[#C8B998]">
                  <Database className="h-3 w-3 text-[#F5C542]" />
                  {overview.storageBackend}
                </span>
              </div>

              <div className="mb-3 rounded-2xl border border-[#F5C542]/25 bg-black/40 px-4 py-3">
                <div className="text-sm font-extrabold text-[#FBF7EE]">
                  {overview.daily.songArtist} — {overview.daily.songTitle}
                </div>
                <div className="mt-1 text-xs text-[#C8B998]/80">
                  {overview.daily.stats.totalPlayers} jucători · {overview.daily.stats.guessedCount}{' '}
                  au ghicit ({overview.daily.stats.guessRatePct}%)
                  {overview.daily.stats.avgTimeMs
                    ? ` · Medie ${(overview.daily.stats.avgTimeMs / 1000).toFixed(1)}s`
                    : ''}
                </div>
              </div>

              {overview.daily.top5.length > 0 && (
                <div className="space-y-1.5">
                  {overview.daily.top5.map((entry) => (
                    <div
                      key={`${entry.rank}-${entry.playerName}`}
                      className="flex items-center justify-between rounded-xl border border-white/8 bg-black/30 px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-[#FBF7EE]">
                        #{entry.rank} {entry.playerName}
                      </span>
                      <span className="font-mono font-bold text-[#FCE38A]">
                        {(entry.timeMs / 1000).toFixed(2)}s
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Active Multiplayer Rooms */}
            <div className="card-royal-glow rounded-3xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-4.5 w-4.5 text-emerald-400" />
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#FBF7EE]">
                    Camere Multiplayer Live ({overview.live.activeRooms})
                  </h2>
                </div>
                <span className="text-xs font-semibold text-emerald-300">
                  {overview.live.connectedPlayers} jucători conectați
                </span>
              </div>

              {overview.live.rooms.length === 0 ? (
                <p className="text-xs text-[#C8B998]/70">Nicio cameră activă în acest moment.</p>
              ) : (
                <div className="space-y-2">
                  {overview.live.rooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-royal rounded-lg border border-[#F5C542]/40 bg-[#F5C542]/15 px-2.5 py-1 text-xs font-black tracking-widest text-[#FCE38A]">
                          {r.code}
                        </span>
                        <span className="font-bold uppercase text-[#E6D5A9]">{r.phase}</span>
                        {r.currentRound > 0 && (
                          <span className="text-[#C8B998]/75">
                            Runda {r.currentRound}/{r.roundsCount}
                          </span>
                        )}
                      </div>
                      <div className="text-[#C8B998]">
                        {r.connectedCount}/{r.playerCount} jucători · {r.difficulty}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
