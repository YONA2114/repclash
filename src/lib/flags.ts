import { createClient, Reason } from "@vercel/flags-core";

export interface AppFlags {
  squadMatchmaking: boolean;
  darkLightToggle: boolean;
  twoFactorAuth: boolean;
  clientErrorTracking: boolean;
}

export const DEFAULT_FLAGS: AppFlags = {
  squadMatchmaking: true,
  darkLightToggle: true,
  twoFactorAuth: true,
  clientErrorTracking: true,
};

const flagsClient = createClient();

/**
 * Evaluates REPCLASH feature flags from Vercel Flags inside a request handler.
 * Falls back cleanly to DEFAULT_FLAGS when OIDC credentials aren't present (e.g. local dev).
 */
export async function getAppFlags(userId?: string): Promise<{
  flags: AppFlags;
  source: "vercel-flags" | "defaults";
}> {
  const ctx = userId ? { user: { id: userId } } : {};
  try {
    const [squad, theme, mfa, telemetry] = await Promise.all([
      flagsClient.evaluate<boolean>("squad-matchmaking", DEFAULT_FLAGS.squadMatchmaking, ctx),
      flagsClient.evaluate<boolean>("dark-light-toggle", DEFAULT_FLAGS.darkLightToggle, ctx),
      flagsClient.evaluate<boolean>("two-factor-auth", DEFAULT_FLAGS.twoFactorAuth, ctx),
      flagsClient.evaluate<boolean>("client-error-tracking", DEFAULT_FLAGS.clientErrorTracking, ctx),
    ]);
    const fromProvider =
      squad.reason !== Reason.ERROR ||
      theme.reason !== Reason.ERROR ||
      mfa.reason !== Reason.ERROR ||
      telemetry.reason !== Reason.ERROR;

    return {
      flags: {
        squadMatchmaking: Boolean(squad.value),
        darkLightToggle: Boolean(theme.value),
        twoFactorAuth: Boolean(mfa.value),
        clientErrorTracking: Boolean(telemetry.value),
      },
      source: fromProvider ? "vercel-flags" : "defaults",
    };
  } catch {
    return { flags: DEFAULT_FLAGS, source: "defaults" };
  }
}
