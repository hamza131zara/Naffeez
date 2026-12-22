import "server-only";

import { cache } from "react";
import { headers } from "next/headers";

export type DeploymentEnvironment = "production" | "staging";

/**
 * Staging and Production share one Supabase project. Scope mutable storefront
 * records by the public request host so staging previews cannot overwrite
 * Production catalog or published settings.
 */
export const getDeploymentEnvironment = cache(async (): Promise<DeploymentEnvironment> => {
  const configured = process.env.NAFFEEZ_DEPLOYMENT_ENV?.trim().toLowerCase();
  if (configured === "staging" || configured === "production") return configured;

  const requestHeaders = await headers();
  const forwardedHost = requestHeaders.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = (forwardedHost || requestHeaders.get("host") || "").toLowerCase();

  if (
    host.includes("staging") ||
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1")
  ) {
    return "staging";
  }

  return "production";
});
