import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Calendar,
  Coins,
  Crosshair,
  Crown,
  Dices,
  Disc3,
  Eye,
  Flame,
  Gamepad2,
  Handshake,
  Headphones,
  Lightbulb,
  ListChecks,
  ListMusic,
  Lock,
  Megaphone,
  Mic,
  Music,
  PartyPopper,
  Quote,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Star,
  Swords,
  Trophy,
  VenetianMask,
  Volume2,
  Wine,
  WineOff,
  X,
  Zap,
} from 'lucide-react';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

interface RoundGuideItem {
  title: string;
  tag: string;
  desc: string;
  Icon: typeof Music;
  iconBg: string;
  iconColor: string;
}

interface PowerUpGuideItem {
  name: string;
  desc: ReactNode;
  badge?: string;
  Icon: typeof Lock;
  cardClass: string;
  iconColor: string;
}

const MUSICAL_ROUNDS: RoundGuideItem[] = [
  {
    title: 'Ghicește Piesa',
    tag: 'Tastatură',
    desc: 'Scrie titlul melodiei în 25s (încercări multiple). Diacriticele și micile greșeli sunt iertate.',
    Icon: Music,
    iconBg: 'bg-[#F5C542]/18 border-[#F5C542]/40',
    iconColor: 'text-[#FCE38A]',
  },
  {
    title: 'Ghicește Artistul',
    tag: 'Tastatură',
    desc: 'Scrie numele artistului în 25s (încercări multiple, oricare artist dintr-o colaborare este acceptat).',
    Icon: Mic,
    iconBg: 'bg-purple-500/18 border-purple-400/40',
    iconColor: 'text-purple-200',
  },
  {
    title: '4 Variante',
    tag: 'Grilă',
    desc: 'O singură alegere pentru piesă sau artist în 25s. Greșeala penalizează, dar ai și varianta „Nu știu”.',
    Icon: ListChecks,
    iconBg: 'bg-fuchsia-500/18 border-fuchsia-400/40',
    iconColor: 'text-fuchsia-200',
  },
  {
    title: 'Adevărat sau Fals',
    tag: '2 opțiuni',
    desc: 'Alege rapid în 25s dacă afirmația e adevărată sau falsă. „Nu știu” te scapă de penalizare.',
    Icon: Scale,
    iconBg: 'bg-cyan-500/18 border-cyan-400/40',
    iconColor: 'text-cyan-200',
  },
  {
    title: 'Ghicește Anul',
    tag: 'Slider',
    desc: 'Mută slider-ul în 25s cât mai aproape de anul lansării piesei.',
    Icon: Calendar,
    iconBg: 'bg-amber-500/18 border-amber-400/40',
    iconColor: 'text-amber-200',
  },
  {
    title: 'Rundă Fulger',
    tag: '5s',
    desc: 'Ascultă 5s din piesă, apoi ai 10s să alegi rapid din 4 variante.',
    Icon: Zap,
    iconBg: 'bg-orange-500/18 border-orange-400/40',
    iconColor: 'text-orange-200',
  },
  {
    title: 'Continuă Versul',
    tag: 'AI',
    desc: 'Piesa se oprește brusc, ai 15s și o singură încercare să scrii următorul vers, iar AI-ul îți dă scor 0–100%.',
    Icon: Quote,
    iconBg: 'bg-emerald-500/18 border-emerald-400/40',
    iconColor: 'text-emerald-200',
  },
];

