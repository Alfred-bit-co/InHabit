import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

/**
 * Export statique (GitHub Pages) : `npm run export:static` définit ces variables
 * pour servir le site sous /InHabit sans écraser le build normal (.next).
 */
const basePath = process.env.NEXT_BASE_PATH || undefined
const distDir = process.env.NEXT_DIST_DIR || undefined

const isDev = process.env.NODE_ENV !== 'production'

/** Origine d'une adresse (https://hote), ou rien si elle est vide ou invalide. */
const originOf = (url?: string) => {
  try {
    return url ? new URL(url).origin : ''
  } catch {
    return ''
  }
}

/**
 * Content-Security-Policy : le navigateur refuse tout ce qui ne vient pas d'une origine prévue.
 * - scripts : uniquement ceux du site ('unsafe-inline' reste nécessaire à Next.js et à l'admin Payload) ;
 * - connexions : le site, et le stockage Supabase (envoi direct du PDF depuis l'admin) ;
 * - cadres : vidéos YouTube seulement ; le site ne peut pas être intégré ailleurs ;
 * - formulaires : le site, la page de paiement Stripe et la connexion Google.
 */
const storageOrigins = [originOf(process.env.S3_ENDPOINT), originOf(process.env.S3_PUBLIC_URL)].filter(Boolean)
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  `connect-src 'self' ${storageOrigins.join(' ')}${isDev ? ' ws: wss:' : ''}`.trim(),
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com https://accounts.google.com",
  "frame-ancestors 'self'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ')

const nextConfig: NextConfig = {
  basePath,
  distDir,
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  // En-têtes de sécurité sur toutes les pages (protection contre l'intégration du site dans un autre site, etc.)
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
          { key: 'Content-Security-Policy', value: csp },
        ],
      },
    ]
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
