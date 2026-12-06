import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Las plantillas DOCX se leen del disco en el servidor.
  outputFileTracingIncludes: {
    "/api/**": ["./docs/formatos/**/*"],
  },
  serverExternalPackages: ["unpdf"],
  poweredByHeader: false,
  output: "standalone",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
