import { cache } from 'react'
import type { Member, MemberProduct } from '@/payload-types'
import { hasBookAccess } from './bookAccess'
import { isBookFree } from './bookFree'
import { getPayloadClient, isMedia, mediaAlt, mediaUrl } from './payload'
import { formatMoney, isCurrency } from './payments/money'

/** « ouvert » : accessible ; « verrouille » : payant, pas encore acheté ; « validation » : payé, en attente de l'administrateur. */
export type ProductState = 'ouvert' | 'verrouille' | 'validation'

export type CatalogItem = {
  key: string
  id: number | null
  title: string
  summary: string | null
  image: { src: string; alt: string } | null
  access: 'gratuit' | 'payant'
  kind: MemberProduct['kind']
  price: string | null
  state: ProductState
  /** Où mène un clic : le contenu s'il est ouvert, sinon la page de paiement. */
  href: string
}

const bookFreeCached = cache(async () => isBookFree(await getPayloadClient()))

/** Ce membre peut-il lire le livre (accès payé en cours, ou livre offert à tous) ? */
export async function canReadBook(member: Pick<Member, 'bookAccess' | 'bookAccessUntil'> | null) {
  if (!member) return false
  return hasBookAccess(member) || (await bookFreeCached())
}

const relId = (v: number | { id: number } | null | undefined) => (v && typeof v === 'object' ? v.id : (v ?? null))

export const memberProductPayPath = (id: number) => `/paiement/produit?${new URLSearchParams({ id: String(id) })}`
export const memberProductPath = (id: number) => `/espace-membre/produits/${id}`

/** Le produit est-il payable par carte (prix et devise renseignés) ? */
export const isProductPayable = (p: Pick<MemberProduct, 'access' | 'kind' | 'priceAmount' | 'currency'>) =>
  p.access === 'payant' && p.kind !== 'lecture' && Boolean(p.priceAmount && p.priceAmount > 0 && isCurrency(p.currency))

/** Le membre a-t-il débloqué ce produit (gratuit, offert ou payé et validé) ? */
export async function ownsProduct(member: Member, p: Pick<MemberProduct, 'id' | 'access' | 'kind'>) {
  if (p.access === 'gratuit') return true
  if (p.kind === 'lecture') return canReadBook(member)
  return (member.unlockedProducts ?? []).some((r) => relId(r) === p.id)
}

/**
 * Tous les produits de l'espace membre, gratuits et payants, avec leur état pour ce membre.
 * Sans produit enregistré dans l'admin : la lecture en ligne du livre (payante).
 */
export const getCatalog = cache(async (member: Member): Promise<CatalogItem[]> => {
  const payload = await getPayloadClient()
  const [{ docs }, book, pending] = await Promise.all([
    payload.find({
      collection: 'member-products',
      where: { published: { equals: true } },
      sort: ['order', 'createdAt'],
      limit: 100,
      depth: 1,
      pagination: false,
      // Jamais le contenu ni le lien : seulement ce qui s'affiche sur la carte
      select: { title: true, summary: true, image: true, access: true, kind: true, priceAmount: true, currency: true },
    }),
    payload.findGlobal({ slug: 'book', depth: 1 }),
    payload.find({
      collection: 'orders',
      where: { and: [{ member: { equals: member.id } }, { status: { equals: 'a-valider' } }] },
      limit: 50,
      depth: 0,
      pagination: false,
      select: { memberProduct: true, grantsBookAccess: true },
    }),
  ])
  const bookPending = pending.docs.some((o) => o.grantsBookAccess)
  const productPending = new Set(pending.docs.map((o) => relId(o.memberProduct)).filter(Boolean))
  const bookTitle = book.title || 'CONCEPT'
  const bookImage = isMedia(book.cover) ? { src: mediaUrl(book.cover, 'card') ?? '', alt: mediaAlt(book.cover, bookTitle) } : null

  const products: Pick<MemberProduct, 'id' | 'title' | 'summary' | 'image' | 'access' | 'kind' | 'priceAmount' | 'currency'>[] =
    docs.length
      ? docs
      : [{ id: 0, title: `Lecture en ligne — ${bookTitle}`, summary: book.pitch ?? null, image: null, access: 'payant', kind: 'lecture' }]

  return Promise.all(
    products.map(async (p): Promise<CatalogItem> => {
      const lecture = p.kind === 'lecture'
      const owned = await ownsProduct(member, p)
      const state: ProductState = owned ? 'ouvert' : (lecture ? bookPending : productPending.has(p.id)) ? 'validation' : 'verrouille'
      const openHref = lecture ? '/espace-membre/lecture' : memberProductPath(p.id)
      const payHref = lecture ? '/espace-membre/abonnement' : memberProductPayPath(p.id)
      return {
        key: p.id ? String(p.id) : 'livre',
        id: p.id || null,
        title: p.title,
        summary: p.summary ?? null,
        image: isMedia(p.image) ? { src: mediaUrl(p.image, 'card') ?? '', alt: mediaAlt(p.image, p.title) } : lecture ? bookImage : null,
        access: p.access,
        kind: p.kind,
        price: p.access === 'gratuit' ? 'Gratuit' : isProductPayable(p) ? formatMoney(p.priceAmount, p.currency) : null,
        state,
        href: state === 'ouvert' ? openHref : payHref,
      }
    }),
  )
})

/** Paiements de ce membre en attente de validation (pour le message d'information). */
export const getPendingValidation = cache(async (member: Member) => {
  const payload = await getPayloadClient()
  const [{ docs }, space] = await Promise.all([
    payload.find({
      collection: 'orders',
      where: { and: [{ member: { equals: member.id } }, { status: { equals: 'a-valider' } }] },
      sort: '-paidAt',
      limit: 20,
      depth: 0,
      pagination: false,
      select: { label: true, reference: true, paidAt: true },
    }),
    payload.findGlobal({ slug: 'member-space', depth: 0 }),
  ])
  return { orders: docs, delay: space.validationDelay?.trim() || '2 à 3 jours' }
})
