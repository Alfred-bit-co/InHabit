import { MemberCatalog } from '@/components/member/MemberCatalog'
import { requireMember } from '@/lib/member'
import { getCatalog } from '@/lib/memberProducts'

export const dynamic = 'force-dynamic'

/** Tous les produits, gratuits et payants (cadenas : un clic mène au paiement). */
export default async function MemberProductsPage() {
  const member = await requireMember('/espace-membre/produits')
  const catalog = await getCatalog(member)
  return (
    <div className="member-page">
      <header className="member-head">
        <div>
          <span className="eyebrow">Produits</span>
          <h1>Tout ce qui vous est proposé.</h1>
          <p className="muted">
            Les produits gratuits s’ouvrent directement. Les produits avec un cadenas sont payants : touchez-les pour
            les débloquer.
          </p>
        </div>
      </header>
      <MemberCatalog items={catalog} />
    </div>
  )
}
