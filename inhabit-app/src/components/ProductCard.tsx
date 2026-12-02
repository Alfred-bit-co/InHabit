/* eslint-disable @next/next/no-img-element */
import Link from 'next/link'
import type { ReactNode } from 'react'

export type ProductCardProps = {
  /** Toute la carte est cliquable vers cette adresse (les boutons gardent leur propre lien). */
  href?: string | null
  label?: string | null
  title: string
  subtitle?: string | null
  description?: string | null
  image?: { src: string; alt: string } | null
  price?: string | null
  priceNote?: string | null
  note?: ReactNode
  /** Pastille en haut de l'image (ex. « Précommande », cadenas de l'espace membre). */
  badge?: ReactNode
  actions?: ReactNode
  /** Texte du curseur au survol (« Voir », « Précommander »…). */
  cursor?: string
  className?: string
}

export const isExternal = (href?: string | null) => Boolean(href && /^https?:\/\//i.test(href))

/**
 * Carte produit unique du site, sur le modèle des cartes des éditions du livre :
 * même forme et même taille partout (image au format livre, texte jamais coupé, boutons en bas).
 */
export function ProductCard({
  href,
  label,
  title,
  subtitle,
  description,
  image,
  price,
  priceNote,
  note,
  badge,
  actions,
  cursor = 'Voir',
  className,
}: ProductCardProps) {
  const external = isExternal(href)
  return (
    <article className={`product-card${href ? ' is-link' : ''}${className ? ` ${className}` : ''}`}>
      {href &&
        (external ? (
          // Lien sur toute la carte ; les vrais boutons ci-dessous restent les liens accessibles
          <a
            href={href}
            className="product-card-overlay"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={title}
            data-cursor={cursor}
          />
        ) : (
          <Link href={href} className="product-card-overlay" aria-label={title} data-cursor={cursor} />
        ))}
      <div className="product-card-media">
        {image?.src ? (
          <img src={image.src} alt={image.alt} loading="lazy" decoding="async" />
        ) : (
          <span className="product-card-placeholder" aria-hidden="true">
            <span>{title.split(/\s+/)[0]}</span>
          </span>
        )}
        {badge && <span className="product-card-badge">{badge}</span>}
      </div>
      <div className="product-card-body">
        {label && <span className="product-card-label">{label}</span>}
        <h3>{title}</h3>
        {subtitle && <span className="muted">{subtitle}</span>}
        {description && <p>{description}</p>}
        {(price || priceNote) && (
          <div className="product-card-price">
            {price && <strong>{price}</strong>}
            {priceNote && <span className="muted">{priceNote}</span>}
          </div>
        )}
        {note && <span className="muted product-card-note">{note}</span>}
        {actions && <div className="product-card-actions">{actions}</div>}
      </div>
    </article>
  )
}
