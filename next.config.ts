import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  logging: {
    incomingRequests: { ignore: [/\/auth\/(confirm|reset-password)(?:[/?]|$)/] },
    serverFunctions: false,
  },
};

export default nextConfig;
