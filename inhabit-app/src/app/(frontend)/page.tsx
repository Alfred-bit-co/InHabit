/* eslint-disable @next/next/no-img-element */
import Link from 'next/link'
import { BookCover3D, type BookCover } from '@/components/BookCover3D'
import { HeroCarousel, type HeroSlide } from '@/components/HeroCarousel'
import { Suspense } from 'react'
import { Countdown } from '@/components/Countdown'
import { PreorderPopup } from '@/components/PreorderPopup'
import { ProductCard } from '@/components/ProductCard'
import { CountUp } from '@/components/motion/CountUp'
import { SplitText } from '@/components/motion/SplitText'
import { TextReveal } from '@/components/motion/TextReveal'
import { Tilt } from '@/components/motion/Tilt'
import { YouTubeEmbed } from '@/components/YouTubeEmbed'
import { countryName } from '@/lib/africa'
import { EVENT_TYPES, NEWS_TYPES } from '@/lib/constants'
import { formatShortDate } from '@/lib/dates'
import { formatMoney } from '@/lib/payments/money'
import { getPayloadClient, getSettings, isMedia, mediaAlt, mediaUrl } from '@/lib/payload'
import { computePreorder } from '@/lib/preorder'
import { fetchChannelVideos, fromCollection, type YtVideo } from '@/lib/youtube'

