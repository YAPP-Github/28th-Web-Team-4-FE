import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs';

const isProd = process.env.NODE_ENV === 'production';

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  experimental: {
    turbopackRustReactCompiler: true,
  },
  output: 'standalone',
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'assets.chaeso-zip.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'cdn.chaeso.zip',
        port: '',
        pathname: '/**',
      },
    ],
  },
  redirects() {
    return [
      {
        source: '/recommend/onboarding/new',
        destination: '/recommend',
        permanent: true,
      },
    ];
  },
  rewrites() {
    return [
      {
        source: '/ingest/static/:path*',
        destination: 'https://us-assets.i.posthog.com/static/:path*',
      },
      {
        source: '/ingest/array/:path*',
        destination: 'https://us-assets.i.posthog.com/array/:path*',
      },
      {
        source: '/ingest/:path*',
        destination: 'https://us.i.posthog.com/:path*',
      },
    ];
  },
  skipTrailingSlashRedirect: true,
  // 빈 문자열("")도 undefined로 처리해야 하므로 ??가 아닌 ||가 의도된 동작
  // oxlint-disable-next-line typescript/prefer-nullish-coalescing
  assetPrefix: process.env.ASSET_PREFIX || undefined,
  ...(isProd && {
    compiler: {
      removeConsole: {
        // 운영 CloudWatch에서 서버 진단 로그를 확인할 수 있도록 info도 유지합니다.
        exclude: ['error', 'info'],
      },
    },
  }),
};

// 로컬 성능 측정 빌드는 Sentry 릴리스 생성 및 소스맵 업로드도 생략한다.
export default process.env.NEXT_PUBLIC_COMPARISON_PERF === 'true'
  ? nextConfig
  : withSentryConfig(nextConfig, {
      org: 'yapp-7o',
      project: 'frontend',
      // Only print logs for uploading source maps in CI
      silent: !process.env.CI,

      // Pass the auth token
      authToken: process.env.SENTRY_AUTH_TOKEN,
      // Upload a larger set of source maps for prettier stack traces
      widenClientFileUpload: true,
      tunnelRoute: '/sentry-tunnel',
    });
