'use client'

import { toast, useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { useState } from 'react'

/**
 * Bouton « Valider le paiement » d'une commande « Payée — à valider par vous ».
 * Ouvre l'accès du membre (lecture du livre ou produit) et lui envoie un email.
 */
export function ValidateOrder() {
  const { id } = useDocumentInfo()
  const status = useFormFields(([fields]) => fields.status?.value)
  const [busy, setBusy] = useState(false)

  if (!id || status !== 'a-valider') return null

  const validate = async () => {
    if (!window.confirm('Confirmer que ce paiement est bien reçu ? L’accès du membre sera ouvert et il recevra un email.')) return
    setBusy(true)
    try {
      const res = await fetch(`/api/orders/${id}/valider`, { method: 'POST', credentials: 'include' })
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(body.error || 'La validation a échoué.')
      toast.success('Paiement validé : l’accès du membre est ouvert.')
      // Recharge la fiche pour afficher le nouveau statut
      window.location.reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'La validation a échoué.')
      setBusy(false)
    }
  }

  return (
    <div className="ih-validate">
      <p>
        <strong>Paiement à valider.</strong> Vérifiez que le paiement est bien arrivé (Stripe), puis validez : l’accès du
        membre s’ouvre et il est prévenu par email.
      </p>
      <button type="button" className="ih-validate-btn" onClick={validate} disabled={busy}>
        {busy ? 'Validation…' : 'Valider le paiement'}
      </button>
    </div>
  )
}
