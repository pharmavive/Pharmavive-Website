// next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
  experimental: {
    optimizePackageImports: ['react-icons', 'geist'],
  },
  async redirects() {
    return [
      {
        source: '/products/category/peptide-coupling-reagents',
        destination: '/products/category/peptides',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
