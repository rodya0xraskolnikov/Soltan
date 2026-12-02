import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const appRoot = dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: {
    // Resolve from this config file, not process.cwd(). A caller may run an
    // npm script from the monorepo root or from apps/web; both must resolve
    // the same application root and ignore accidental parent lockfiles.
    root: appRoot,
  },
};

export default nextConfig;
