import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["agent-loop-dsl"],
  serverExternalPackages: [
    "quickjs-wasi",
    "@earendil-works/pi-agent-core",
    "@earendil-works/pi-ai",
    "@earendil-works/pi-codemode",
    "@earendil-works/pi-coding-agent",
  ],
};

export default nextConfig;