export default async function HomePage() {
  const payload = await getPayloadClient()
  const [settings, home, book, coaching, rdv, productsPage, news, projects, events, featuredVideo, latestSaved, campaign] = await Promise.all([
    getSettings(),
    payload.findGlobal({ slug: 'home', depth: 1 }),
    payload.findGlobal({ slug: 'book', depth: 1 }),
    payload.findGlobal({ slug: 'coaching', depth: 0 }),
    payload.findGlobal({ slug: 'appointment-settings', depth: 0 }),
    payload.findGlobal({ slug: 'products-page', depth: 1 }),
    payload.find({ collection: 'news', where: { published: { equals: true } }, sort: '-date', limit: 5 }),
    payload.find({ collection: 'projects', where: { published: { equals: true } }, sort: 'order', limit: 6 }),
    payload.find({
      collection: 'events',
      where: { and: [{ published: { equals: true } }, { status: { not_equals: 'termine' } }] },
      sort: 'startDate',
      limit: 3,
    }),
    payload.find({ collection: 'videos', where: { featured: { equals: true } }, sort: '-publishedAt', limit: 1 }),
    payload.find({ collection: 'videos', sort: '-publishedAt', limit: 1 }),
    payload.findGlobal({ slug: 'preorder-campaign', depth: 0 }),
  ])
  const offer = computePreorder(campaign)

  // Images des trois cartes « Produits & services » : celles choisies dans l'admin (Page Produits),
  // sinon aucune (la carte garde alors son fond uni).
  const productImage = (kind: 'livre' | 'accompagnement' | 'rendez-vous', title: string) => {
    const row = (productsPage.products ?? []).find((p) => p.kind === kind)
    return row && isMedia(row.image) ? { src: mediaUrl(row.image, 'card') ?? '', alt: mediaAlt(row.image, title) } : null
  }

  // Vidéo mise en avant : choix manuel > dernière vidéo de la chaîne > dernière vidéo enregistrée
  let video: YtVideo | undefined = featuredVideo.docs[0] && fromCollection(featuredVideo.docs[0])
  if (!video) video = (await fetchChannelVideos(settings.youtubeChannelId, 1))[0]
  if (!video && latestSaved.docs[0]) video = fromCollection(latestSaved.docs[0])

  const slides: HeroSlide[] = (home.heroCards ?? [])
    .filter((c) => isMedia(c.image))
    .map((c) => ({
      image: mediaUrl(c.image, 'card') ?? '',
      alt: mediaAlt(c.image, c.title),
      title: c.title,
      line1: c.line1,
      line2: c.line2,
      link: c.link,
    }))

  // Bande d'images sous le bandeau : images choisies dans l'admin (Page d'accueil → Bande d'images),
  // sinon les images principales des projets.
  type GalleryItem = { key: string; href: string; src: string; alt: string; title: string; place: string }
  const projectItem = (p: (typeof projects.docs)[number]): GalleryItem => ({
    key: `p${p.id}`,
    href: `/projets/${p.slug}`,
    src: mediaUrl(p.cover, 'large') ?? '',
    alt: mediaAlt(p.cover, p.title),
    title: p.title,
    place: [p.city, countryName(p.country, p.countryOther)].filter(Boolean).join(', '),
  })
  const strip = (home.strip ?? []).filter(isMedia)
  const gallery: GalleryItem[] = strip.length
    ? strip.slice(0, 5).map((m) => {
        const project = projects.docs.find((p) => isMedia(p.cover) && p.cover.id === m.id)
        if (project) return projectItem(project)
        return { key: `m${m.id}`, href: '/projets', src: mediaUrl(m, 'large') ?? '', alt: m.alt || '', title: m.alt || 'Projet', place: '' }
      })
    : projects.docs.filter((p) => isMedia(p.cover)).slice(0, 5).map(projectItem)

  // Couvertures du livre : une par édition (FR, EN…), qui se remplacent en boucle.
  const bookCovers: BookCover[] = []
  for (const e of book.editions ?? []) {
    const src = isMedia(e.cover) ? mediaUrl(e.cover, 'large') : null
    if (src && !bookCovers.some((c) => c.src === src))
      bookCovers.push({ src, alt: mediaAlt(e.cover, `Livre ${book.title || 'CONCEPT'} — ${e.name}`), label: e.name })
  }
  if (!bookCovers.length && isMedia(book.cover))
    bookCovers.push({
      src: mediaUrl(book.cover, 'large') ?? '',
      alt: mediaAlt(book.cover, 'Livre CONCEPT'),
      label: book.title || 'CONCEPT',
    })

  const updates = [
    ...news.docs.map((n) => ({
      key: `n${n.id}`,
      href: `/actualites/${n.slug}`,
      date: n.date,
      type: NEWS_TYPES[n.type],
      title: n.title,
      text: n.excerpt,
      image: mediaUrl(n.cover, 'card'),
      alt: mediaAlt(n.cover, n.title),
    })),
    ...events.docs.map((e) => ({
      key: `e${e.id}`,
      href: `/projets/concours/${e.slug}`,
      date: e.startDate ?? e.createdAt,
      type: EVENT_TYPES[e.type],
      title: e.title,
      text: e.summary,
      image: mediaUrl(e.cover, 'card'),
      alt: mediaAlt(e.cover, e.title),
    })),
  ]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 5)
  const [lead, ...others] = updates
  const preorder = book.preorderUrl?.trim() || null
  const bookScale = Math.min(150, Math.max(50, book.cover3dSize || 100)) / 100

  const title = home.heroTitle || 'Architecture'
  const subtitle = home.heroSubtitle || 'begins as'
  const accent = home.heroAccent || 'art'
  const statement =
    home.introText ||
    'InHabit_Archi explore l’architecture, la ville et la pensée spatiale — entre l’Afrique et le reste du monde.'

  return (
    <>
      <Suspense fallback={null}>
        <PreorderPopup />
      </Suspense>
      {/* ───── Bandeau principal ───── */}
      <section className="hero">
        <div className="container">
          <div className="hero-grid">
            <div>
              {offer.live && offer.endsAt ? (
                <>
                  {/* Le titre reste dans la page pour les moteurs de recherche et les lecteurs d'écran */}
                  <h1 className="sr-only">{`${title} ${subtitle} ${accent}.`}</h1>
                  <div className="promo fade-up">
                    <span className="eyebrow">{campaign.eyebrow || 'Précommande · Livre CONCEPT'}</span>
                    <Countdown endsAt={offer.endsAt} serverNow={new Date().toISOString()} />
                    <p className="promo-title">
                      <span className="promo-pct">−{offer.percent} %</span>
                      <span className="promo-text">
                        sur le livre {book.title || 'CONCEPT'}
                      </span>
                    </p>
                    <p className="promo-price">
                      <s>{formatMoney(offer.regular, offer.currency)}</s>
                      <strong>{formatMoney(offer.sale, offer.currency)}</strong>
                    </p>
                  </div>
                </>
              ) : (
                <h1 className="hero-title" aria-label={`${title} ${subtitle} ${accent}.`}>
                  <span className="big">
                    <SplitText text={title} />
                  </span>
                  <span className="small">
                    <SplitText text={`${subtitle} `} base={0.35} />
                    <SplitText text={`${accent}.`} base={0.7} className="accent" />
                  </span>
                </h1>
              )}
              <div className="hero-sub fade-up d3">
                {offer.live ? (
                  <Link href="/precommande" className="btn btn-accent">
                    {campaign.buttonLabel || `Avoir CONCEPT à −${offer.percent} %`} <span className="arrow">→</span>
                  </Link>
                ) : (
                  <Link href="#decouvrir" className="btn btn-dark">
                    {home.heroCta || 'Commencer la visite'} <span className="arrow">↓</span>
                  </Link>
                )}
                <Link href="/projets" className="link-arrow">
                  Voir les projets
                </Link>
              </div>
            </div>
            <div className="fade-up d2">
              <Tilt>
                <HeroCarousel slides={slides} />
              </Tilt>
            </div>
          </div>

          {gallery.length > 0 && (
            <div className="expand-gallery fade-up d3">
              {gallery.map((g) => (
                <Link key={g.key} href={g.href} data-cursor="Voir">
                  <img src={g.src} alt={g.alt} loading="lazy" decoding="async" />
                  <span className="label">
                    <span>
                      <strong>{g.title}</strong>
                      {g.place && <span>{g.place}</span>}
                    </span>
                    <i aria-hidden="true">→</i>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>


      {/* ───── Manifeste ───── */}
      <section id="decouvrir" className="section">
        <div className="container">
          <span className="eyebrow" data-reveal>
            {home.introEyebrow || 'La chaîne InHabit_Archi'}
          </span>
          <TextReveal text={statement} />
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 40 }} data-reveal>
            <Link href="/youtube" className="btn btn-dark">
              Découvrir la chaîne <span className="arrow">→</span>
            </Link>
            <Link href="/a-propos" className="btn btn-ghost">
              Notre vision
            </Link>
          </div>
          {!!home.stats?.length && (
            <div className="stats">
              {home.stats.map((s, i) => (
                <div key={s.id} data-reveal style={{ ['--d' as string]: `${i * 0.12}s` }}>
                  <CountUp value={s.value} />
                  <span>{s.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ───── Actualités (à la place des projets sélectionnés) ───── */}
      {lead && (
        <section className="section section-alt">
          <div className="container">
            <div className="section-head" data-reveal>
              <div>
                <span className="eyebrow">Actualités</span>
                <h2>
                  Ce qui se passe <em>en ce moment</em>.
                </h2>
              </div>
              <Link href="/actualites" className="link-arrow">
                Toutes les actualités
              </Link>
            </div>
            <div className={`news-board${others.length ? '' : ' is-single'}`}>
              <Link href={lead.href} className="news-lead" data-reveal data-cursor="Lire">
                <span className="news-lead-media">
                  {lead.image ? (
                    <img src={lead.image} alt={lead.alt} loading="lazy" decoding="async" />
                  ) : (
                    <span className="news-fallback" aria-hidden="true">
                      {formatShortDate(String(lead.date))}
                    </span>
                  )}
                  {lead.type && <span className="news-chip">{lead.type}</span>}
                </span>
                <span className="news-lead-body">
                  <time dateTime={String(lead.date)}>{formatShortDate(String(lead.date))}</time>
                  <h3>{lead.title}</h3>
                  {lead.text && <p>{lead.text}</p>}
                  <span className="news-more">
                    Lire la suite <i aria-hidden="true">→</i>
                  </span>
                </span>
              </Link>
              {others.length > 0 && (
                <ol className="news-list">
                  {others.map((u, i) => (
                    <li key={u.key} data-reveal style={{ ['--d' as string]: `${0.1 + i * 0.08}s` }}>
                      <Link href={u.href} className="news-item">
                        <span className="news-item-media" aria-hidden="true">
                          {u.image ? <img src={u.image} alt="" loading="lazy" decoding="async" /> : <span>{u.type?.charAt(0)}</span>}
                        </span>
                        <span className="news-item-body">
                          <span className="news-meta">
                            {u.type && <span>{u.type}</span>}
                            <time dateTime={String(u.date)}>{formatShortDate(String(u.date))}</time>
                          </span>
                          <strong>{u.title}</strong>
                        </span>
                        <i className="news-go" aria-hidden="true">
                          →
                        </i>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ───── Dernière vidéo ───── */}
      {video && (
        <section className="section">
          <div className="container">
            <div className="section-head" data-reveal>
              <div>
                <span className="eyebrow">Dernière vidéo</span>
                <h2>
                  Penser l’espace, <em>en vidéo</em>.
                </h2>
              </div>
              <Link href="/youtube" className="link-arrow">
                Toutes les vidéos
              </Link>
            </div>
            <div data-reveal>
              <YouTubeEmbed id={video.id} title={video.title} maxres />
            </div>
            <div
              data-reveal
              style={{ display: 'flex', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap', marginTop: 22 }}
            >
              <h3 style={{ fontSize: 'clamp(1.3rem, 2.4vw, 2rem)', margin: 0, maxWidth: '30ch' }}>{video.title}</h3>
              {video.publishedAt && <span className="muted">{formatShortDate(video.publishedAt)}</span>}
            </div>
          </div>
        </section>
      )}

      {/* ───── Livre CONCEPT ───── */}
      <section className="section section-sand">
        <div className="container split">
          <div className="book-stage" data-reveal style={{ ['--book-scale' as string]: bookScale }}>
            <BookCover3D covers={bookCovers} />
          </div>
          <div data-reveal style={{ ['--d' as string]: '0.15s' }}>
            <span className="eyebrow">Le livre</span>
            <h2 style={{ fontSize: 'clamp(3.4rem, 8vw, 7.4rem)', marginBottom: '0.15em' }}>
              {book.title || 'CONCEPT'}
            </h2>
            {book.subtitle && (
              <p className="serif" style={{ fontSize: 'clamp(1.4rem, 2.4vw, 2rem)', color: 'var(--accent)' }}>
                {book.subtitle}
              </p>
            )}
            {book.pitch && <p className="lead">{book.pitch}</p>}
            {!!book.editions?.length && (
              <div className="choices" style={{ margin: '24px 0 32px' }}>
                {book.editions.map((e) => (
                  <span key={e.id} className="tag tag-neutral" style={{ padding: '8px 14px', fontSize: '0.86rem' }}>
                    {e.name}
                    {e.price ? ` · ${e.price}` : ''}
                  </span>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link href="/produits/livre-concept" className="btn btn-dark">
                Découvrir le livre <span className="arrow">→</span>
              </Link>
              {preorder ? (
                <a href={preorder} className="btn btn-ghost" target="_blank" rel="noopener noreferrer">
                  Précommander <span className="arrow">↗</span>
                </a>
              ) : (
                <Link href="/produits/livre-concept#editions" className="btn btn-ghost">
                  Commander
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ───── Services ───── */}
      <section className="section">
        <div className="container">
          <div className="section-head" data-reveal>
            <div>
              <span className="eyebrow">Produits & services</span>
              <h2>
                Lire, apprendre, <em>construire</em>.
              </h2>
            </div>
            <Link href="/produits" className="link-arrow">
              Tout voir
            </Link>
          </div>
          <div className="product-grid">
            <div data-reveal>
              <ProductCard
                href={preorder || '/produits/livre-concept'}
                cursor={preorder ? 'Précommander' : 'Voir'}
                label="01 — Publication"
                title={`Livre ${book.title || 'CONCEPT'}`}
                description={book.pitch || 'Apprendre à concevoir un concept architectural, avec plus de 120 architectes à travers le monde.'}
                image={productImage('livre', 'Livre CONCEPT') ?? (bookCovers[0] ? { src: bookCovers[0].src, alt: bookCovers[0].alt } : null)}
                actions={
                  <Link href="/produits/livre-concept" className="btn btn-beige btn-sm">
                    Découvrir le livre
                  </Link>
                }
              />
            </div>
            <div data-reveal style={{ ['--d' as string]: '0.12s' }}>
              <ProductCard
                href="/produits/accompagnement"
                label="02 — Accompagnement"
                title={coaching.title || 'Accompagnement CONCEPT'}
                image={productImage('accompagnement', coaching.title || 'Accompagnement CONCEPT')}
                description={coaching.intro}
                price={coaching.price}
                priceNote={`${coaching.durationWeeks ?? 4} semaines · places limitées`}
                actions={
                  <Link href="/produits/accompagnement" className="btn btn-accent btn-sm">
                    Réserver une place <span className="arrow">→</span>
                  </Link>
                }
              />
            </div>
            <div data-reveal style={{ ['--d' as string]: '0.24s' }}>
              <ProductCard
                href="/produits/rendez-vous"
                label="03 — Gratuit"
                title={rdv.title || 'Rendez-vous architectural'}
                image={productImage('rendez-vous', rdv.title || 'Rendez-vous architectural')}
                description={rdv.intro}
                price="Gratuit"
                priceNote={`${rdv.durationMinutes ?? 30} min`}
                actions={
                  <Link href="/produits/rendez-vous" className="btn btn-beige btn-sm">
                    Choisir un créneau
                  </Link>
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* ───── Appels à l'action ───── */}
      <section className="section-tight">
        <div className="container cta-band">
          <div className="cta-accent" data-reveal>
            <h3>{home.appointmentTitle}</h3>
            <p>{home.appointmentText}</p>
            <Link href="/produits/rendez-vous" className="btn btn-beige">
              Prendre rendez-vous <span className="arrow">→</span>
            </Link>
          </div>
          <div className="cta-beige" data-reveal style={{ ['--d' as string]: '0.12s' }}>
            <h3>{home.partnerTitle}</h3>
            <p>{home.partnerText}</p>
            <Link href="/a-propos?motif=partenariat#contact" className="btn btn-dark">
              Proposer un partenariat <span className="arrow">→</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
