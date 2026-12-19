import type { NextConfig } from "next";

const firebaseProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Serve Firebase's Google sign-in pages from this app's own domain. Safari blocks
  // sign-in that bounces through another domain, so this is what makes Google
  // sign-in work in the installed iPhone app.
  rewrites() {
    if (!firebaseProject) return [];
    return [
      {
        source: "/__/auth/:path*",
        destination: `https://${firebaseProject}.firebaseapp.com/__/auth/:path*`,
      },
    ];
  },
};

export default nextConfig;
