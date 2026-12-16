/**
 * Offre de précommande du livre : calculs partagés par l'accueil, la page /precommande
 * et l'action serveur (le prix n'est JAMAIS pris dans le formulaire du visiteur).
 */

export const PREORDER_MAX_QTY = 20

type CampaignLike = {
  active?: boolean | null
  startedAt?: string | null
  durationHours?: number | null
  regularPrice?: number | null
  discountPercent?: number | null
  currency?: string | null
}

export type PreorderOffer = {
  /** Compte à rebours lancé ET pas encore terminé. */
  live: boolean
  /** Lancé dans l'admin (même si programmé ou terminé). */
  started: boolean
  /** Programmé : la date de début n'est pas encore arrivée. */
  scheduled: boolean
  endsAt: string | null
  regular: number
  sale: number
  percent: number
  currency: string
}

/** Prix en centimes pour éviter les erreurs d'arrondi : 39,99 € −25 % = 29,99 €. */
export const salePrice = (regular: number, percent: number) =>
  Math.round((Math.round(regular * 100) * (100 - percent)) / 100) / 100

export function computePreorder(c: CampaignLike, now = Date.now()): PreorderOffer {
  const percent = Math.min(90, Math.max(1, c.discountPercent ?? 25))
  const regular = Math.max(0, c.regularPrice ?? 0)
  const start = c.startedAt ? new Date(c.startedAt).getTime() : NaN
  const hours = Math.max(1, c.durationHours ?? 48)
  const started = Boolean(c.active) && Number.isFinite(start)
  const end = started ? start + hours * 3_600_000 : NaN
  return {
    live: started && start <= now && end > now,
    scheduled: started && start > now,
    started,
    endsAt: started ? new Date(end).toISOString() : null,
    regular,
    sale: salePrice(regular, percent),
    percent,
    currency: c.currency || 'eur',
  }
}
