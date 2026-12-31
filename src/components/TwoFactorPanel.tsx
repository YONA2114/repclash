"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { usePlayer } from "@/components/PlayerProvider";

interface TotpFactor {
  id: string;
  friendly_name?: string;
  status: string;
}

export function TwoFactorPanel() {
  const { pushToast } = usePlayer();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [factors, setFactors] = useState<TotpFactor[]>([]);
  const [enrolling, setEnrolling] = useState<{
    factorId: string;
    qrCode: string;
    secret: string;
  } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const loadFactors = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    try {
      const supabase = createClient();
      const { data, error: listErr } = await supabase.auth.mfa.listFactors();
      if (listErr) {
        setError(listErr.message);
      } else {
        setFactors((data?.totp ?? []).filter((f) => f.status === "verified"));
      }
    } catch {
      setError("Could not check 2FA status right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      return;
    }
    let cancelled = false;
    const supabase = createClient();
    supabase.auth.mfa
      .listFactors()
      .then(({ data, error: listErr }) => {
        if (cancelled) return;
        if (listErr) {
          setError(listErr.message);
        } else {
          setFactors((data?.totp ?? []).filter((f) => f.status === "verified"));
        }
      })
      .catch(() => {
        if (!cancelled) setError("Could not check 2FA status right now.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const startEnroll = async () => {
    setBusy(true);
    setError("");
    setCode("");
    try {
      const supabase = createClient();
      const { data, error: enrollErr } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `REPCLASH-${Date.now().toString(36)}`,
      });
      if (enrollErr || !data) {
        setError(enrollErr?.message || "Failed to start 2FA setup.");
        return;
      }
      setEnrolling({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      });
    } catch {
      setError("Unexpected error starting 2FA setup.");
    } finally {
      setBusy(false);
    }
  };

  const verifyEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrolling) return;
    const digits = code.replace(/\D/g, "");
    if (digits.length !== 6) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
        factorId: enrolling.factorId,
      });
      if (chErr || !challenge) {
        setError(chErr?.message || "Could not create verification challenge.");
        return;
      }
      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId: enrolling.factorId,
        challengeId: challenge.id,
        code: digits,
      });
      if (verErr) {
        setError("That 6-digit code did not match. Check your app clock and retry.");
        return;
      }
      setEnrolling(null);
      setCode("");
      await loadFactors();
      pushToast({
        title: "Two-Factor Login Enabled",
        subtitle: "Your account is now protected with TOTP 2FA.",
        tone: "volt",
      });
    } catch {
      setError("Failed to verify 2FA code.");
    } finally {
      setBusy(false);
    }
  };

  const disableFactor = async (factorId: string) => {
    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const { error: unErr } = await supabase.auth.mfa.unenroll({ factorId });
      if (unErr) {
        setError(unErr.message);
        return;
      }
      await loadFactors();
      pushToast({
        title: "Two-Factor Login Disabled",
        subtitle: "You can re-enable authenticator 2FA anytime.",
        tone: "cyan",
      });
    } catch {
      setError("Could not disable 2FA.");
    } finally {
      setBusy(false);
    }
  };

  const copySecret = async () => {
    if (!enrolling?.secret) return;
    try {
      await navigator.clipboard.writeText(enrolling.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  if (loading) {
    return (
      <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-xs text-zinc-400">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00D8FF]" />
        Checking 2FA security status...
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#09090B] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
          <ShieldCheck
            className={`h-3.5 w-3.5 ${factors.length > 0 ? "text-[#C8FF00]" : "text-[#00D8FF]"}`}
          />
          Two-Factor Login (2FA)
        </span>
        {factors.length > 0 ? (
          <span className="rounded-full bg-[#C8FF00]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#C8FF00]">
            ON
          </span>
        ) : (
          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
            OFF
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-[#FF5A36]/40 bg-[#FF5A36]/10 px-2.5 py-1.5 text-[11px] text-[#FF5A36]">
          {error}
        </p>
      )}

      {factors.length > 0 ? (
        <div className="space-y-2">
          <p className="text-[11px] text-zinc-400">
            Authenticator app protection is active for this account.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void disableFactor(factors[0].id)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] py-1.5 text-[11px] font-semibold text-zinc-300 hover:text-[#FF5A36] disabled:opacity-50"
          >
            <ShieldOff className="h-3 w-3" />
            {busy ? "Updating..." : "Disable 2FA"}
          </button>
        </div>
      ) : enrolling ? (
        <form onSubmit={(e) => void verifyEnrollment(e)} className="space-y-2.5">
          <p className="text-[11px] text-zinc-400">
            Scan this QR code in Google Authenticator, Authy, or 1Password, then enter the 6-digit code.
          </p>
          <div className="flex items-center justify-center rounded-xl bg-white p-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={enrolling.qrCode}
              alt="TOTP 2FA QR Code"
              className="h-32 w-32"
            />
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#111114] px-2.5 py-1.5">
            <code className="truncate font-mono text-[10px] text-zinc-300">
              {enrolling.secret}
            </code>
            <button
              type="button"
              onClick={() => void copySecret()}
              className="inline-flex shrink-0 items-center gap-1 text-[10px] font-mono text-[#00D8FF]"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                if (error) setError("");
              }}
              placeholder="123456"
              aria-invalid={Boolean(error)}
              className="flex-1 rounded-lg border border-white/15 bg-[#111114] px-3 py-1.5 text-center font-mono text-sm tracking-[0.25em] text-white focus:border-[#C8FF00] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#C8FF00] px-3.5 py-1.5 text-xs font-extrabold text-[#09090B] disabled:opacity-50"
            >
              {busy ? "..." : "Verify"}
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setEnrolling(null);
              setError("");
              setCode("");
            }}
            className="w-full text-[11px] text-zinc-500 hover:text-zinc-300"
          >
            Cancel setup
          </button>
        </form>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-zinc-400">
            Add an authenticator app code for extra login security.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void startEnroll()}
            className="shrink-0 rounded-lg border border-[#00D8FF]/40 bg-[#00D8FF]/10 px-3 py-1.5 text-[11px] font-bold text-[#00D8FF] hover:bg-[#00D8FF]/20 disabled:opacity-50"
          >
            {busy ? "..." : "Enable"}
          </button>
        </div>
      )}
    </div>
  );
}
