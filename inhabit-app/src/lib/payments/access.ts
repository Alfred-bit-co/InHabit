import type { Member, Order } from '@/payload-types'
import { extendAccess } from '../bookAccess'

/**
 * Accès d'un membre au livre, sous une forme simple à comparer et à enregistrer :
 * « aucun », « vie » (à vie), ou la date de fin (ISO).
 */
export type AccessState = string

type AccessOrder = Pick<Order, 'id' | 'status' | 'paidAt' | 'accessGrantedAt' | 'accessDays' | 'accessBefore' | 'refundedAt'>

export const readAccess = (m: Pick<Member, 'bookAccess' | 'bookAccessUntil'>): AccessState =>
  !m.bookAccess ? 'aucun' : m.bookAccessUntil ? new Date(m.bookAccessUntil).toISOString() : 'vie'

export const accessFields = (s: AccessState) => ({
  bookAccess: s !== 'aucun',
  bookAccessUntil: s === 'aucun' || s === 'vie' ? null : s,
})

/** Accès obtenu en ajoutant un achat (à vie si `days` est vide) payé à la date `at`. */
export const addPurchase = (s: AccessState, days: number | null | undefined, at: Date): AccessState =>
  s === 'vie' || !days ? 'vie' : extendAccess(s === 'aucun' ? null : s, days, at)

const time = (d?: string | null) => (d ? new Date(d).getTime() : 0)

/** Date à laquelle la commande a ouvert l'accès : sa validation par l'administrateur, sinon son paiement. */
const grantedAt = (o: AccessOrder) => time(o.accessGrantedAt || o.paidAt)

const replay = (base: AccessState, orders: AccessOrder[]) =>
  orders.reduce((s, o) => addPurchase(s, o.accessDays, new Date(grantedAt(o))), base)

/**
 * Accès d'un membre après le remboursement total de `refundedId`.
 *
 * `orders` : toutes ses commandes qui ont ouvert un accès (remboursées comprises).
 * On rejoue ses achats sans la commande remboursée : les autres commandes payées
 * gardent leur effet, avec la bonne date de fin.
 *
 * Renvoie null si l'accès a été modifié à la main (cadeau, presse, prolongation…) :
 * impossible de savoir ce qui vient de l'achat, c'est à l'administrateur de décider.
 */
export function accessAfterRefund(current: AccessState, orders: AccessOrder[], refundedId: Order['id']): AccessState | null {
  if (current === 'aucun') return 'aucun'

  let chain = [...orders].sort((a, b) => grantedAt(a) - grantedAt(b) || Number(a.id) - Number(b.id))
  // Achats déjà remboursés avant l'achat suivant : leur effet avait disparu, on repart de là
  for (let i = chain.length - 1; i > 0; i--) {
    const start = grantedAt(chain[i])
    if (chain.slice(0, i).every((o) => o.refundedAt && time(o.refundedAt) <= start)) {
      chain = chain.slice(i)
      break
    }
  }
  if (!chain.length) return null
  const base = chain[0].accessBefore || 'aucun'

  // L'accès constaté avant chaque achat doit s'expliquer par les achats précédents
  for (let i = 1; i < chain.length; i++) {
    const at = grantedAt(chain[i])
    const active = chain.slice(0, i).filter((o) => !o.refundedAt || time(o.refundedAt) > at)
    if (chain[i].accessBefore && chain[i].accessBefore !== replay(base, active)) return null
  }
  // … et l'accès actuel aussi
  if (current !== replay(base, chain.filter((o) => !o.refundedAt))) return null

  return replay(base, chain.filter((o) => o.id !== refundedId && !o.refundedAt && o.status === 'payee'))
}
