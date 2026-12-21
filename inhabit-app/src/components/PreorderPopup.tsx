'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef } from 'react'

/** Fenêtre de confirmation affichée sur l'accueil après une précommande (/?precommande=ok). */
export function PreorderPopup() {
  const router = useRouter()
  const open = useSearchParams().get('precommande') === 'ok'
  const button = useRef<HTMLButtonElement>(null)

  const close = useCallback(() => router.replace('/', { scroll: false }), [router])

  useEffect(() => {
    if (!open) return
    button.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])

  if (!open) return null
  return (
    <div className="popup-backdrop" onClick={close}>
      <div
        className="popup"
        role="dialog"
        aria-modal="true"
        aria-labelledby="popup-title"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="popup-check" aria-hidden="true">
          ✓
        </span>
        <h2 id="popup-title">Inscription enregistrée</h2>
        <p>Merci ! Votre inscription à la précommande du livre CONCEPT a bien été enregistrée. Nous vous contactons très prochainement.</p>
        <button ref={button} type="button" className="btn btn-dark" onClick={close}>
          Fermer
        </button>
      </div>
    </div>
  )
}
