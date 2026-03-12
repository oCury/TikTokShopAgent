/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  transpilePackages: ["@repo/database", "@repo/types"],
};

export default nextConfig;
