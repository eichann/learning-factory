export default {
  devIndicators: false as const,
  serverExternalPackages: ["node:sqlite", "@anthropic-ai/claude-agent-sdk"],
  logging: false as const,
  turbopack: { root: process.cwd() },
};
