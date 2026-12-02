import { randomBytes } from 'crypto'
import type { Payload } from 'payload'
import type { Member, Order } from '@/payload-types'
import { accessAfterRefund, accessFields, addPurchase, readAccess } from './access'
import { type Tx, withPaymentLock } from './lock'
import { formatMoney, fromMinorUnits, toMinorUnits } from './money'
import type { RefundSummary, SessionSummary } from './provider'

/** Référence lisible : INH-20261123-7F3K2Q */
export function newOrderReference() {
  const d = new Date()
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  const rand = randomBytes(4).toString('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase()
  return `INH-${date}-${rand}`
}

const relId = (rel: number | { id: number } | null | undefined) => (typeof rel === 'object' ? rel?.id : rel)

/** Identifiants d'une liste de relations (identifiants seuls, ou documents). */
const relIds = (rels: (number | { id: number })[] | null | undefined) =>
  (rels ?? []).map((r) => (typeof r === 'object' ? r.id : r))

/** Cette commande ouvre-t-elle un accès dans l'espace membre (lecture du livre, produit) ? */
const opensAccess = (o: Pick<Order, 'grantsBookAccess' | 'memberProduct'>) => Boolean(o.grantsBookAccess || o.memberProduct)

/** Réglage « Valider chaque paiement à la main » (activé par défaut). */
async function manualValidation(payload: Payload, tx: Tx) {
  try {
    const space = await payload.findGlobal({ slug: 'member-space', depth: 0, req: tx() })
    return space.manualValidation !== false
  } catch {
    return true
  }
}

/**
 * Ouvre l'accès acheté par une commande, pour le compte connecté lors de la commande
 * (jamais « par email » : ils ne sont pas vérifiés). Renvoie l'accès au livre constaté avant.
 */
async function grantAccess(payload: Payload, order: Order, tx: Tx, now: Date): Promise<string | undefined> {
  const memberId = relId(order.member)
  if (!memberId) return undefined
  const member = await payload.findByID({ collection: 'members', id: memberId, depth: 0, disableErrors: true, req: tx() })
  if (!member) return undefined
  let accessBefore: string | undefined
  const data: Partial<Member> = {}
  // Lecture en ligne (à vie, ou prolonger l'abonnement)
  if (order.grantsBookAccess) {
    accessBefore = readAccess(member)
    Object.assign(data, accessFields(addPurchase(accessBefore, order.accessDays, now)))
  }
  // Produit de l'espace membre
  const productId = relId(order.memberProduct)
  if (productId) {
    const owned = relIds(member.unlockedProducts)
    if (!owned.includes(productId)) data.unlockedProducts = [...owned, productId]
  }
  if (Object.keys(data).length) {
    await payload.update({ collection: 'members', id: memberId, depth: 0, req: tx(), data })
  }
  return accessBefore
}

/** Ajoute une ligne datée à la note interne, sans répéter une ligne déjà présente. */
function addNote(order: Pick<Order, 'note'>, text: string) {
  if (order.note?.includes(text)) return order.note
  const day = new Date().toISOString().slice(0, 10)
  return [order.note, `[${day}] ${text}`].filter(Boolean).join('\n')
}

/** La commande liée à une session : uniquement si c'est bien la session créée pour elle. */
async function findOrder(payload: Payload, s: SessionSummary, tx: Tx): Promise<Order | null> {
  const { docs } = await payload.find({
    collection: 'orders',
    where: { providerSessionId: { equals: s.sessionId } },
    limit: 1,
    depth: 0,
    req: tx(),
  })
  const order = docs[0]
  if (!order) return null
  if (s.orderId && String(order.id) !== s.orderId) {
    console.error('[paiement] session et commande ne correspondent pas', s.sessionId)
    return null
  }
  return order
}

/**
 * Valide une commande payée. Peut être appelée plusieurs fois sans effet de bord
 * (webhook + page de retour) : une commande déjà traitée, ou remboursée, n'est pas retraitée.
 * Attention : chez Stripe, une session remboursée reste « payée ».
 */
export function fulfillPaidSession(payload: Payload, s: SessionSummary): Promise<Order | null> {
  return withPaymentLock(payload, async (tx) => {
    const order = await findOrder(payload, s, tx)
    if (!order || !s.paid) return order
    if (order.paidAt || order.refundedAt || order.status === 'remboursee') return order

    // 1. Le montant et la devise encaissés doivent être ceux de la commande
    const expected = toMinorUnits(order.amount, order.currency)
    if (s.amountMinor !== expected || s.currency?.toLowerCase() !== order.currency.toLowerCase()) {
      console.error('[paiement] montant ou devise inattendus', order.reference)
      return payload.update({
        collection: 'orders',
        id: order.id,
        depth: 0,
        req: tx(),
        data: {
          note: addNote(
            order,
            `À VÉRIFIER : montant ou devise différents de la commande (reçu : ${s.amountMinor ?? '?'} ${s.currency ?? '?'}, attendu : ${expected} ${order.currency}, en plus petite unité). Commande non validée.`,
          ),
        },
      })
    }

    const now = new Date()
    let note = order.note
    let accessBefore: string | undefined

    // 2. Accès (lecture du livre, produit de l'espace membre) : ouvert tout de suite,
    //    ou après la validation de l'administrateur si le réglage le demande
    const toValidate = opensAccess(order) && (await manualValidation(payload, tx))
    const granted = opensAccess(order) && !toValidate
    if (granted) accessBefore = await grantAccess(payload, order, tx, now)

    // 3. Accompagnement : réservation réglée
    const bookingId = relId(order.coachingBooking)
    if (bookingId) {
      const booking = await payload.findByID({
        collection: 'coaching-bookings',
        id: bookingId,
        depth: 0,
        disableErrors: true,
        req: tx(),
      })
      if (booking) {
        if (booking.paymentStatus === 'payee' || booking.paymentStatus === 'autre' || booking.status !== 'confirmee') {
          note = addNote({ note }, 'À VÉRIFIER : réservation déjà réglée ou non confirmée au moment du paiement (remboursement à prévoir ?).')
        }
        await payload.update({
          collection: 'coaching-bookings',
          id: bookingId,
          data: { paymentStatus: 'payee' },
          depth: 0,
          req: tx(),
        })
      }
    }

    // 4. En dernier, marquer la commande payée (déclenche le reçu par email)
    const email = (order.email || s.email || '').toLowerCase() || null
    return payload.update({
      collection: 'orders',
      id: order.id,
      depth: 0,
      req: tx(),
      context: { validating: true },
      data: {
        status: toValidate ? 'a-valider' : 'payee',
        paidAt: now.toISOString(),
        accessGrantedAt: granted ? now.toISOString() : undefined,
        providerPaymentId: s.paymentId ?? undefined,
        email: email ?? undefined,
        customerName: order.customerName || s.customerName || undefined,
        shippingAddress: s.shipping || order.shippingAddress || undefined,
        accessBefore,
        note,
      },
    })
  })
}

/**
 * Validation d'un paiement par l'administrateur : ouvre l'accès, passe la commande en « Payée »
 * (le membre reçoit un email). Sans effet si la commande n'est plus « à valider ».
 */
export function validateOrder(payload: Payload, orderId: string | number): Promise<{ ok: true } | { ok: false; error: string }> {
  return withPaymentLock(payload, async (tx) => {
    const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, disableErrors: true, req: tx() })
    if (!order) return { ok: false, error: 'Commande introuvable.' }
    if (order.status !== 'a-valider' || order.refundedAt || !order.paidAt) {
      return { ok: false, error: 'Cette commande n’est pas (ou plus) en attente de validation.' }
    }
    const now = new Date()
    const accessBefore = await grantAccess(payload, order, tx, now)
    await payload.update({
      collection: 'orders',
      id: order.id,
      depth: 0,
      req: tx(),
      context: { validating: true },
      data: {
        status: 'payee',
        accessGrantedAt: now.toISOString(),
        accessBefore,
        note: addNote(order, 'Paiement vérifié et validé : accès ouvert.'),
      },
    })
    return { ok: true }
  })
}

