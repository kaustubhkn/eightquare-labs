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
  // Loads its own WebAssembly from its folder, which bundling breaks.
  serverExternalPackages: ["onnxruntime-web"],
  // Files the tracer picks up from the same folders but the server never opens.
  // Together they are larger than hosts allow for one function.
  outputFileTracingExcludes: {
    "/**": [
      "./node_modules/stockfish/bin/stockfish-19.*",
      "./node_modules/stockfish/bin/stockfish-19-single.*",
      "./node_modules/stockfish/bin/stockfish-19-asm.js",
      "./node_modules/stockfish/bin/stockfish-19-lite.*",
      "./public/models/maia4all_*",
      "./node_modules/@prisma/client/runtime/query_*wasm*",
    ],
  },
  outputFileTracingIncludes: {
    "/**": ["./node_modules/.prisma/client/*.node", "./node_modules/.prisma/client/schema.prisma"],
    "/api/{cron,eval}/**": [
      "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs",
      "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
    ],
    "/api/cron/**": [
      "./node_modules/stockfish/bin/stockfish-19-lite-single.js",
      "./node_modules/stockfish/bin/stockfish-19-lite-single.wasm",
    ],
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
