/* eslint-disable @next/next/no-img-element */
import Link from 'next/link'
import type { Metadata } from 'next'
import { BookPages } from '@/components/BookPages'
import { PayNotice } from '@/components/payments/PayNotice'
import { ProductCard } from '@/components/ProductCard'
import { ProductsNav } from '@/components/ProductsNav'
import { RichText } from '@/components/RichText'
import { getPayloadClient, isMedia, mediaAlt, mediaUrl } from '@/lib/payload'
import { checkoutPath, isCardPayable } from '@/lib/payments/editions'
import { formatMoney } from '@/lib/payments/money'
import { paymentsEnabled } from '@/lib/payments/provider'

export async function generateMetadata(): Promise<Metadata> {
  const payload = await getPayloadClient()
  const book = await payload.findGlobal({ slug: 'book', depth: 0 })
  return { title: `Livre ${book.title || 'CONCEPT'}`, description: book.pitch || undefined }
}

export default async function BookPage({ searchParams }: { searchParams: Promise<{ paiement?: string }> }) {
  const { paiement } = await searchParams
  const payload = await getPayloadClient()
  const book = await payload.findGlobal({ slug: 'book', depth: 1 })
  const editions = book.editions ?? []
  const cardPayments = paymentsEnabled()
  const excerpts = (book.excerpts ?? []).filter((e) => isMedia(e.image))
  const preorder = book.preorderUrl?.trim() || null

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ProductsNav current="livre" />
        </div>
      </section>

      <section className="section-tight">
        <div className="container split">
          <div>
            {isMedia(book.cover) && (
              <img className="book-cover" src={mediaUrl(book.cover, 'large') ?? ''} alt={mediaAlt(book.cover, 'Couverture')} />
            )}
          </div>
          <div>
            <span className="eyebrow">Le livre</span>
            <h1 style={{ fontSize: 'clamp(3rem, 7vw, 5.6rem)' }}>{book.title || 'CONCEPT'}</h1>
            {book.subtitle && <p className="lead" style={{ color: 'var(--beige)' }}>{book.subtitle}</p>}
            {book.pitch && <p className="lead">{book.pitch}</p>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
              {preorder ? (
                <a href={preorder} className="btn btn-accent" target="_blank" rel="noopener noreferrer">
                  Précommander le livre <span className="arrow">↗</span>
                </a>
              ) : (
                <a href="#editions" className="btn btn-accent">
                  Commander le livre
                </a>
              )}
              {preorder && (
                <a href="#editions" className="btn btn-ghost">
                  Formats et prix
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {(book.presentation || book.contents) && (
        <section className="section">
          <div className="container grid grid-2" style={{ alignItems: 'start' }}>
            {book.presentation ? (
              <div>
                <span className="eyebrow">Présentation</span>
                <RichText data={book.presentation} />
              </div>
            ) : null}
            {book.contents ? (
              <div>
                <span className="eyebrow">Contenu et démarche</span>
                <RichText data={book.contents} />
              </div>
            ) : null}
          </div>
        </section>
      )}

      {excerpts.length > 0 && (
        <section className="section section-alt">
          <div className="container">
            <div className="section-head">
              <div>
                <span className="eyebrow">Extraits</span>
                <h2>Feuilleter quelques pages.</h2>
              </div>
            </div>
            <BookPages
              // Les dernières pages ajoutées dans l'admin en premier : les 3 plus récentes sont affichées
              pages={[...excerpts].reverse().map((e, i) => ({
                id: e.id ?? String(i),
                src: mediaUrl(e.image, 'large') ?? '',
                alt: mediaAlt(e.image, e.caption || `Page ${i + 1} du livre ${book.title || 'CONCEPT'}`),
                caption: e.caption,
              }))}
            />
          </div>
        </section>
      )}

      <section id="editions" className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Éditions disponibles</span>
              <h2>Formats et prix.</h2>
            </div>
          </div>
          <PayNotice status={paiement} />
          {editions.length ? (
            <div className="product-grid">
              {editions.map((ed) => {
                const buy = cardPayments && isCardPayable(ed) && ed.id ? checkoutPath(ed.id) : null
                const soon = ed.available === false
                const cardSoon = !soon && !cardPayments && isCardPayable(ed)
                // Édition numérique payable : la carte mène à la commande (compte, paiement, espace membre).
                // Édition papier : la carte mène au site de précommande.
                const paper = !ed.digitalAccess
                const href = soon ? null : buy && ed.digitalAccess ? buy : paper && preorder ? preorder : buy
                return (
                  <ProductCard
                    key={ed.id}
                    href={href}
                    cursor={href === preorder ? 'Précommander' : 'Commander'}
                    title={ed.name}
                    subtitle={ed.format}
                    image={isMedia(ed.cover) ? { src: mediaUrl(ed.cover, 'card') ?? '', alt: mediaAlt(ed.cover, ed.name) } : null}
                    price={ed.price || (ed.payByCard && ed.priceAmount ? formatMoney(ed.priceAmount, ed.currency) : null)}
                    note={
                      ed.digitalAccess
                        ? ed.accessDays
                          ? `Espace membre : ${ed.accessDays} jours de lecture en ligne`
                          : 'Espace membre : lecture en ligne à vie'
                        : null
                    }
                    actions={
                      soon ? (
                        <span className="tag tag-neutral">Bientôt disponible</span>
                      ) : (
                        <>
                          {buy && (
                            <Link href={buy} className="btn btn-accent btn-sm" aria-label={`Commander ${ed.name} et payer par carte`}>
                              <CardIcon /> {ed.digitalAccess ? 'Acheter et lire en ligne' : 'Payer par carte'}
                            </Link>
                          )}
                          {cardSoon && (
                            <span className="tag tag-info">Paiement par carte bientôt disponible</span>
                          )}
                          {paper && preorder && (
                            <a href={preorder} className="btn btn-accent btn-sm" target="_blank" rel="noopener noreferrer">
                              Précommander <span className="arrow">↗</span>
                            </a>
                          )}
                          {(ed.links ?? []).map((l) => (
                            <a key={l.id} href={l.url} className="btn btn-beige btn-sm" target="_blank" rel="noopener noreferrer">
                              {l.label}
                            </a>
                          ))}
                        </>
                      )
                    }
                  />
                )
              })}
            </div>
          ) : (
            <p className="empty">Les éditions seront bientôt annoncées.</p>
          )}
          <p className="muted" style={{ marginTop: 32 }}>
            Envie d’aller plus loin que le livre ?{' '}
            <Link href="/produits/accompagnement" className="link-arrow">
              Découvrir l’Accompagnement CONCEPT
            </Link>
          </p>
        </div>
      </section>
    </>
  )
}

function CardIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <path d="M2.5 10h19M6.5 15h4" />
    </svg>
  )
}
