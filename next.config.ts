import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.111", "localhost"],
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;