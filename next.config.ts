import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false as const,
  serverExternalPackages: ["node:sqlite", "@anthropic-ai/claude-agent-sdk"],
  logging: false as const,
  turbopack: { root: process.cwd() },
  // 前回のビルドの作業データを使い回すと、2回目のビルドが WasmHash の誤りで必ず落ちる（2026-12-23）。毎回作り直す
  webpack: (c, { dev }) => {
    if (!dev) c.cache = false;
    return c;
  },
};
export default config;
