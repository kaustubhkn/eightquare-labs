import type { NextConfig } from "next";

const demo = process.env.DEMO_LOGIN === "1";

const nextConfig: NextConfig = {
  // Demo mode swaps in sample data here, so no backend file knows about it.
  ...(demo ? {
    devIndicators: false as const,
    rewrites: async () => ({
      beforeFiles: [
        { source: "/api/sync", destination: "/api/demo/sync" },
        { source: "/api/profile-cache/check", destination: "/api/demo/check" },
        { source: "/api/opponent", destination: "/api/demo/opponent" },
      ],
      afterFiles: [],
      fallback: [],
    }),
  } : {}),
  /* config options here */
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
  },
  cacheComponents: true,
  partialPrefetching: true,
  outputFileTracingIncludes: {
    "/**": ["./node_modules/.prisma/client/*.node", "./node_modules/.prisma/client/schema.prisma"],
    "/api/stockfish/*": [
      "./node_modules/stockfish/bin/stockfish-19-lite-single.js",
      "./node_modules/stockfish/bin/stockfish-19-lite-single.wasm",
    ],
  },
  turbopack: {
    ...(demo ? {
      resolveAlias: {
        "@/lib/prisma": "./lib/demo/prisma.ts",
        "@/lib/auth": "./lib/demo/auth.ts",
        "@/lib/opponent/effectiveRating": "./lib/demo/effectiveRating.ts",
      },
    } : {}),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
