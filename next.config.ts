import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  serverExternalPackages: ["@prisma/client", "prisma", "pdfkit", "exceljs", "unzipper"],
  outputFileTracingExcludes: {
    "*": [
      "./src-tauri/**",
      "./tests/**",
      "./data/**",
      "./backups/**",
      "./dist-desktop/**",
      "./playwright-report/**",
      "./test-results/**",
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
        ],
      },
    ];
  },
};

export default nextConfig;
