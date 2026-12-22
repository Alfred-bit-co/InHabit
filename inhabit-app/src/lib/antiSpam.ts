import type { Payload } from 'payload'
import { consume, DAY, type Window } from './rateLimit'

/**
 * Anti-spam des formulaires publics :
 * 1. champ piège invisible (un robot le remplit, un humain jamais) ;
 * 2. minuteur : un humain met plus de 1,5 s à remplir un formulaire ;
 * 3. plafond d'envois par adresse email (10 minutes) et par adresse IP (lib/rateLimit.ts).
 */

/** Nom volontairement neutre : un nom comme « website » ou « url » est rempli par l'autofill des navigateurs. */
export const HP_FIELD = 'nm_chk_77'
export const TIMER_FIELD = '_t'
export const MIN_FILL_MS = 1500
export const WINDOW_MS = 10 * 60_000

export type BotReason = 'champ-piege' | 'trop-rapide'

const val = (fd: FormData, key: string) => String(fd.get(key) ?? '').trim()

export function looksLikeBot(fd: FormData, now = Date.now()): BotReason | null {
  if (val(fd, HP_FIELD) !== '') return 'champ-piege'
  const t = Number(val(fd, TIMER_FIELD))
  // Pas de minuteur (JavaScript coupé) : on ne bloque pas.
  // Écart négatif = horloge du téléphone en avance sur celle du serveur : ce n'est pas un robot, on ne bloque pas.
  const elapsed = now - t
  if (Number.isFinite(t) && t > 0 && elapsed >= 0 && elapsed < MIN_FILL_MS) return 'trop-rapide'
  return null
}

type Slug = 'contact-messages' | 'topic-suggestions' | 'coaching-bookings' | 'appointments' | 'book-preorders'

export type RateVerdict = 'ok' | 'email' | 'ip'

export const RATE_MESSAGES: Record<Exclude<RateVerdict, 'ok'>, string> = {
  email: 'Vous avez déjà envoyé plusieurs demandes. Merci de patienter quelques minutes avant de réessayer.',
  ip: 'Vous avez déjà envoyé plusieurs demandes. Merci de réessayer un peu plus tard.',
}

/**
 * Envois par adresse IP, par formulaire. Les rendez-vous sont confirmés automatiquement :
 * leur plafond est plus bas, pour qu'un robot ne puisse pas réserver tous les créneaux.
 */
export const IP_LIMITS: Record<Slug, Window[]> = {
  'contact-messages': [{ max: 5, windowMs: WINDOW_MS }, { max: 20, windowMs: DAY }],
  'topic-suggestions': [{ max: 5, windowMs: WINDOW_MS }, { max: 20, windowMs: DAY }],
  'coaching-bookings': [{ max: 3, windowMs: WINDOW_MS }, { max: 6, windowMs: DAY }],
  appointments: [{ max: 2, windowMs: DAY }],
  'book-preorders': [{ max: 5, windowMs: WINDOW_MS }, { max: 20, windowMs: DAY }],
}

/**
 * Plafond d'envois : 3 par adresse email en 10 minutes, puis la limite par adresse IP.
 * Il n'y a plus de plafond global qui bloquerait tout le monde (un robot pouvait l'atteindre
 * exprès pour fermer les formulaires) : voir `confirmationsPaused` pour les emails.
 */
export async function checkRate(
  payload: Payload,
  collection: Slug,
  email: string,
  ip: string,
  perEmail = 3,
  now = Date.now(),
): Promise<RateVerdict> {
  if (email) {
    const since = new Date(now - WINDOW_MS).toISOString()
    const { totalDocs } = await payload.count({
      collection,
      where: { and: [{ createdAt: { greater_than: since } }, { email: { equals: email } }] } as never,
      overrideAccess: true,
    })
    if (totalDocs >= perEmail) return 'email'
  }
  const verdict = await consume(payload, `form:${collection}`, ip, IP_LIMITS[collection], now)
  return verdict.ok ? 'ok' : 'ip'
}

/** Au-delà de ce nombre d'envois en 10 minutes, la demande est enregistrée mais l'accusé de réception ne part pas. */
export const CONFIRMATION_CEILING = 40

/**
 * Trop d'envois en même temps (attaque probable) ? Les demandes restent enregistrées et
 * l'administrateur est prévenu, mais le site n'envoie plus d'accusés de réception :
 * il ne sert pas à envoyer des emails en masse à des adresses choisies par un robot.
 */
export async function confirmationsPaused(payload: Payload, collection: Slug, now = Date.now()) {
  const since = new Date(now - WINDOW_MS).toISOString()
  const { totalDocs } = await payload.count({
    collection,
    where: { createdAt: { greater_than: since } } as never,
    overrideAccess: true,
  })
  return totalDocs >= CONFIRMATION_CEILING
}
