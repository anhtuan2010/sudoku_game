import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@competitive-sudoku/shared"],
};

export default nextConfig;
