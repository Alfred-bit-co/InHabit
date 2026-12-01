import { createHmac, timingSafeEqual } from 'crypto'

/** Durée de validité du lien de paiement envoyé par email. */
export const COACHING_LINK_DAYS = 14

/**
 * Lien de paiement signé pour une réservation d'accompagnement :
 * - impossible de deviner le lien d'une autre réservation sans le secret du site ;
 * - la date d'expiration fait partie de la signature : la modifier rend le lien invalide.
 * Forme du jeton : « <expiration en secondes>.<signature> ».
 * Un nouveau lien part quand la réservation repasse de « Nouvelle » à « Confirmée » dans l'admin.
 */
function sign(bookingId: string, exp: number) {
  const secret = process.env.PAYLOAD_SECRET
  if (!secret) throw new Error('PAYLOAD_SECRET manquant')
  return createHmac('sha256', secret).update(`coaching-v2:${bookingId}:${exp}`).digest('base64url')
}

export function coachingPayToken(bookingId: string | number, now = Date.now()) {
  const exp = Math.floor(now / 1000) + COACHING_LINK_DAYS * 86_400
  return `${exp}.${sign(String(bookingId), exp)}`
}

export function verifyCoachingPayToken(bookingId: unknown, token: unknown, now = Date.now()) {
  if (typeof bookingId !== 'string' || typeof token !== 'string') return false
  const match = /^(\d{10})\.([\w-]{43})$/.exec(token)
  if (!match || !/^\d+$/.test(bookingId)) return false
  const exp = Number(match[1])
  const expected = Buffer.from(sign(bookingId, exp))
  const given = Buffer.from(match[2])
  return expected.length === given.length && timingSafeEqual(expected, given) && exp * 1000 > now
}

export const coachingPayUrl = (bookingId: string | number) => {
  const base = (process.env.NEXT_PUBLIC_SERVER_URL || '').replace(/\/$/, '')
  return `${base}/paiement/accompagnement?ref=${bookingId}&k=${coachingPayToken(bookingId)}`
}