/** Paiement abandonné ou refusé : on garde une trace sans toucher aux commandes déjà payées. */
export function markSessionClosed(payload: Payload, s: SessionSummary, status: 'expiree' | 'echouee') {
  return withPaymentLock(payload, async (tx) => {
    const order = await findOrder(payload, s, tx)
    if (!order || order.status !== 'en-attente') return
    await payload.update({ collection: 'orders', id: order.id, data: { status }, depth: 0, req: tx() })
  })
}

/**
 * La commande d'un remboursement : par l'identifiant du paiement, sinon (remboursement reçu
 * avant la confirmation du paiement) par les informations que le site a jointes au paiement.
 */
async function findRefundedOrder(payload: Payload, r: RefundSummary, tx: Tx): Promise<Order | null> {
  if (!r.paymentId) return null
  const { docs } = await payload.find({
    collection: 'orders',
    where: { providerPaymentId: { equals: r.paymentId } },
    limit: 1,
    depth: 0,
    req: tx(),
  })
  if (docs[0]) return docs[0]
  if (!r.orderId || !r.reference || !/^\d+$/.test(r.orderId)) return null
  const order = await payload.findByID({ collection: 'orders', id: r.orderId, depth: 0, disableErrors: true, req: tx() })
  return order && !order.providerPaymentId && order.reference === r.reference ? order : null
}

/**
 * Remboursement fait dans Stripe. Sans effet si le même événement revient.
 * - Partiel : une note sur la commande, l'administrateur décide.
 * - Total : commande « remboursée », accès ouvert par CETTE commande retiré,
 *   réservation d'accompagnement annulée.
 */
