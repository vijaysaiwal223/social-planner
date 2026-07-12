import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allows a second dev server (e.g. an agent preview) to run alongside
  // `npm run dev` without colliding on the .next lockfile.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
};

export default nextConfig;
