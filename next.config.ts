import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */

  // firebase-admin pulls in google-auth-library -> jwks-rsa -> jose, and
  // jose's "webapi" build is ESM-only. next dev loads node_modules natively
  // via Node's resolver, which handles that fine — but `next build` bundles
  // server code into a single chunk and forces it through require(), which
  // breaks on jose's ESM-only entry (ERR_REQUIRE_ESM) once deployed to
  // Vercel. Listing these here keeps them unbundled on the server so they're
  // loaded natively at runtime instead, matching local dev behavior.
  serverExternalPackages: ["firebase-admin", "google-auth-library", "jwks-rsa", "jose"],
};

export default nextConfig;