"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CloudCheck,
  Coins,
  Flame,
  Loader2,
  ShieldCheck,
  Trophy,
  Zap,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { usePlayer } from "@/components/PlayerProvider";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function LoginInner() {
  const params = useSearchParams();
  const { authUser, signInWithGoogle, signOut, authLoading } = usePlayer();
  const [busy, setBusy] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaError, setMfaError] = useState("");
  const [err, setErr] = useState(
    params.get("error") === "oauth_failed"
      ? "Google sign-in could not be completed. Confirm Google OAuth is enabled in Supabase Auth."
      : ""
  );

  useEffect(() => {
    if (!authUser || !isSupabaseConfigured()) {
      return;
    }
    const supabase = createClient();
    supabase.auth.mfa
      .getAuthenticatorAssuranceLevel()
      .then(async ({ data }) => {
        if (data?.currentLevel === "aal1" && data?.nextLevel === "aal2") {
          const { data: factorData } = await supabase.auth.mfa.listFactors();
          const verified = factorData?.totp?.find((f) => f.status === "verified");
          if (verified) setMfaFactorId(verified.id);
        } else {
          setMfaFactorId(null);
        }
      })
      .catch(() => {});
  }, [authUser]);

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaFactorId) return;
    const digits = mfaCode.replace(/\D/g, "");
    if (digits.length !== 6) {
      setMfaError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    setMfaError("");
    try {
      const supabase = createClient();
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
        factorId: mfaFactorId,
      });
      if (chErr || !challenge) {
        setMfaError(chErr?.message || "Failed to start 2FA verification.");
        return;
      }
      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId: mfaFactorId,
        challengeId: challenge.id,
        code: digits,
      });
      if (verErr) {
        setMfaError("Incorrect 6-digit code. Try again.");
        return;
      }
      setMfaFactorId(null);
      setMfaCode("");
    } finally {
      setBusy(false);
    }
  };

  const next = params.get("next") ?? "/";

  const handleGoogle = async () => {
    setBusy(true);
    setErr("");
    try {
      await signInWithGoogle(next);
    } catch (e) {
      setErr(
        e instanceof Error ? e.message : "Unable to start Google sign-in."
      );
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[76vh] max-w-4xl items-center justify-center px-4 py-12">
      <div className="grid w-full overflow-hidden rounded-3xl border border-white/[0.1] bg-[#111114] shadow-2xl md:grid-cols-[1.05fr_0.95fr]">
        {/* Left: Athletic Value Proposition */}
        <div className="arena-grid flex flex-col justify-between bg-[#09090B]/90 p-7 sm:p-9 border-b md:border-b-0 md:border-r border-white/[0.08]">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-zinc-400 hover:text-white transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Hub
            </Link>

            <div className="mt-7 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C8FF00] text-[#09090B]">
                <Zap className="h-5 w-5 fill-current" />
              </div>
              <span className="font-display text-3xl font-extrabold tracking-wide text-white">
                REP<span className="text-[#C8FF00]">CLASH</span>
              </span>
            </div>

            <h1 className="mt-5 font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight leading-[0.95] text-white">
              Sync Every Rep, Coin & Streak.
            </h1>
            <p className="mt-3 text-sm text-zinc-400 leading-relaxed">
              Sign in with Google to save your progress to Supabase Postgres and keep your arena profile identical across phone, tablet, and desktop.
            </p>
          </div>

          <ul className="mt-7 space-y-3 text-xs text-zinc-300">
            <li className="flex items-center gap-2.5">
              <Coins className="h-4 w-4 text-[#FACC15] shrink-0" />
              Cloud-backed RepCoins balance, Vault themes & titles
            </li>
            <li className="flex items-center gap-2.5">
              <Flame className="h-4 w-4 text-[#FF5A36] shrink-0" />
              Daily streaks, rotating missions & weekly milestones
            </li>
            <li className="flex items-center gap-2.5">
              <Trophy className="h-4 w-4 text-[#00D8FF] shrink-0" />
              Verified global leaderboard rank, ELO & match history
            </li>
            <li className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#C8FF00] shrink-0" />
              Protected with Row Level Security — zero camera video uploaded
            </li>
          </ul>
        </div>

        {/* Right: Google OAuth Card */}
        <div className="flex flex-col justify-center p-7 sm:p-9">
          {authLoading ? (
            <div className="flex flex-col items-center py-10 text-zinc-400">
              <Loader2 className="h-7 w-7 animate-spin text-[#C8FF00]" />
              <p className="mt-3 text-xs font-mono">Checking session...</p>
            </div>
          ) : authUser && mfaFactorId ? (
            <form onSubmit={(e) => void handleMfaVerify(e)} className="space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#00D8FF]/15 text-[#00D8FF]">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div className="text-center">
                <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                  2FA Verification
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Enter the 6-digit code from your authenticator app to finish signing in.
                </p>
              </div>
              {mfaError && (
                <div role="alert" className="rounded-xl border border-[#FF5A36]/40 bg-[#FF5A36]/10 px-3.5 py-2 text-xs text-[#FF5A36]">
                  {mfaError}
                </div>
              )}
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={mfaCode}
                aria-invalid={Boolean(mfaError)}
                onChange={(e) => {
                  setMfaCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                  if (mfaError) setMfaError("");
                }}
                placeholder="123456"
                className="w-full rounded-2xl border border-white/15 bg-[#09090B] py-3.5 text-center font-mono text-2xl tracking-[0.35em] text-white focus:border-[#C8FF00] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-2xl bg-[#C8FF00] py-3.5 text-sm font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] disabled:opacity-60"
              >
                {busy ? "Verifying..." : "Verify & Continue"}
              </button>
            </form>
          ) : authUser ? (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#C8FF00]/15 text-[#C8FF00]">
                <CloudCheck className="h-7 w-7" />
              </div>
              <div>
                <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                  Signed In
                </h2>
                <p className="mt-1 text-sm text-zinc-300">{authUser.name}</p>
                {authUser.email && (
                  <p className="text-xs font-mono text-zinc-500 mt-0.5">
                    {authUser.email}
                  </p>
                )}
              </div>
              <div className="space-y-2.5">
                <Link
                  href="/arena"
                  className="block w-full rounded-2xl bg-[#C8FF00] py-3.5 text-sm font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition"
                >
                  Enter Battle Arena
                </Link>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="w-full rounded-2xl border border-white/15 bg-white/[0.04] py-3 text-xs font-bold uppercase tracking-wider text-zinc-300 hover:bg-white/[0.08] transition"
                >
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#C8FF00]">
                  Athlete Account
                </div>
                <h2 className="mt-1 font-display text-3xl font-extrabold uppercase tracking-wide text-white">
                  Sign In
                </h2>
                <p className="mt-1.5 text-xs text-zinc-400">
                  Any guest reps, coins, and unlocked rewards currently in this browser will automatically migrate to your Google account on first login.
                </p>
              </div>

              {err && (
                <div role="alert" aria-live="polite" className="rounded-xl border border-[#FF5A36]/40 bg-[#FF5A36]/10 px-3.5 py-2.5 text-xs text-[#FF5A36]">
                  {err}
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleGoogle()}
                disabled={busy}
                className="flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-5 py-3.5 text-sm font-bold text-[#09090B] shadow-lg hover:bg-zinc-100 active:scale-[0.99] transition disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[#09090B]" />
                ) : (
                  <GoogleIcon />
                )}
                Continue with Google
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-white/[0.08]" />
                <span className="mx-3 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  or
                </span>
                <div className="flex-grow border-t border-white/[0.08]" />
              </div>

              <Link
                href="/arena"
                className="block w-full rounded-2xl border border-white/15 bg-[#09090B] py-3 text-center text-xs font-bold uppercase tracking-wider text-zinc-300 hover:border-white/30 hover:text-white transition"
              >
                Continue as Guest (Local Only)
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#C8FF00]" />
        </div>
      }
    >
      <LoginInner />
    </Suspense>
  );
}
