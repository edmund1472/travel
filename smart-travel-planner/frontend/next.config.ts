import type { NextConfig } from "next";

// Where the Spring Boot API runs. Locally that's localhost:8081; on Vercel it's the EC2 instance.
const backendUrl = (process.env.BACKEND_URL || "http://localhost:8081").replace(/\/$/, "");

const nextConfig: NextConfig = {
  // The browser only ever talks to this site's own origin: /backend/* is proxied to the API
  // server-side, so the HTTPS site can use a plain-HTTP backend and no CORS setup is needed.
  async rewrites() {
    return [{ source: "/backend/:path*", destination: `${backendUrl}/:path*` }];
  },
};

export default nextConfig;
