"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Award,
  Coins,
  Flame,
  Home,
  LogIn,
  Moon,
  Sun,
  Swords,
  Target,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { getInitials } from "@/lib/catalog";
import { usePlayer } from "@/components/PlayerProvider";

// Lazy-load ProfileModal (and its 2FA panel) only when opened
const ProfileModal = dynamic(
  () => import("@/components/ProfileModal").then((m) => m.ProfileModal),
  { ssr: false }
);

const NAV_ITEMS = [
  { href: "/", label: "Hub", icon: Home },
  { href: "/arena", label: "Arena", icon: Swords },
  { href: "/train", label: "Train", icon: Activity },
  { href: "/challenges", label: "Daily", icon: Target },
  { href: "/friends", label: "Friends", icon: Users },
  { href: "/leaderboard", label: "Ranks", icon: Trophy },
  { href: "/vault", label: "Vault", icon: Award },
];

export function Navbar() {
  const pathname = usePathname();
  const {
    profile,
    hydrated,
    authUser,
    authLoading,
    cloudSyncing,
    levelInfo,
    flags,
    themeMode,
    toggleTheme,
    toggleSound,
    profileModalOpen,
    setProfileModalOpen,
  } = usePlayer();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#09090B]/90 backdrop-blur-xl pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2 shrink-0 group">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-[#C8FF00] text-[#09090B] shadow-[0_0_20px_rgba(200,255,0,0.3)] transition-transform group-hover:scale-105">
              <Zap className="h-4.5 w-4.5 sm:h-5 sm:w-5 fill-current stroke-[2.2]" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white">
                REP<span className="text-[#C8FF00]">CLASH</span>
              </span>
              <span className="hidden sm:block text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400">
                Motion Arena
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#111114]/90 p-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active =
                href === "/"
                  ? pathname === "/"
                  : Boolean(pathname?.startsWith(href));
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all ${
                    active
                      ? "bg-[#C8FF00] text-[#09090B] font-semibold shadow-[0_0_16px_rgba(200,255,0,0.25)]"
                      : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#111114] px-3 py-1.5 text-xs font-mono tabular-nums">
              <Flame className="h-3.5 w-3.5 text-[#FF5A36]" />
              <span className="text-white font-semibold">
                {hydrated ? profile.streakDays : 0}d
              </span>
            </div>

            <div className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#111114] px-3 py-1.5 text-xs font-mono tabular-nums">
              <Coins className="h-3.5 w-3.5 text-[#FACC15]" />
              <span className="text-white font-semibold">
                {hydrated ? profile.coins.toLocaleString() : "0"}
              </span>
            </div>

            {flags.darkLightToggle && (
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={themeMode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                title={themeMode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.08] bg-[#111114] text-zinc-300 hover:border-white/20 hover:text-white transition"
              >
                {hydrated && themeMode === "light" ? (
                  <Moon className="h-4 w-4 text-[#0284c7]" />
                ) : (
                  <Sun className="h-4 w-4 text-[#FACC15]" />
                )}
              </button>
            )}

            <button
              onClick={toggleSound}
              aria-label="Toggle sound effects"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.08] bg-[#111114] text-zinc-300 hover:border-white/20 hover:text-white transition"
            >
              {profile.soundEnabled ? (
                <Volume2 className="h-4 w-4 text-[#C8FF00]" />
              ) : (
                <VolumeX className="h-4 w-4 text-zinc-500" />
              )}
            </button>

            {!authLoading && !authUser && (
              <Link
                href="/login"
                className="flex items-center gap-1.5 rounded-full border border-white/20 bg-white px-3.5 py-1.5 text-xs font-bold text-[#09090B] hover:bg-zinc-100 transition"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign In</span>
              </Link>
            )}

            <button
              onClick={() => setProfileModalOpen(true)}
              className="relative flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#111114] py-1 pl-1 pr-2.5 hover:border-[#C8FF00]/50 transition"
            >
              {authUser?.avatarUrl || profile.avatarUrl ? (
                <img
                  src={authUser?.avatarUrl ?? profile.avatarUrl ?? ""}
                  alt={profile.name}
                  className="h-7 w-7 rounded-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-[#09090B]"
                  style={{ backgroundColor: hydrated ? profile.avatarColor : "#C8FF00" }}
                >
                  {hydrated ? getInitials(profile.name) : "AT"}
                </div>
              )}
              {authUser && (
                <span
                  title={cloudSyncing ? "Syncing..." : "Cloud synced"}
                  className={`absolute left-6 top-6 h-2.5 w-2.5 rounded-full border border-[#09090B] ${
                    cloudSyncing ? "bg-[#FACC15] animate-pulse" : "bg-[#C8FF00]"
                  }`}
                />
              )}
              <div className="hidden lg:flex flex-col items-start leading-none">
                <span className="text-xs font-semibold text-white max-w-[92px] truncate">
                  {hydrated ? profile.name : "Athlete"}
                </span>
                <span className="text-[10px] font-mono text-[#C8FF00]">
                  LVL {hydrated ? levelInfo.level : 1}
                </span>
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-40 flex md:hidden items-center justify-around border-t border-white/[0.08] bg-[#09090B]/95 px-1 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-xl">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/" ? pathname === "/" : Boolean(pathname?.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-1.5 py-1 text-[9px] font-medium transition ${
                active ? "text-[#C8FF00]" : "text-zinc-400"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          );
        })}
      </nav>

      {profileModalOpen && <ProfileModal />}
    </>
  );
}
