/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next'
import Link from 'next/link'
import { Countdown } from '@/components/Countdown'
import { PreorderForm } from '@/components/forms/PreorderForm'
import { formatMoney } from '@/lib/payments/money'
import { getPayloadClient, isMedia, mediaAlt, mediaUrl } from '@/lib/payload'
import { computePreorder } from '@/lib/preorder'

export const metadata: Metadata = {
  title: 'Précommande du livre CONCEPT',
  description: 'Précommandez le livre CONCEPT au tarif de lancement.',
  robots: { index: false },
}

// Toujours à jour : le prix et le compte à rebours viennent de l'admin
export const dynamic = 'force-dynamic'

export default async function PreorderPage() {
  const payload = await getPayloadClient()
  const [campaign, book] = await Promise.all([
    payload.findGlobal({ slug: 'preorder-campaign', depth: 0 }),
    payload.findGlobal({ slug: 'book', depth: 1 }),
  ])
  const offer = computePreorder(campaign)
  const cover = (book.editions ?? []).map((e) => e.cover).find(isMedia) ?? (isMedia(book.cover) ? book.cover : null)

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="eyebrow">Précommande</span>
          <h1>Précommandez {book.title || 'CONCEPT'}</h1>
          <p className="lead">Tarif de lancement exclusif, réservé à la durée du compte à rebours.</p>
        </div>
      </section>

      <section className="section-tight">
        <div className="container split" style={{ alignItems: 'start' }}>
          <div className="preorder-offer">
            {cover && (
              <img src={mediaUrl(cover, 'card') ?? ''} alt={mediaAlt(cover, 'Livre CONCEPT')} className="preorder-cover" />
            )}
            <div className="preorder-prices">
              <span className="preorder-badge">−{offer.percent} %</span>
              <p className="preorder-old">
                <s aria-label="Ancien prix">{formatMoney(offer.regular, offer.currency)}</s>
              </p>
              <p className="preorder-new">{formatMoney(offer.sale, offer.currency)}</p>
              <p className="muted">par exemplaire, prix de précommande</p>
            </div>
            {offer.live && offer.endsAt && (
              <div>
                <p className="muted" style={{ marginBottom: 8 }}>
                  L’offre se termine dans
                </p>
                <Countdown endsAt={offer.endsAt} serverNow={new Date().toISOString()} compact />
              </div>
            )}
          </div>

          <div className="panel">
            {offer.live ? (
              <PreorderForm unitPrice={offer.sale} currency={offer.currency} />
            ) : (
              <div>
                <h2 style={{ fontSize: 'clamp(1.5rem, 2.6vw, 2rem)' }}>
                  {offer.started && !offer.scheduled ? 'L’offre de précommande est terminée' : 'La précommande n’est pas encore ouverte'}
                </h2>
                <p className="muted" style={{ margin: '12px 0 24px' }}>
                  Pour toute question sur le livre, écrivez-nous.
                </p>
                <Link href="/a-propos#contact" className="btn btn-dark">
                  Nous contacter <span className="arrow">→</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  )
}
