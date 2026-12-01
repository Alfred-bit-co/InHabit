import Link from 'next/link'

/** Lien vers les mentions de vente japonaises, affiché près des boutons « Payer ». */
export function SaleTermsLink() {
  return (
    <p className="form-note" style={{ margin: 0 }}>
      <Link href="/tokushoho" style={{ textDecoration: 'underline' }}>
        <span lang="ja">特定商取引法</span> / Mentions de vente
      </Link>
    </p>
  )
}
