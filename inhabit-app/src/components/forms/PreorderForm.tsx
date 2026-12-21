'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { submitPreorder } from '@/app/(frontend)/actions'
import { PREORDER_MAX_QTY } from '@/lib/preorder'
import { Field, Honeypot, Status, Submit, useFormAction } from './FormParts'

const money = (n: number, currency: string) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: currency.toUpperCase() }).format(n)

export function PreorderForm({ unitPrice, currency }: { unitPrice: number; currency: string }) {
  const { state, pending, ref, onSubmit } = useFormAction(submitPreorder)
  const [qty, setQty] = useState(1)
  const router = useRouter()

  // Inscription enregistrée : retour à l'accueil, où une fenêtre confirme l'enregistrement
  useEffect(() => {
    if (state.ok) router.push('/?precommande=ok')
  }, [state.ok, router])
  const total = Math.round(unitPrice * 100 * (Number.isFinite(qty) ? qty : 1)) / 100

  return (
    <form ref={ref} onSubmit={onSubmit} className="form" noValidate>
      <Honeypot />
      <div className="form-row">
        <Field name="lastName" label="Nom *" state={state}>
          <input id="lastName" name="lastName" required autoComplete="family-name" />
        </Field>
        <Field name="firstName" label="Prénom *" state={state}>
          <input id="firstName" name="firstName" required autoComplete="given-name" />
        </Field>
      </div>
      <div className="form-row">
        <Field name="phone" label="Numéro de téléphone / WhatsApp *" state={state}>
          <input id="phone" name="phone" type="tel" required autoComplete="tel" inputMode="tel" />
        </Field>
        <Field name="email" label="Email *" state={state}>
          <input id="email" name="email" type="email" required autoComplete="email" />
        </Field>
      </div>
      <Field name="quantity" label="Nombre d’exemplaires *" state={state}>
        <input
          id="quantity"
          name="quantity"
          type="number"
          min={1}
          max={PREORDER_MAX_QTY}
          step={1}
          value={qty}
          onChange={(e) => setQty(Math.min(PREORDER_MAX_QTY, Math.max(1, Math.floor(Number(e.target.value)) || 1)))}
          required
          inputMode="numeric"
        />
      </Field>
      <p className="preorder-total">
        Total estimé : <strong>{money(total, currency)}</strong>
      </p>
      <Status state={state} />
      <Submit pending={pending}>Envoyer ma demande de précommande</Submit>
    </form>
  )
}
