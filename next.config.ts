import type { NextConfig } from 'next';

const allowedDevOrigins = new Set<string>([
  '**.run.app',
  '**.google.com',
  '**.googlers.com',
  'localhost',
  '127.0.0.1',
]);

if (process.env.NG_ALLOWED_HOSTS) {
  for (const host of process.env.NG_ALLOWED_HOSTS.split(',')) {
    const trimmed = host.trim();
    if (trimmed) allowedDevOrigins.add(trimmed);
  }
}

if (process.env.APP_URL) {
  try {
    const parsed = new URL(process.env.APP_URL);
    if (parsed.hostname) allowedDevOrigins.add(parsed.hostname);
  } catch {
    // ignore malformed APP_URL
  }
}

const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: Array.from(allowedDevOrigins),
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;
