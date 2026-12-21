import type { Payload } from 'payload'

/**
 * Anti-spam des formulaires publics :
 * 1. champ piège invisible (un robot le remplit, un humain jamais) ;
 * 2. minuteur : un humain met plus de 1,5 s à remplir un formulaire ;
 * 3. plafond d'envois (par adresse email et au total) sur une fenêtre de 10 minutes.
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

export type RateVerdict = 'ok' | 'email' | 'global'

export const RATE_MESSAGES: Record<Exclude<RateVerdict, 'ok'>, string> = {
  email: 'Vous avez déjà envoyé plusieurs demandes. Merci de patienter quelques minutes avant de réessayer.',
  global: 'Beaucoup de demandes en ce moment. Merci de réessayer dans quelques minutes.',
}

export async function checkRate(
  payload: Payload,
  collection: Slug,
  email: string,
  limits = { perEmail: 3, global: 40 },
  now = Date.now(),
): Promise<RateVerdict> {
  const since = new Date(now - WINDOW_MS).toISOString()
  const base = { createdAt: { greater_than: since } }
  const count = (where: object) =>
    payload.count({ collection, where: where as never, overrideAccess: true }).then((r) => r.totalDocs)

  if (email) {
    const byEmail = await count({ and: [base, { email: { equals: email } }] })
    if (byEmail >= limits.perEmail) return 'email'
  }
  const all = await count(base)
  return all >= limits.global ? 'global' : 'ok'
}