const SOCIAL_ROUNDS: RoundGuideItem[] = [
  {
    title: 'Nota Manelei',
    tag: '1–10',
    desc: 'Dă o notă piesei în 15s. Câștigă cel mai aproape de media mesei.',
    Icon: Star,
    iconBg: 'bg-[#F5C542]/18 border-[#F5C542]/40',
    iconColor: 'text-[#FCE38A]',
  },
  {
    title: 'Duelul Manelelor',
    tag: 'A vs B',
    desc: 'Asculți 10s piesa A, apoi 15s piesa B, și votezi preferata. Majoritatea câștigă, în caz de egalitate pierde toată lumea.',
    Icon: Swords,
    iconBg: 'bg-orange-500/18 border-orange-400/40',
    iconColor: 'text-orange-200',
  },
  {
    title: 'Numește o Manea',
    tag: 'Unic',
    desc: 'Scrie în 25s o piesă validă a artistului, diferită de ceilalți. Cei ce scriu aceeași piesă pierd.',
    Icon: Flame,
    iconBg: 'bg-rose-500/18 border-rose-400/40',
    iconColor: 'text-rose-200',
  },
  {
    title: 'Versul / Titlul Fals',
    tag: '2 faze',
    desc: 'Întâi inventează în 25s un vers sau titlu fals credibil, apoi încearcă să ghicești varianta reală (12–20s). Primești un bonus pentru fiecare rival păcălit!',
    Icon: VenetianMask,
    iconBg: 'bg-fuchsia-500/18 border-fuchsia-400/40',
    iconColor: 'text-fuchsia-200',
  },
  {
    title: 'Ruleta Norocului',
    tag: 'Noroc',
    desc: 'Roata alege un norocos care primește un bonus și un ghinionist care este penalizat. Nimic de contestat, doar noroc pur.',
    Icon: Dices,
    iconBg: 'bg-rose-500/18 border-[#F5C542]/45',
    iconColor: 'text-[#FCE38A]',
  },
];

const CLASSIC_POWERUPS: PowerUpGuideItem[] = [
  {
    name: 'Patru Ași',
    desc: 'Îți arată 4 variante de titlu.',
    Icon: ListChecks,
    cardClass: 'border-fuchsia-400/35 bg-fuchsia-950/35',
    iconColor: 'text-fuchsia-300',
  },
  {
    name: 'La Ureche',
    desc: 'Îți dezvăluie câteva litere din titlu.',
    Icon: Lightbulb,
    cardClass: 'border-amber-400/35 bg-amber-950/35',
    iconColor: 'text-amber-300',
  },
];

const SABOTAGE_POWERUPS: PowerUpGuideItem[] = [
  {
    name: 'Sechestru',
    desc: 'Blochează ecranul unui rival 5–10s.',
    Icon: Lock,
    cardClass: 'border-slate-400/40 bg-slate-900/55',
    iconColor: 'text-slate-200',
  },
  {
    name: 'Mahmureală',
    desc: 'Încețoșează ecranul și distorsionează sunetul pentru un rival 10–15s.',
    Icon: Wine,
    cardClass: 'border-purple-400/35 bg-purple-950/35',
    iconColor: 'text-purple-300',
  },
  {
    name: 'Taxă de Rege',
    desc: (
      <>
        <strong className="font-extrabold text-[#FBF7EE]">Nu</strong> mai răspunzi, doar preiei
        rezultatul rivalului (+/-).
      </>
    ),
    badge: 'Secret',
    Icon: Coins,
    cardClass: 'border-[#F5C542]/40 bg-[#F5C542]/12',
    iconColor: 'text-[#F5C542]',
  },
  {
    name: 'Fără Număr!',
    desc: 'Umple ecranul rivalului cu dedicații pe care trebuie să le închidă.',
    Icon: Megaphone,
    cardClass: 'border-rose-400/40 bg-rose-950/35',
    iconColor: 'text-rose-300',
  },
];

const PARTY_POWERUPS: PowerUpGuideItem[] = [
  {
    name: 'Deochi',
    desc: 'Toate gurile primite de la alții se întorc către ei.',
    badge: 'Secret',
    Icon: Eye,
    cardClass: 'border-cyan-400/40 bg-cyan-950/35',
    iconColor: 'text-cyan-300',
  },
  {
    name: 'Frăție',
    desc: 'Alege un partener. Când bei tu, bea și acesta.',
    badge: 'Secret',
    Icon: Handshake,
    cardClass: 'border-amber-400/40 bg-amber-950/35',
    iconColor: 'text-amber-300',
  },
  {
    name: 'Țintă Vie',
    desc: 'Dublează toate gurile unui rival.',
    badge: 'Secret',
    Icon: Crosshair,
    cardClass: 'border-rose-400/40 bg-rose-950/35',
    iconColor: 'text-rose-300',
  },
  {
    name: 'Vot de Naș',
    desc: 'Votul, nota sau păcălirile tale valorează dublu.',
    badge: 'Social · Secret',
    Icon: Scale,
    cardClass: 'border-[#F5C542]/45 bg-[#F5C542]/14',
    iconColor: 'text-[#FCE38A]',
  },
];

