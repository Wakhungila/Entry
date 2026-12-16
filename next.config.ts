import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  experimental: { authInterrupts: true },
  allowedDevOrigins: ["pv-a61aa6b0cb2a-a37l-ff1bb1cc-c122-45cd-9945-800d42f6b99c.freebuff.site"],
};

export default nextConfig;