export function refundOrder(payload: Payload, r: RefundSummary): Promise<Order | null> {
  return withPaymentLock(payload, async (tx) => {
    const order = await findRefundedOrder(payload, r, tx)
    if (!order || order.refundedAt) return order

    const amount = fromMinorUnits(r.refundedMinor, r.currency)
    if (!r.full) {
      // `refundedMinor` est le total remboursé jusqu'ici : un événement ancien ou répété n'ajoute rien
      if (amount <= (order.refundedAmount ?? 0)) return order
      return payload.update({
        collection: 'orders',
        id: order.id,
        depth: 0,
        req: tx(),
        data: {
          refundedAmount: amount,
          note: addNote(
            order,
            `Remboursement partiel dans Stripe : ${formatMoney(amount, r.currency)} remboursés au total sur ${formatMoney(order.amount, order.currency)}. Accès et réservation inchangés : à vous de décider.`,
          ),
        },
      })
    }

    let note = order.note

    // 1. Accès au livre : on retire seulement ce que cette commande avait ouvert
    //    (rien si le paiement attendait encore la validation de l'administrateur)
    const memberId = relId(order.member)
    const hadAccess = order.status === 'payee' && Boolean(order.paidAt)
    if (order.grantsBookAccess && hadAccess && memberId) {
      const member = await payload.findByID({ collection: 'members', id: memberId, depth: 0, disableErrors: true, req: tx() })
      if (member) {
        const { docs } = await payload.find({
          collection: 'orders',
          where: {
            and: [
              { member: { equals: memberId } },
              { grantsBookAccess: { equals: true } },
              { paidAt: { exists: true } },
              // Seulement les commandes qui ont réellement ouvert l'accès (pas celles restées « à valider »)
              { accessBefore: { exists: true } },
            ],
          },
          pagination: false,
          depth: 0,
          req: tx(),
        })
        const current = readAccess(member)
        const next = accessAfterRefund(current, docs, order.id)
        if (next === null) {
          note = addNote(
            { note },
            'À VÉRIFIER : l’accès au livre de ce membre a été modifié à la main, il n’a donc pas été retiré automatiquement. Vérifiez sa fiche.',
          )
        } else if (next !== current) {
          await payload.update({ collection: 'members', id: memberId, data: accessFields(next), depth: 0, req: tx() })
        }
      }
    }

    // 1 bis. Produit de l'espace membre : retiré, sauf s'il est payé par une autre commande
    const productId = relId(order.memberProduct)
    if (productId && hadAccess && memberId) {
      const [member, others] = [
        await payload.findByID({ collection: 'members', id: memberId, depth: 0, disableErrors: true, req: tx() }),
        await payload.count({
          collection: 'orders',
          where: {
            and: [
              { member: { equals: memberId } },
              { memberProduct: { equals: productId } },
              { status: { equals: 'payee' } },
              { id: { not_equals: order.id } },
            ],
          },
          req: tx(),
        }),
      ]
      const owned = relIds(member?.unlockedProducts)
      if (member && !others.totalDocs && owned.includes(productId)) {
        await payload.update({
          collection: 'members',
          id: memberId,
          depth: 0,
          req: tx(),
          data: { unlockedProducts: owned.filter((id) => id !== productId) },
        })
      }
    }

    // 2. Accompagnement : réservation annulée, sauf si elle est réglée autrement
    const bookingId = relId(order.coachingBooking)
    if (bookingId) {
      const [booking, others] = [
        await payload.findByID({ collection: 'coaching-bookings', id: bookingId, depth: 0, disableErrors: true, req: tx() }),
        await payload.count({
          collection: 'orders',
          where: {
            and: [{ coachingBooking: { equals: bookingId } }, { status: { equals: 'payee' } }, { id: { not_equals: order.id } }],
          },
          req: tx(),
        }),
      ]
      if (others.totalDocs || booking?.paymentStatus === 'autre') {
        note = addNote({ note }, 'Réservation conservée : elle est réglée par un autre paiement.')
      } else if (booking) {
        await payload.update({
          collection: 'coaching-bookings',
          id: bookingId,
          data: { paymentStatus: 'remboursee', status: 'annulee' },
          depth: 0,
          req: tx(),
          // Pas d'email « votre demande n'a pas pu être retenue » : c'est un remboursement
          context: { skipStatusMail: true },
        })
      }
    }

    return payload.update({
      collection: 'orders',
      id: order.id,
      depth: 0,
      req: tx(),
      context: { validating: true },
      data: {
        status: 'remboursee',
        refundedAt: new Date().toISOString(),
        refundedAmount: amount,
        providerPaymentId: order.providerPaymentId || r.paymentId || undefined,
        note: addNote({ note }, `Remboursement total dans Stripe : ${formatMoney(amount, r.currency)}.`),
      },
    })
  })
}
