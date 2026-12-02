import { ProductCard } from '@/components/ProductCard'
import type { CatalogItem } from '@/lib/memberProducts'
import type { Member } from '@/payload-types'
import { getPendingValidation } from '@/lib/memberProducts'
import { formatShortDate } from '@/lib/dates'
import { IconLock } from './icons'

const BADGE: Record<CatalogItem['state'], string> = {
  ouvert: 'Débloqué',
  verrouille: 'Payant',
  validation: 'Paiement en validation',
}

const ACTION: Record<CatalogItem['kind'], string> = {
  lecture: 'Lire',
  contenu: 'Ouvrir',
  lien: 'Ouvrir',
}

/**
 * Tous les produits de l'espace membre : les gratuits s'ouvrent, les payants portent un cadenas
 * et mènent directement à la page de paiement.
 */
export function MemberCatalog({ items }: { items: CatalogItem[] }) {
  if (!items.length) return <p className="muted">Aucun produit pour le moment.</p>
  return (
    <div className="product-grid member-catalog">
      {items.map((p) => {
        const locked = p.state !== 'ouvert'
        return (
          <ProductCard
            key={p.key}
            className={`is-${p.state}`}
            href={p.href}
            cursor={p.state === 'verrouille' ? 'Débloquer' : p.state === 'validation' ? 'Voir' : 'Ouvrir'}
            title={p.title}
            description={p.summary}
            image={p.image}
            price={p.state === 'ouvert' ? null : p.price}
            badge={
              <>
                {locked && <IconLock />}
                {p.access === 'gratuit' ? 'Gratuit' : BADGE[p.state]}
              </>
            }
            note={p.state === 'validation' ? 'Votre paiement est en cours de vérification par l’administrateur.' : null}
            actions={
              // Bouton visuel : c'est toute la carte qui porte le lien
              <span className={`btn btn-sm ${p.state === 'verrouille' ? 'btn-accent' : 'btn-beige'}`} aria-hidden="true">
                {p.state === 'verrouille' ? (
                  <>
                    <IconLock /> Débloquer{p.price ? ` · ${p.price}` : ''}
                  </>
                ) : p.state === 'validation' ? (
                  'Suivre mon paiement'
                ) : (
                  <>
                    {ACTION[p.kind]} <span className="arrow">→</span>
                  </>
                )}
              </span>
            }
          />
        )
      })}
    </div>
  )
}

/** « Votre paiement doit être vérifié et validé par l'administrateur (2 à 3 jours maximum). » */
export async function PendingValidation({ member }: { member: Member }) {
  const { orders, delay } = await getPendingValidation(member)
  if (!orders.length) return null
  return (
    <div className="member-notice" role="status">
      <span className="member-notice-icon" aria-hidden="true">
        ⏳
      </span>
      <div>
        <strong>
          {orders.length > 1 ? `${orders.length} paiements reçus` : 'Paiement reçu'} — en cours de vérification
        </strong>
        <p>
          Votre paiement doit être vérifié et validé par l’administrateur : comptez <strong>{delay} maximum</strong>.
          Vous recevrez un email dès que votre accès sera ouvert.
        </p>
        <ul>
          {orders.map((o) => (
            <li key={o.id}>
              {o.label}
              {o.paidAt ? ` — payé le ${formatShortDate(o.paidAt)}` : ''} <span className="muted">({o.reference})</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
