import type { Metadata } from 'next'
import { getPayloadClient } from '@/lib/payload'

export const metadata: Metadata = {
  title: '特定商取引法に基づく表記',
  description: 'Mentions légales relatives à la vente (loi japonaise).',
}

// Toujours relue dans l'admin : une modification est visible immédiatement
export const dynamic = 'force-dynamic'

const TODO = 'À compléter'

type Row = { ja: string; fr: string; value?: string | null; onRequest?: boolean | null }

export default async function TokushohoPage() {
  const payload = await getPayloadClient()
  // overrideAccess: false → mêmes droits qu'un visiteur : les valeurs « sur demande » ne sont jamais lues ici
  const t = await payload.findGlobal({ slug: 'tokushoho', depth: 0, overrideAccess: false })

  const rows: Row[] = [
    { ja: '販売業者', fr: 'Vendeur (nom légal)', value: t.legalName, onRequest: t.legalNameOnRequest },
    { ja: '所在地', fr: 'Adresse', value: t.address, onRequest: t.addressOnRequest },
    { ja: '電話番号', fr: 'Téléphone', value: t.phone, onRequest: t.phoneOnRequest },
    { ja: 'メールアドレス', fr: 'Email', value: t.email },
    { ja: '運営統括責任者', fr: 'Responsable de l’activité', value: t.manager },
    { ja: '販売価格', fr: 'Prix (TTC, taxe de consommation incluse)', value: t.price },
    { ja: '商品代金以外の必要料金', fr: 'Frais supplémentaires', value: t.extraFees },
    { ja: '支払方法', fr: 'Moyens de paiement', value: t.paymentMethods },
    { ja: '支払時期', fr: 'Moment du paiement', value: t.paymentTiming },
    { ja: '引渡時期', fr: 'Délai de livraison', value: t.delivery },
    { ja: '返品・キャンセル（不良品の場合）', fr: 'Annulation et retours : produit défectueux', value: t.returnsDefective },
    { ja: '返品・キャンセル（不良品以外の場合）', fr: 'Annulation et retours : produit non défectueux', value: t.returnsOther },
    { ja: '動作環境', fr: 'Environnement requis', value: t.requirements },
  ]
  if (t.supportHours?.trim()) rows.push({ ja: 'サポート受付時間', fr: 'Heures de support', value: t.supportHours })

  return (
    <section className="section-tight">
      <div className="container prose">
        <h1 lang="ja" className="legal-title-ja">
          特定商取引法に基づく表記
        </h1>
        <p className="muted">Mentions légales relatives à la vente (loi japonaise)</p>

        <table className="legal-table">
          <tbody>
            {rows.map((r) => (
              <tr key={r.ja}>
                <th scope="row">
                  <span lang="ja">{r.ja}</span>
                  <small>{r.fr}</small>
                </th>
                <td>
                  {r.onRequest ? (
                    <>
                      <span lang="ja">請求があった場合、遅滞なく開示いたします。</span>
                      <small>Communiqué sans délai sur demande.</small>
                    </>
                  ) : (
                    r.value?.trim() || TODO
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
