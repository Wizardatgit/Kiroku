import type { NextConfig } from 'next';

const isExport = process.env.NEXT_OUTPUT_EXPORT === 'true';
const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || '';

const nextConfig: NextConfig = {
  transpilePackages: ['@kiroku/shared'],
  images: {
    unoptimized: true,
  },
  ...(isExport ? { output: 'export', trailingSlash: true } : {}),
  ...(basePath ? { basePath } : {}),
};

export default nextConfig;