function SectionHeading({
  icon,
  title,
  subtitle,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="text-[#F5C542]">{icon}</span>
        <h3 className="font-royal text-sm font-black tracking-[0.14em] text-gold-24k uppercase">
          {title}
        </h3>
      </div>
      {subtitle && (
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#C8B998]/60">
          {subtitle}
        </span>
      )}
    </div>
  );
}

function PowerUpCard({ item }: { item: PowerUpGuideItem }) {
  const { Icon } = item;
  return (
    <div className={`flex flex-col items-start rounded-2xl border p-3 text-left ${item.cardClass}`}>
      <div className="mb-1.5 flex w-full items-center justify-between gap-1.5">
        <Icon className={`h-4.5 w-4.5 shrink-0 ${item.iconColor}`} />
        {item.badge && (
          <span className="rounded-full border border-white/15 bg-black/35 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#E6D5A9]/85">
            {item.badge}
          </span>
        )}
      </div>
      <span className="text-xs sm:text-sm font-extrabold text-[#FBF7EE]">{item.name}</span>
      <span className="mt-0.5 text-[11px] leading-snug text-[#C8B998]">{item.desc}</span>
    </div>
  );
}

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/80 sm:p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ y: 36, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className="card-royal-glow flex h-[100dvh] w-full max-w-lg flex-col overflow-hidden rounded-none sm:h-auto sm:max-h-[90dvh] sm:rounded-3xl"
          >
            {/* Sticky Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[#F5C542]/20 bg-[#140A24]/90 px-4 pb-3 pt-safe-4 sm:px-5 sm:pt-4 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl border border-[#F5C542]/50 bg-gradient-to-br from-[#F5C542]/25 via-[#C98A12]/15 to-[#140A24] text-[#FCE38A]">
                  <BookOpen className="h-4.5 w-4.5" />
                </span>
                <div>
                  <h2 className="font-royal text-base font-black tracking-[0.14em] text-gold-24k">
                    CUM SE JOACĂ
                  </h2>
                  <p className="text-[11px] font-medium text-[#C8B998]/75">
                    Ghid rapid · Regele Manelelor
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Închide ghidul"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-black/35 text-[#C8B998] transition-colors hover:border-[#F5C542]/45 hover:text-white active:scale-95"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div
              data-allow-scroll="true"
              className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5"
            >
              {/* 0. Quick Summary */}
              <div className="rounded-2xl border border-[#F5C542]/25 bg-black/35 p-3.5">
                <p className="text-xs sm:text-[13px] leading-relaxed text-[#E6D5A9]/90">
                  Ascultă manele împreună cu prietenii tăi, răspunde cât mai rapid, încurcă-ți
                  rivalii cu <span className="font-bold text-[#FCE38A]">șmecherii</span> și urcă
                  pe locul #1!
                </p>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    { num: '1', label: 'Creează camera', sub: 'Cod sau QR' },
                    { num: '2', label: 'Alege modul de joc', sub: 'Și playlistul' },
                    { num: '3', label: 'Ghicește rapid', sub: 'Ia coroana' },
                  ].map((step) => (
                    <div
                      key={step.num}
                      className="rounded-xl border border-[#F5C542]/18 bg-[#1A0E2E]/70 px-2.5 py-2 text-center"
                    >
                      <span className="font-royal inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#F5C542]/20 text-[10px] font-black text-[#FCE38A]">
                        {step.num}
                      </span>
                      <div className="mt-1 text-[11px] font-extrabold text-[#FBF7EE]">
                        {step.label}
                      </div>
                      <div className="text-[10px] text-[#C8B998]/70">{step.sub}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 1. Moduri de joc */}
              <section>
                <SectionHeading
                  icon={<Gamepad2 className="h-4 w-4" />}
                  title="Moduri de joc"
                  subtitle="Multiplayer & Solo"
                />

                <div className="space-y-2">
                  {/* Clasic */}
                  <div className="flex items-start gap-3 rounded-2xl border border-[#F5C542]/25 bg-black/35 p-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/45 bg-[#F5C542]/15 text-[#FCE38A]">
                      <Disc3 className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-[#FBF7EE]">Clasic</span>
                        <span className="rounded-full bg-white/8 px-2 py-0.5 text-[10px] font-bold text-[#C8B998]">
                          Max 16
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-snug text-[#C8B998]">
                        Ghicește <span className="font-semibold text-[#FCE38A]">numele piesei</span>{' '}
                        și folosește strategic șmecherii de ajutor sau sabotaj.
                      </p>
                    </div>
                  </div>

                  {/* Suprem */}
                  <div className="flex items-start gap-3 rounded-2xl border border-purple-400/30 bg-purple-950/25 p-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-purple-400/45 bg-purple-500/18 text-purple-200">
                      <Crown className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-[#FBF7EE]">Suprem</span>
                        <span className="rounded-full bg-purple-400/15 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                          Max 16
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-snug text-[#C8B998]">
                        Fiecare rundă e o surpriză: piesă, artist, 4 variante, adevărat/fals, an,
                        fulger sau <span className="font-semibold text-[#FCE38A]">continuă versul</span>.
                      </p>
                    </div>
                  </div>

                  {/* Party */}
                  <div className="rounded-2xl border border-fuchsia-400/30 bg-fuchsia-950/20 p-3">
                    <div className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/45 bg-fuchsia-500/18 text-fuchsia-200">
                        <PartyPopper className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-[#FBF7EE]">Party</span>
                          <span className="rounded-full bg-fuchsia-400/15 px-2 py-0.5 text-[10px] font-bold text-fuchsia-200">
                            Max 8
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-snug text-[#C8B998]">
                          Mix de runde muzicale și sociale. Alege din lobby varianta potrivită:
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-[#F5C542]/30 bg-[#F5C542]/10 px-2.5 py-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#FCE38A]">
                          <Wine className="h-3.5 w-3.5 text-[#F5C542]" />
                          Cu alcool
                        </div>
                        <p className="mt-0.5 text-[10.5px] leading-snug text-[#E6D5A9]/80">
                          Ghicește manelele și opinia grupului, dă guri de băut și umple Paharul
                          Regelui!
                        </p>
                      </div>
                      <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-2.5 py-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-300">
                          <WineOff className="h-3.5 w-3.5 text-emerald-300" />
                          Fără alcool
                        </div>
                        <p className="mt-0.5 text-[10.5px] leading-snug text-[#C8B998]">
                          Aceleași runde de ghicit și sociale, jucate pe puncte și podium.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Maneaua Zilei */}
                  <div className="flex items-start gap-3 rounded-2xl border border-amber-400/25 bg-amber-950/20 p-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
                      <Headphones className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-[#FBF7EE]">Maneaua Zilei</span>
                        <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                          Solo · 1×/zi
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-snug text-[#C8B998]">
                        30 de secunde și încercări multiple să ghicești aceeași piesă zilnică pentru
                        toți. Păstrează seria și intră în Top!
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* 2. Tipuri de runde */}
              <section>
                <SectionHeading
                  icon={<Music className="h-4 w-4" />}
                  title="Tipuri de runde"
                  subtitle="12 provocări"
                />

                {/* Sub-group A: Muzicale */}
                <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#FCE38A]/75">
                  Muzicale · Clasic, Suprem & Party
                </div>
                <div className="mb-3.5 space-y-1.5">
                  {MUSICAL_ROUNDS.map((r) => {
                    const { Icon } = r;
                    return (
                      <div
                        key={r.title}
                        className="flex items-center gap-2.5 rounded-2xl border border-white/8 bg-black/30 px-3 py-2"
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${r.iconBg} ${r.iconColor}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-extrabold text-[#FBF7EE]">{r.title}</span>
                            <span className="rounded-full bg-white/8 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#C8B998]/85">
                              {r.tag}
                            </span>
                          </div>
                          <p className="text-[11px] leading-snug text-[#C8B998]/85">{r.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Sub-group B: Sociale */}
                <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-fuchsia-300/85">
                  Sociale · Exclusiv în Party
                </div>
                <div className="space-y-1.5">
                  {SOCIAL_ROUNDS.map((r) => {
                    const { Icon } = r;
                    return (
                      <div
                        key={r.title}
                        className="flex items-center gap-2.5 rounded-2xl border border-fuchsia-400/18 bg-fuchsia-950/15 px-3 py-2"
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${r.iconBg} ${r.iconColor}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-extrabold text-[#FBF7EE]">{r.title}</span>
                            <span className="rounded-full bg-fuchsia-400/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-fuchsia-200/90">
                              {r.tag}
                            </span>
                          </div>
                          <p className="text-[11px] leading-snug text-[#C8B998]/85">{r.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 3. Șmecherii */}
              <section>
                <SectionHeading
                  icon={<Sparkles className="h-4 w-4" />}
                  title="Șmecherii"
                  subtitle="Max 1 / rundă"
                />

                <p className="mb-3 text-[11.5px] leading-snug text-[#C8B998]/85">
                  Primești <span className="font-bold text-[#FCE38A]">1–6 șmecherii</span> pe meci
                  (în funcție de runde). Sabotajele pe același rival se cumulează, iar cele marcate{' '}
                  <span className="font-bold text-[#FCE38A]">Secret</span> se dezvăluie abia la
                  finalul rundei! Șmecheriile sunt valabile doar pentru runda curentă, efectul lor
                  dispare la următoarea rundă.
                </p>

                {/* Ajutor (Clasic) */}
                <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#FCE38A]/75">
                  Ajutor · Clasic
                </div>
                <div className="mb-3 grid grid-cols-2 gap-2">
                  {CLASSIC_POWERUPS.map((item) => (
                    <PowerUpCard key={item.name} item={item} />
                  ))}
                </div>

                {/* Sabotaj & Risc */}
                <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-purple-300/85">
                  Sabotaj · Clasic, Suprem & Party
                </div>
                <div className="mb-3 grid grid-cols-2 gap-2">
                  {SABOTAGE_POWERUPS.map((item) => (
                    <PowerUpCard key={item.name} item={item} />
                  ))}
                </div>

                {/* Party */}
                <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-cyan-300/85">
                  Speciale · Party
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PARTY_POWERUPS.map((item) => (
                    <PowerUpCard key={item.name} item={item} />
                  ))}
                </div>
              </section>

              {/* 4. Bine de știut */}
              <section>
                <SectionHeading
                  icon={<Trophy className="h-4 w-4" />}
                  title="Bine de știut"
                />

                <div className="space-y-2">
                  <div className="flex items-start gap-3 rounded-2xl border border-[#F5C542]/22 bg-black/30 p-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-[#F5C542]/12 text-[#FCE38A]">
                      <Trophy className="h-4 w-4" />
                    </span>
                    <p className="text-xs leading-snug text-[#E6D5A9]/85">
                      <span className="font-bold text-[#FBF7EE]">Puncte & Runda de Aur:</span>{' '}
                      Viteza, locul #1 și seriile consecutive dau bonus. Ultima rundă valorează{' '}
                      <span className="font-bold text-[#FCE38A]">×2 puncte</span> (sau{' '}
                      <span className="font-bold text-[#FCE38A]">×2 guri</span> la Party cu alcool)!
                    </p>
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-[#F5C542]/22 bg-black/30 p-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-[#F5C542]/12 text-[#FCE38A]">
                      <Wine className="h-4 w-4" />
                    </span>
                    <p className="text-xs leading-snug text-[#E6D5A9]/85">
                      <span className="font-bold text-[#FBF7EE]">Paharul Regelui:</span> La modul{' '}
                      <span className="font-bold text-[#FCE38A]">Party cu alcool</span> se pune un
                      pahar în mijloc. Câștigătorul fiecărei runde toarnă o gură în el, iar la final
                      ultimul loc îl bea pe tot!
                    </p>
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-[#F5C542]/22 bg-black/30 p-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-[#F5C542]/12 text-[#FCE38A]">
                      <SlidersHorizontal className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1 text-xs leading-snug text-[#E6D5A9]/85">
                      <div className="font-bold text-[#FBF7EE]">Nivel piese:</div>
                      <ul className="space-y-0.5 pl-0.5 text-[11.5px]">
                        <li className="flex items-start gap-1.5">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#F5C542]" />
                          <span>
                            <span className="font-semibold text-[#FBF7EE]">Hituri</span> — cele mai
                            populare piese și artiști.
                          </span>
                        </li>
                        <li className="flex items-start gap-1.5">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#F5C542]" />
                          <span>
                            <span className="font-semibold text-[#FBF7EE]">Mediu</span> — echilibru
                            între hituri și piese mai rare.
                          </span>
                        </li>
                        <li className="flex items-start gap-1.5">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#F5C542]" />
                          <span>
                            <span className="font-semibold text-[#FBF7EE]">Toate</span> — toate
                            manelele din joc.
                          </span>
                        </li>
                      </ul>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-[#F5C542]/22 bg-black/30 p-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-[#F5C542]/12 text-[#FCE38A]">
                      <ListMusic className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1 text-xs leading-snug text-[#E6D5A9]/85">
                      <div className="font-bold text-[#FBF7EE]">Playlisturi:</div>
                      <ul className="space-y-0.5 pl-0.5 text-[11.5px]">
                        <li className="flex items-start gap-1.5">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#F5C542]" />
                          <span>
                            <span className="font-semibold text-[#FBF7EE]">Tematice</span> — nuntă,
                            petrecere, dragoste, jale și altele.
                          </span>
                        </li>
                        <li className="flex items-start gap-1.5">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#F5C542]" />
                          <span>
                            <span className="font-semibold text-[#FBF7EE]">Epoci</span> — manele din
                            ’90, 2000, 2010 sau 2020.
                          </span>
                        </li>
                        <li className="flex items-start gap-1.5">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#F5C542]" />
                          <span>
                            <span className="font-semibold text-[#FBF7EE]">Artiști</span> — unul sau
                            mai mulți artiști preferați.
                          </span>
                        </li>
                      </ul>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-[#F5C542]/22 bg-black/30 p-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F5C542]/35 bg-[#F5C542]/12 text-[#FCE38A]">
                      <Volume2 className="h-4 w-4" />
                    </span>
                    <p className="text-xs leading-snug text-[#E6D5A9]/85">
                      <span className="font-bold text-[#FBF7EE]">Muzică (Boxă vs. Online):</span>{' '}
                      <span className="font-semibold text-[#FBF7EE]">Boxă</span> redă sunetul doar
                      la Gazdă, iar <span className="font-semibold text-[#FBF7EE]">Online</span> îl
                      redă sincron pe toate telefoanele.
                    </p>
                  </div>
                </div>
              </section>
            </div>

            {/* Compact Footer */}
            <div className="shrink-0 border-t border-[#F5C542]/15 bg-[#140A24]/90 px-4 pt-3 pb-safe-3 sm:px-5 sm:pb-4">
              <button
                type="button"
                onClick={onClose}
                className="btn-gold-24k w-full rounded-2xl py-3 text-xs font-extrabold uppercase tracking-widest"
              >
                Am înțeles
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
