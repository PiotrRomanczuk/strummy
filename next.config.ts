import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import net from 'net';

const withNextIntl = createNextIntlPlugin();

// Check if Local Supabase is reachable. Probes the host/port from
// NEXT_PUBLIC_SUPABASE_LOCAL_URL (not a hardcoded 127.0.0.1) so a LAN-hosted
// local stack (e.g. the EliteDesk at 192.168.1.75:54321) is detected.
const checkLocalSupabase = async (): Promise<boolean> => {
  let host = '127.0.0.1';
  let port = 54321;
  const localUrl = process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL;
  if (localUrl) {
    try {
      const parsed = new URL(localUrl);
      host = parsed.hostname;
      port = parsed.port ? Number(parsed.port) : 54321;
    } catch {
      // Fall back to defaults on an unparseable URL.
    }
  }

  return new Promise((resolve) => {
    const socket = new net.Socket();
    const onError = () => {
      socket.destroy();
      resolve(false);
    };
    socket.setTimeout(1500); // Allow for LAN/Wi-Fi latency
    socket.once('error', onError);
    socket.once('timeout', onError);
    socket.connect(port, host, () => {
      socket.end();
      resolve(true);
    });
  });
};

const PROBE_ATTEMPTS = 3;

const probeWithRetries = async (): Promise<boolean> => {
  for (let attempt = 0; attempt < PROBE_ATTEMPTS; attempt++) {
    if (await checkLocalSupabase()) return true;
  }
  return false;
};

const nextConfig = async (): Promise<NextConfig> => {
  // Only run this check in development
  if (process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL) {
    const isLocalSupabaseRunning = await probeWithRetries();

    if (!isLocalSupabaseRunning) {
      const target = process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL;
      // Falling back used to be silent and automatic — one slow probe and a
      // `next dev` session was reading and writing the PRODUCTION database
      // (the "remote" config). It is opt-in now and loud either way.
      if (process.env.DEV_ALLOW_REMOTE_FALLBACK !== 'true') {
        throw new Error(
          [
            `Local Supabase not reachable at ${target} (${PROBE_ATTEMPTS} attempts).`,
            'Refusing to fall back to the REMOTE (production) database.',
            'On macOS, check System Settings → Privacy & Security → Local Network for your terminal/node,',
            'or tunnel it: ssh -N -L 55321:127.0.0.1:55321 uwh and point NEXT_PUBLIC_SUPABASE_LOCAL_URL at 127.0.0.1.',
            'To use the remote database on purpose, set DEV_ALLOW_REMOTE_FALLBACK=true.',
          ].join('\n')
        );
      }
      console.warn(`\n⚠️  Local Supabase not reachable at ${target}.`);
      console.warn('🔴 DEV_ALLOW_REMOTE_FALLBACK=true — using the REMOTE (production) database.\n');

      // Unset local variables so config.ts falls back to remote
      delete process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL;
      delete process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY;
      delete process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY;

      // Also switch API URL if it was set to local
      if (process.env.NEXT_PUBLIC_API_BASE_URL_LOCAL) {
        delete process.env.NEXT_PUBLIC_API_BASE_URL_LOCAL;
      }
    }
  }

  return withNextIntl({
    /* config options here */
    // allowedDevOrigins: ['piotrs-macbook-air.local'],
    // next-intl/use-intl ship ESM-only — next/jest's default transform ignores
    // all of node_modules, so this also tells the Jest config (which reads
    // this file) to transform these two instead of choking on `export`.
    transpilePackages: ['next-intl', 'use-intl', '@formatjs', 'intl-messageformat'],
    experimental: {
      // Turbopack (the default bundler since Next 16) does NOT persist a
      // build cache unless this is on — without it, `next build` compiles
      // cold every time and CI's .next/cache step preserves an empty
      // directory. Experimental flag; if a build ever behaves inexplicably,
      // `rm -rf .next/cache` before blaming anything else.
      turbopackFileSystemCacheForBuild: true,
    },
    images: {
      remotePatterns: [
        {
          protocol: 'https',
          hostname: 'zmlluqqqwrfhygvpfqka.supabase.co',
        },
        {
          protocol: 'http',
          hostname: '127.0.0.1',
        },
        {
          protocol: 'https',
          hostname: 'i.scdn.co',
        },
        {
          protocol: 'https',
          hostname: 'picsum.photos',
        },
        {
          protocol: 'https',
          hostname: 'images.unsplash.com',
        },
      ],
    },
    serverExternalPackages: ['nodemailer'],
    rewrites: async () => ({
      beforeFiles: [
        {
          source: '/ingest/static/:path*',
          destination: 'https://us-assets.i.posthog.com/static/:path*',
        },
        {
          source: '/ingest/:path*',
          destination: 'https://us.i.posthog.com/:path*',
        },
      ],
    }),
  });
};

export default withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: 'bmr-p0',

  project: 'guitar-crm',

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: '/monitoring',

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
});
