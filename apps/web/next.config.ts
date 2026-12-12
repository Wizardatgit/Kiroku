import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@kiroku/shared'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
