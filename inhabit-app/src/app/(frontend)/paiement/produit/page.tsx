/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { PayButton } from '@/components/payments/PayButton'
import { PayNotice } from '@/components/payments/PayNotice'
import { SaleTermsLink } from '@/components/payments/SaleTermsLink'
import { requireMember } from '@/lib/member'
import { isProductPayable, memberProductPath, memberProductPayPath, ownsProduct } from '@/lib/memberProducts'
import { getPayloadClient, isMedia, mediaAlt, mediaUrl } from '@/lib/payload'
import { formatMoney } from '@/lib/payments/money'
import { paymentsEnabled } from '@/lib/payments/provider'
import { payMemberProduct } from '../actions'

export const metadata: Metadata = { title: 'Débloquer un produit', robots: { index: false } }
export const dynamic = 'force-dynamic'

/**
 * Page de paiement d'un produit payant de l'espace membre (on y arrive en touchant une carte à cadenas).
 * Le prix est relu dans l'admin ; la carte bancaire est saisie chez le prestataire, jamais ici.
 */
export default async function ProductCheckoutPage({ searchParams }: { searchParams: Promise<{ id?: string; paiement?: string }> }) {
  const { id = '', paiement } = await searchParams
  if (!/^\d+$/.test(id)) redirect('/espace-membre/produits')
  const member = await requireMember(memberProductPayPath(Number(id)))
  const payload = await getPayloadClient()
  const [product, space, pending] = await Promise.all([
    payload.findByID({
      collection: 'member-products',
      id,
      depth: 1,
      disableErrors: true,
      select: { title: true, summary: true, image: true, access: true, kind: true, priceAmount: true, currency: true, published: true },
    }),
    payload.findGlobal({ slug: 'member-space', depth: 0 }),
    payload.count({
      collection: 'orders',
      where: { and: [{ member: { equals: member.id } }, { memberProduct: { equals: Number(id) } }, { status: { equals: 'a-valider' } }] },
    }),
  ])
  if (!product || !product.published) redirect('/espace-membre/produits')
  if (product.kind === 'lecture') redirect('/espace-membre/abonnement')
  if (await ownsProduct(member, product)) redirect(memberProductPath(product.id))

  const payable = paymentsEnabled() && isProductPayable(product)
  const price = payable ? formatMoney(product.priceAmount, product.currency) : null
  const manual = space.manualValidation !== false
  const delay = space.validationDelay?.trim() || '2 à 3 jours'
  const toValidate = pending.totalDocs > 0

  return (
    <section className="section-tight">
      <div className="container">
        <Link href="/espace-membre/produits" className="back-link">
          ← Tous les produits
        </Link>

        <div className="checkout">
          <div className="checkout-main">
            <span className="eyebrow">Produit payant</span>
            <h1 className="checkout-title">{product.title}</h1>
            {product.summary && <p className="lead">{product.summary}</p>}

            <PayNotice status={paiement} />

            {toValidate ? (
              <div className="checkout-block">
                <p className="form-status ok" role="status" style={{ margin: 0 }}>
                  Paiement reçu : il doit être vérifié et validé par l’administrateur. Comptez{' '}
                  <strong>{delay} maximum</strong> ; vous recevrez un email dès que ce produit sera débloqué.
                </p>
              </div>
            ) : payable ? (
              <div className="checkout-block">
                <h2 className="checkout-block-title">
                  <span className="checkout-num">1</span> Paiement par carte bancaire
                </h2>
                <p className="muted" style={{ marginTop: 0 }}>
                  Visa, Mastercard et cartes bancaires acceptées. Vous saisirez votre carte sur la page sécurisée de
                  notre prestataire de paiement, puis vous reviendrez automatiquement sur le site.
                </p>
                <form action={payMemberProduct}>
                  <input type="hidden" name="product" value={product.id} />
                  <PayButton className="btn btn-accent checkout-pay-btn">
                    <LockIcon /> Payer {price} par carte
                  </PayButton>
                </form>
                <p className="form-note pay-secure">
                  <LockIcon /> Paiement chiffré et sécurisé (3D Secure). Vos numéros de carte ne passent jamais par ce
                  site.
                </p>
                <SaleTermsLink />
                <h2 className="checkout-block-title" style={{ marginTop: 24 }}>
                  <span className="checkout-num">2</span> Déblocage
                </h2>
                <p className="muted" style={{ margin: 0 }}>
                  {manual
                    ? `Après le paiement, il doit être vérifié et validé par l’administrateur : comptez ${delay} maximum. Vous recevez un email dès que le produit est débloqué.`
                    : 'Dès le paiement confirmé, le produit est débloqué dans votre espace membre.'}
                </p>
              </div>
            ) : (
              <div className="checkout-block">
                <p className="muted" style={{ margin: 0 }}>
                  Le paiement en ligne de ce produit ouvre très bientôt. Pour l’obtenir dès maintenant,{' '}
                  <Link href="/a-propos#contact">écrivez-nous</Link>.
                </p>
              </div>
            )}
          </div>

          <aside className="checkout-summary" aria-label="Récapitulatif">
            {isMedia(product.image) && (
              <img className="checkout-cover" src={mediaUrl(product.image, 'card') ?? ''} alt={mediaAlt(product.image, product.title)} />
            )}
            <span className="eyebrow">Votre achat</span>
            <strong className="checkout-summary-name">{product.title}</strong>
            {price && (
              <div className="checkout-total">
                <span>Total</span>
                <strong>{price}</strong>
              </div>
            )}
            <span className="form-note" style={{ margin: 0 }}>
              Paiement unique, rattaché à votre compte ({member.email}).
            </span>
          </aside>
        </div>
      </div>
    </section>
  )
}

function LockIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  )
}
