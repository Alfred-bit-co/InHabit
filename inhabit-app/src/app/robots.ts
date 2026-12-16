import type { MetadataRoute } from 'next'

/** Règles pour les robots d'indexation (/robots.txt) : tout le site sauf l'admin, l'API et les pages privées (paiement, espace membre). */
const BASE = (process.env.NEXT_PUBLIC_SERVER_URL || 'https://in-habit.vercel.app').replace(/\/$/, '')

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api', '/paiement', '/espace-membre', '/telechargement', '/webhooks'] },
    sitemap: `${BASE}/sitemap.xml`,
  }
}
