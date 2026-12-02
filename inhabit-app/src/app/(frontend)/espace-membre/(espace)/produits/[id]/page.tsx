import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { RichText } from '@/components/RichText'
import { requireMember } from '@/lib/member'
import { memberProductPayPath, ownsProduct } from '@/lib/memberProducts'
import { getPayloadClient } from '@/lib/payload'

export const dynamic = 'force-dynamic'

/**
 * Contenu d'un produit de l'espace membre. Lu côté serveur, et seulement si le membre l'a débloqué
 * (gratuit, offert, ou payé et validé) : sinon, direction la page de paiement.
 */
export default async function MemberProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^\d+$/.test(id)) notFound()
  const member = await requireMember(`/espace-membre/produits/${id}`)
  const payload = await getPayloadClient()
  const product = await payload.findByID({ collection: 'member-products', id, depth: 1, disableErrors: true })
  if (!product || !product.published) notFound()
  if (product.kind === 'lecture') redirect('/espace-membre/lecture')
  if (!(await ownsProduct(member, product))) redirect(memberProductPayPath(product.id))
  if (product.kind === 'lien' && product.url) redirect(product.url)

  return (
    <div className="member-page">
      <header className="member-head">
        <div>
          <span className="eyebrow">{product.access === 'gratuit' ? 'Gratuit' : 'Débloqué'}</span>
          <h1>{product.title}</h1>
          {product.summary && <p className="muted">{product.summary}</p>}
        </div>
      </header>
      <article className="member-card prose">
        {product.content ? <RichText data={product.content} /> : <p className="muted">Ce contenu sera bientôt disponible.</p>}
      </article>
      <Link href="/espace-membre/produits" className="link-arrow" style={{ marginTop: 16 }}>
        Tous les produits
      </Link>
    </div>
  )
}
