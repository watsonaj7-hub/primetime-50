import type { NextConfig } from "next";

// Vercel's production integration uses a custom prefix. Only expose the
// public URL and anonymous client key. Preview uses its own defaults.
const url = process.env.PRIMETIME50_PRODUCTION_SUPABASE_URL;
const anonKey = process.env.PRIMETIME50_PRODUCTION_SUPABASE_ANON_KEY;
const nextConfig: NextConfig = {};

if (process.env.VERCEL_ENV === "production" && (url || anonKey)) {
  if (!url || !anonKey) throw new Error("Incomplete production Supabase configuration");
  nextConfig.env = {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
  };
}

export default nextConfig;
