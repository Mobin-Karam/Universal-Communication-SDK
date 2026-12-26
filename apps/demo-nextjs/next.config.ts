import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@mobinkaram/ucs-storage-sqlite", "better-sqlite3"],
};

export default config;
