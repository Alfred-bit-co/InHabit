import type { Metadata } from 'next'
import Link from 'next/link'
import { getMember } from '@/lib/member'
import { getPayloadClient } from '@/lib/payload'
import { formatMoney } from '@/lib/payments/money'
import { fulfillPaidSession } from '@/lib/payments/orders'
import { getPaymentProvider } from '@/lib/payments/provider'
import type { Order } from '@/payload-types'

export const metadata: Metadata = { title: 'Paiement', robots: { index: false } }

export default async function ThanksPage({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id: sessionId } = await searchParams
  const provider = getPaymentProvider()
  let order: Order | null = null

  if (provider && sessionId) {
    try {
      const payload = await getPayloadClient()
      const session = await provider.getSession(sessionId)
      // Valide aussi la commande ici, au cas où la confirmation serveur (webhook) arrive en retard
      order = await fulfillPaidSession(payload, session)
    } catch (err) {
      console.error('[paiement] retour', err)
    }
  }

  // Seul l'état enregistré compte : chez Stripe, une session remboursée reste « payée »
  const toValidate = order?.status === 'a-valider' && Boolean(order.paidAt)
  const paid = (order?.status === 'payee' || toValidate) && Boolean(order?.paidAt)
  const refunded = order?.status === 'remboursee'

  const [member, space] = await Promise.all([
    getMember(),
    toValidate ? getPayloadClient().then((p) => p.findGlobal({ slug: 'member-space', depth: 0 })) : null,
  ])
  const opensReading = Boolean(order?.grantsBookAccess || order?.memberProduct)
  // Email et adresse de livraison : seulement pour l'acheteur connecté (le lien peut être partagé ou rester dans l'historique)
  const orderMember = order?.member && typeof order.member === 'object' ? order.member.id : order?.member
  const isBuyer = Boolean(member && orderMember === member.id)
  const delay = space?.validationDelay?.trim() || '2 à 3 jours'

  return (
    <section className="section">
      <div className="container" style={{ maxWidth: 760 }}>
        <div className="panel pay-result">
          {paid && order ? (
            <>
              <span className="pay-result-icon ok" aria-hidden="true">✓</span>
              <span className="eyebrow">{toValidate ? 'Paiement reçu' : 'Paiement confirmé'}</span>
              <h1 style={{ fontSize: 'clamp(2rem, 4vw, 3rem)' }}>Merci pour votre achat.</h1>
              <p className="lead">
                {order.label} — <strong>{formatMoney(order.amount, order.currency)}</strong>
              </p>
              <p className="muted">
                Référence {order.reference}. Un reçu vient de vous être envoyé{isBuyer && order.email ? ` à ${order.email}` : ''}.
              </p>
              {toValidate && (
                <p className="form-status ok" role="status">
                  Votre paiement doit maintenant être vérifié et validé par l’administrateur : comptez{' '}
                  <strong>{delay} maximum</strong>. Vous recevrez un email dès que votre accès sera ouvert.
                </p>
              )}
              {isBuyer && order.shippingAddress && (
                <p className="muted" style={{ whiteSpace: 'pre-line' }}>
                  Livraison à :<br />
                  {order.shippingAddress}
                </p>
              )}
              <div className="pay-result-actions">
                {opensReading ? (
                  <Link href={member ? '/espace-membre' : '/espace-membre/connexion'} className="btn btn-accent">
                    Accéder à mon espace membre <span className="arrow">→</span>
                  </Link>
                ) : (
                  <Link href="/" className="btn btn-dark">
                    Retour à l’accueil <span className="arrow">→</span>
                  </Link>
                )}
              </div>
            </>
          ) : refunded ? (
            <>
              <span className="eyebrow">Paiement</span>
              <h1 style={{ fontSize: 'clamp(2rem, 4vw, 3rem)' }}>Cette commande a été remboursée.</h1>
              <div className="pay-result-actions">
                <Link href="/produits" className="btn btn-dark">
                  Retour aux produits <span className="arrow">→</span>
                </Link>
              </div>
            </>
          ) : (
            <>
              <span className="pay-result-icon" aria-hidden="true">…</span>
              <span className="eyebrow">Paiement</span>
              <h1 style={{ fontSize: 'clamp(2rem, 4vw, 3rem)' }}>Paiement en cours de vérification.</h1>
              <p className="lead">
                Si vous venez de payer, la confirmation peut prendre quelques instants. Vous recevrez un email dès
                qu’elle sera arrivée.
              </p>
              <div className="pay-result-actions">
                <Link href="/produits" className="btn btn-dark">
                  Retour aux produits <span className="arrow">→</span>
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
