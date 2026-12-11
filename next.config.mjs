/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
  },
  async redirects() {
    return [
      {
        source: '/become-a-stockist',
        destination: '/trade?tab=login',
        statusCode: 301,
      },
      {
        source: '/stockist',
        destination: '/trade?tab=login',
        statusCode: 301,
      },
      {
        source: '/stockists',
        destination: '/trade?tab=login',
        statusCode: 301,
      },
    ];
  },
};

export default nextConfig;

