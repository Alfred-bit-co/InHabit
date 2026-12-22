import { createHmac } from 'crypto'
import type { Payload } from 'payload'

/**
 * Limiteur d'abus partagé par tous les serveurs (les compteurs sont en base, pas en mémoire :
 * sur Vercel, chaque instance a sa propre mémoire).
 *
 * Une tentative = une ligne de « rate-limits ». La clé est une empreinte HMAC de l'adresse IP
 * ou de l'email (jamais la valeur en clair, RGPD) ; les lignes de plus de 2 jours sont effacées.
 */

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

export type Window = { max: number; windowMs: number }

/** Durée de conservation des compteurs : au moins la plus longue fenêtre utilisée. */
const KEEP_MS = 2 * DAY

const fingerprint = (value: string) => {
  const secret = process.env.PAYLOAD_SECRET
  if (!secret) throw new Error('PAYLOAD_SECRET manquant')
  return createHmac('sha256', secret).update(`rate:${value}`).digest('base64url').slice(0, 32)
}

/** Adresse IP du visiteur. Sur Vercel, ces en-têtes sont posés par Vercel lui-même (non falsifiables). */
export function clientIp(h: Headers | null | undefined): string {
  if (!h) return ''
  const real = h.get('x-real-ip')?.trim()
  if (real) return real
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || ''
}

/**
 * Adresse IP de la requête en cours : celle de la requête Payload (API REST), sinon celle de la
 * requête Next (action serveur, page). Chaîne vide hors requête (scripts, tests) : pas de limite par IP.
 */
export async function requestIp(h?: Headers | null): Promise<string> {
  const direct = clientIp(h)
  if (direct) return direct
  try {
    const { headers } = await import('next/headers')
    return clientIp(await headers())
  } catch {
    return ''
  }
}

export type Verdict = { ok: boolean; count: number }

/**
 * Compte une tentative pour `scope` + `id` si toutes les fenêtres le permettent.
 * `count` : nombre de tentatives dans la plus longue fenêtre, celle-ci comprise.
 * Sans identifiant (IP inconnue), la tentative est toujours acceptée.
 */
export async function consume(
  payload: Payload,
  scope: string,
  id: string,
  windows: Window[],
  now = Date.now(),
): Promise<Verdict> {
  if (!id) return { ok: true, count: 0 }
  const key = `${scope}:${fingerprint(id)}`
  const sorted = [...windows].sort((a, b) => a.windowMs - b.windowMs)
  let count = 0
  for (const w of sorted) {
    const { totalDocs } = await payload.count({
      collection: 'rate-limits',
      where: { and: [{ key: { equals: key } }, { createdAt: { greater_than: new Date(now - w.windowMs).toISOString() } }] },
      overrideAccess: true,
    })
    count = totalDocs
    if (totalDocs >= w.max) return { ok: false, count }
  }
  await payload.create({ collection: 'rate-limits', data: { key }, overrideAccess: true, depth: 0 })
  // Ménage de temps en temps (sans bloquer la réponse en cas d'échec)
  if (Math.random() < 0.02) {
    await payload
      .delete({
        collection: 'rate-limits',
        where: { createdAt: { less_than: new Date(now - KEEP_MS).toISOString() } },
        overrideAccess: true,
      })
      .catch(() => undefined)
  }
  return { ok: true, count: count + 1 }
}

/* ───────────── Réglages ───────────── */

/**
 * Connexion (administrateurs et membres), par adresse IP.
 * Le blocage du compte par Payload n'arrive qu'après 50 échecs : une seule adresse IP
 * (20 essais par jour au plus) ne peut donc plus bloquer le compte de l'administrateur.
 */
export const LOGIN_LIMITS: Window[] = [
  { max: 10, windowMs: 15 * MINUTE },
  { max: 20, windowMs: DAY },
]
export const ACCOUNT_LOCK = { maxLoginAttempts: 50, lockTime: 30 * MINUTE }

/** « Mot de passe oublié » : par adresse IP et par email visé. */
export const FORGOT_IP_LIMITS: Window[] = [{ max: 5, windowMs: HOUR }]
export const FORGOT_EMAIL_LIMITS: Window[] = [{ max: 3, windowMs: HOUR }]

/** Création de compte membre, par adresse IP. */
export const REGISTER_LIMITS: Window[] = [{ max: 5, windowMs: HOUR }]

export const RATE_LIMITED_MESSAGE = 'Trop de tentatives depuis votre connexion. Réessayez dans quelques minutes.'
