/**
 * Cookies de session réservés au HTTPS dès que le site est servi en HTTPS
 * (production, préversions Vercel). En local (http://localhost), ils restent utilisables.
 */
export const secureCookies = () => (process.env.NEXT_PUBLIC_SERVER_URL || '').startsWith('https://')
