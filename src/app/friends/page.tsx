"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  LogIn,
  Search,
  Swords,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { getInitials, getRankInfo, MODES } from "@/lib/catalog";
import { usePlayer } from "@/components/PlayerProvider";
import type { FriendRecord, RoomInviteRecord } from "@/types/game";

interface SearchPlayer {
  userId: string;
  name: string;
  friendCode: string;
  avatarUrl: string | null;
  avatarColor: string;
  title: string;
  elo: number;
  tier: string;
  relation: "none" | "friend" | "incoming" | "outgoing";
}

export default function FriendsPage() {
  const { authUser, authLoading, pushToast } = usePlayer();
  const [friendCode, setFriendCode] = useState("");
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [incoming, setIncoming] = useState<FriendRecord[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRecord[]>([]);
  const [invites, setInvites] = useState<RoomInviteRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [formError, setFormError] = useState("");

  const loadFriends = useCallback(async (q = "") => {
    try {
      const url = q.trim()
        ? `/api/friends?q=${encodeURIComponent(q.trim())}`
        : "/api/friends";
      const res = await fetch(url, { cache: "no-store" });
      const data = (await res.json()) as {
        authenticated?: boolean;
        friendCode?: string;
        friends?: FriendRecord[];
        incoming?: FriendRecord[];
        outgoing?: FriendRecord[];
        invites?: RoomInviteRecord[];
        searchResults?: SearchPlayer[];
      };
      if (data.authenticated) {
        setFriendCode(data.friendCode ?? "");
        setFriends(data.friends ?? []);
        setIncoming(data.incoming ?? []);
        setOutgoing(data.outgoing ?? []);
        setInvites(data.invites ?? []);
        if (q.trim()) setSearchResults(data.searchResults ?? []);
      }
    } catch {
      // keep existing UI state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    fetch("/api/friends", { cache: "no-store" })
      .then((r) => r.json())
      .then(
        (data: {
          authenticated?: boolean;
          friendCode?: string;
          friends?: FriendRecord[];
          incoming?: FriendRecord[];
          outgoing?: FriendRecord[];
          invites?: RoomInviteRecord[];
        }) => {
          if (cancelled) return;
          if (data.authenticated) {
            setFriendCode(data.friendCode ?? "");
            setFriends(data.friends ?? []);
            setIncoming(data.incoming ?? []);
            setOutgoing(data.outgoing ?? []);
            setInvites(data.invites ?? []);
          }
        }
      )
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, authUser]);

  // Poll incoming room invites & requests every 8s when signed in
  useEffect(() => {
    if (!authUser) return;
    const t = setInterval(() => {
      void loadFriends();
    }, 8000);
    return () => clearInterval(t);
  }, [authUser, loadFriends]);

  const copyCode = async () => {
    if (!friendCode) return;
    try {
      await navigator.clipboard.writeText(friendCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) {
      setFormError("Enter at least 2 characters (e.g. RC-XXXXXXXX or athlete name).");
      return;
    }
    setFormError("");
    setBusyId("search");
    await loadFriends(searchQuery);
    setBusyId(null);
  };

  const sendRequest = async (payload: { targetUserId?: string; friendCodeOrName?: string }) => {
    if (!payload.targetUserId && (payload.friendCodeOrName?.trim().length ?? 0) < 2) {
      setFormError("Enter a valid Friend Code (RC-...) or at least 2 characters of a name.");
      return;
    }
    setFormError("");
    setBusyId(payload.targetUserId ?? "quick");
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (res.ok && data.ok) {
        pushToast({ title: data.message || "Friend request sent!", tone: "volt" });
        await loadFriends(searchQuery);
      } else {
        const msg = data.error || "Unable to send request";
        setFormError(msg);
        pushToast({ title: msg, tone: "coral" });
      }
    } finally {
      setBusyId(null);
    }
  };

  const respondRequest = async (friendshipId: string, action: "accept" | "decline") => {
    setBusyId(friendshipId);
    try {
      const res = await fetch("/api/friends", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendshipId, action }),
      });
      if (res.ok) {
        pushToast({
          title: action === "accept" ? "Friend added!" : "Request declined",
          tone: action === "accept" ? "volt" : "cyan",
        });
        await loadFriends(searchQuery);
      }
    } finally {
      setBusyId(null);
    }
  };

  const removeFriend = async (friendshipId: string) => {
    setBusyId(friendshipId);
    try {
      const res = await fetch(`/api/friends?id=${encodeURIComponent(friendshipId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        pushToast({ title: "Removed from friends", tone: "cyan" });
        await loadFriends(searchQuery);
      }
    } finally {
      setBusyId(null);
    }
  };

  const dismissInvite = async (inviteId: string) => {
    const removed = invites.find((i) => i.id === inviteId);
    setInvites((prev) => prev.filter((i) => i.id !== inviteId));
    await fetch("/api/friends/invite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteId, action: "dismiss" }),
    }).catch(() => {});

    if (removed) {
      pushToast({
        title: "Invite dismissed",
        subtitle: `Room ${removed.roomCode} from ${removed.fromName}`,
        tone: "cyan",
        action: {
          label: "Undo",
          onClick: () => {
            setInvites((prev) => (prev.some((i) => i.id === removed.id) ? prev : [removed, ...prev]));
            void fetch("/api/friends/invite", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ inviteId: removed.id, action: "restore" }),
            }).catch(() => {});
          },
        },
      });
    }
  };

  if (!authLoading && !authUser) {
    return (
      <div className="mx-auto max-w-2xl px-4 sm:px-6 pt-14 text-center space-y-5">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#C8FF00]/15 text-[#C8FF00]">
          <Users className="h-8 w-8" />
        </div>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-white">
          Friends & Squads
        </h1>
        <p className="text-sm text-zinc-400">
          Sign in with Google to get your personal Friend Code, add friends, send 4-player battle invites, and track live room requests.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/login?next=/friends"
            className="inline-flex items-center gap-2 rounded-2xl bg-[#C8FF00] px-6 py-3.5 text-sm font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition"
          >
            <LogIn className="h-4 w-4" />
            Sign In With Google
          </Link>
          <Link
            href="/arena"
            className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-[#111114] px-6 py-3.5 text-sm font-bold uppercase tracking-wider text-white hover:bg-white/[0.06] transition"
          >
            <Swords className="h-4 w-4 text-[#00D8FF]" />
            Use Room Code Instead
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-8 space-y-8">
      {/* Header + Friend Code */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-[#C8FF00]">
            <Users className="h-3.5 w-3.5" /> Squad Up · Up To 4 Players
          </div>
          <h1 className="mt-1 font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-wide text-white">
            Friends & Invites
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Add athletes by Friend Code or callsign and invite them straight into 2–4 player battles.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#C8FF00]/30 bg-[#111114] px-4 py-3">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              Your Friend Code
            </div>
            <div className="font-mono text-lg font-bold tracking-wider text-[#C8FF00]">
              {friendCode || "Loading..."}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void copyCode()}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-semibold text-white hover:border-[#C8FF00]/50 transition"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#C8FF00]" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Copy
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Battle Room Invites */}
      {invites.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#00D8FF]">
            Live Battle Invites ({invites.length})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {invites.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#00D8FF]/40 bg-[#00D8FF]/[0.08] p-4"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">
                    {inv.fromName} invited you!
                  </div>
                  <div className="text-[11px] font-mono text-zinc-300 mt-0.5">
                    {inv.categoryLabel} · {MODES[inv.mode]?.shortName ?? inv.mode} · {inv.maxPlayers}P Room ({inv.roomCode})
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={`/arena?room=${inv.roomCode}`}
                    className="rounded-xl bg-[#C8FF00] px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition"
                  >
                    Join
                  </Link>
                  <button
                    type="button"
                    onClick={() => void dismissInvite(inv.id)}
                    aria-label="Dismiss invite"
                    className="rounded-xl border border-white/15 bg-black/30 p-2 text-zinc-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search / Add Friend */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#111114] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
            Add A Friend
          </h2>
          <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
            Code or Name
          </span>
        </div>

        <form onSubmit={(e) => void handleSearch(e)} className="flex flex-wrap gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              value={searchQuery}
              aria-invalid={Boolean(formError)}
              aria-describedby={formError ? "friend-form-error" : undefined}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (formError) setFormError("");
              }}
              placeholder="RC-39329765 or athlete name..."
              className={`w-full rounded-xl border bg-[#09090B] pl-10 pr-4 py-3 text-sm text-white placeholder:text-zinc-600 focus:outline-none ${
                formError
                  ? "border-[#FF5A36] focus:border-[#FF5A36]"
                  : "border-white/[0.12] focus:border-[#C8FF00]"
              }`}
            />
          </div>
          <button
            type="submit"
            disabled={busyId === "search"}
            className="rounded-xl bg-[#00D8FF] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#3ee4ff] transition disabled:opacity-40"
          >
            Find
          </button>
          <button
            type="button"
            disabled={busyId === "quick"}
            onClick={() => void sendRequest({ friendCodeOrName: searchQuery })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition disabled:opacity-40"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Quick Add
          </button>
        </form>
        {formError && (
          <p id="friend-form-error" role="alert" className="text-xs font-medium text-[#FF5A36]">
            {formError}
          </p>
        )}

        {searchResults.length > 0 && (
          <div className="grid gap-2.5 pt-2 sm:grid-cols-2">
            {searchResults.map((p) => {
              const rank = getRankInfo(p.elo);
              return (
                <div
                  key={p.userId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#09090B] px-3.5 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-display font-extrabold text-[#09090B]"
                      style={{ backgroundColor: p.avatarColor }}
                    >
                      {getInitials(p.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-white">
                        {p.name}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-400">
                        {p.friendCode} · <span style={{ color: rank.color }}>{rank.tier}</span> {p.elo}
                      </div>
                    </div>
                  </div>
                  {p.relation === "friend" ? (
                    <span className="rounded-lg bg-[#C8FF00]/15 px-2.5 py-1 text-[10px] font-mono font-bold text-[#C8FF00]">
                      Friends
                    </span>
                  ) : p.relation === "outgoing" ? (
                    <span className="rounded-lg bg-white/[0.06] px-2.5 py-1 text-[10px] font-mono text-zinc-400">
                      Sent
                    </span>
                  ) : p.relation === "incoming" ? (
                    <span className="rounded-lg bg-[#00D8FF]/15 px-2.5 py-1 text-[10px] font-mono font-bold text-[#00D8FF]">
                      Pending
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === p.userId}
                      onClick={() => void sendRequest({ targetUserId: p.userId })}
                      className="rounded-xl bg-[#C8FF00] px-3 py-1.5 text-[11px] font-extrabold uppercase text-[#09090B] hover:bg-[#d7ff42] disabled:opacity-50"
                    >
                      Add
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Incoming Friend Requests */}
      {incoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#FACC15]">
            Incoming Requests ({incoming.length})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {incoming.map((f) => {
              const rank = getRankInfo(f.elo);
              return (
                <div
                  key={f.friendshipId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#FACC15]/30 bg-[#111114] p-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-display font-extrabold text-[#09090B]"
                      style={{ backgroundColor: f.avatarColor }}
                    >
                      {getInitials(f.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-sm text-white">
                        {f.name}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-400">
                        <span style={{ color: rank.color }}>{rank.tier}</span> · {f.elo} ELO
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === f.friendshipId}
                      onClick={() => void respondRequest(f.friendshipId, "accept")}
                      className="rounded-xl bg-[#C8FF00] px-3 py-1.5 text-xs font-extrabold text-[#09090B]"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={busyId === f.friendshipId}
                      onClick={() => void respondRequest(f.friendshipId, "decline")}
                      className="rounded-xl border border-white/15 px-3 py-1.5 text-xs text-zinc-400 hover:text-white"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Accepted Friends */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
            Your Friends ({friends.length})
          </h2>
          <Link
            href="/arena?mode=private"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#09090B] hover:bg-[#d7ff42] transition"
          >
            <Swords className="h-3.5 w-3.5" />
            Create Squad Room
          </Link>
        </div>

        {loading ? (
          <div className="rounded-3xl border border-white/[0.08] bg-[#111114] p-8 text-center text-sm text-zinc-500">
            Loading friends...
          </div>
        ) : friends.length === 0 ? (
          <div className="rounded-3xl border border-white/[0.08] bg-[#111114] p-8 text-center text-sm text-zinc-400">
            No friends added yet. Share your code <span className="font-mono text-[#C8FF00]">{friendCode}</span> with friends to team up or battle up to 4 players!
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {friends.map((f) => {
              const rank = getRankInfo(f.elo);
              return (
                <div
                  key={f.friendshipId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#111114] p-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-display font-extrabold text-[#09090B]"
                      style={{ backgroundColor: f.avatarColor }}
                    >
                      {getInitials(f.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-sm text-white">
                        {f.name}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-400">
                        <span style={{ color: rank.color }}>{rank.tier}</span> · {f.elo} · {f.totalReps} reps
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href="/arena?mode=private"
                      className="rounded-xl border border-[#00D8FF]/40 bg-[#00D8FF]/10 px-3 py-1.5 text-[11px] font-bold text-[#00D8FF] hover:bg-[#00D8FF]/20 transition"
                    >
                      Invite
                    </Link>
                    <button
                      type="button"
                      disabled={busyId === f.friendshipId}
                      onClick={() => void removeFriend(f.friendshipId)}
                      aria-label={`Remove ${f.name}`}
                      className="rounded-xl border border-white/10 p-1.5 text-zinc-500 hover:text-[#FF5A36] transition"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Outgoing Requests */}
      {outgoing.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="font-mono text-xs uppercase tracking-wider text-zinc-500">
            Sent Requests ({outgoing.length})
          </h3>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {outgoing.map((f) => (
              <div
                key={f.friendshipId}
                className="flex items-center justify-between rounded-2xl border border-white/[0.06] bg-[#111114]/60 px-4 py-3"
              >
                <div className="text-sm text-zinc-300">
                  {f.name} <span className="font-mono text-[10px] text-zinc-500">({f.friendCode})</span>
                </div>
                <button
                  type="button"
                  onClick={() => void removeFriend(f.friendshipId)}
                  className="text-xs text-zinc-500 hover:text-[#FF5A36]"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
