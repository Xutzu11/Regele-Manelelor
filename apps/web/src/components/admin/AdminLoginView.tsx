import { ArrowLeft, Lock, Shield } from 'lucide-react';

interface AdminLoginViewProps {
  username: string;
  password: string;
  loading: boolean;
  error: string | null;
  onUsernameChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function AdminLoginView({
  username,
  password,
  loading,
  error,
  onUsernameChange,
  onPasswordChange,
  onSubmit,
}: AdminLoginViewProps) {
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

        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#C8B998]/80">
              Utilizator
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => onUsernameChange(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              required
              className="w-full rounded-xl border border-[#F5C542]/25 bg-black/50 px-3.5 py-2.5 text-base sm:text-sm font-semibold text-[#FBF7EE] focus:border-[#F5C542] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#C8B998]/80">
              Parolă
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => onPasswordChange(e.target.value)}
              autoComplete="current-password"
              required
              className="w-full rounded-xl border border-[#F5C542]/25 bg-black/50 px-3.5 py-2.5 text-base sm:text-sm font-semibold text-[#FBF7EE] focus:border-[#F5C542] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-center text-xs font-semibold text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !username.trim() || !password}
            className="btn-gold-24k mt-1 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-extrabold uppercase tracking-widest disabled:opacity-50"
          >
            <Lock className="h-3.5 w-3.5" />
            {loading ? 'Se verifică...' : 'Autentificare'}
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
