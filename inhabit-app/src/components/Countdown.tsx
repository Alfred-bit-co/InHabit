'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

const two = (n: number) => String(n).padStart(2, '0')

/**
 * Compte à rebours jusqu'à `endsAt`. `serverNow` corrige une horloge mal réglée chez le visiteur.
 * À zéro, la page se recharge : l'accueil retrouve son titre habituel.
 */
export function Countdown({ endsAt, serverNow, compact = false }: { endsAt: string; serverNow: string; compact?: boolean }) {
  const router = useRouter()
  const [left, setLeft] = useState<number | null>(null)

  useEffect(() => {
    const offset = new Date(serverNow).getTime() - Date.now()
    const end = new Date(endsAt).getTime()
    let done = false
    const tick = () => {
      const ms = Math.max(0, end - (Date.now() + offset))
      setLeft(ms)
      if (ms === 0 && !done) {
        done = true
        router.refresh()
      }
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [endsAt, serverNow, router])

  const s = left === null ? null : Math.floor(left / 1000)
  const parts = [
    { label: 'Heures', value: s === null ? '––' : two(Math.floor(s / 3600)) },
    { label: 'Minutes', value: s === null ? '––' : two(Math.floor((s % 3600) / 60)) },
    { label: 'Secondes', value: s === null ? '––' : two(s % 60) },
  ]

  return (
    <div className={`countdown${compact ? ' countdown-sm' : ''}`} role="timer" aria-label="Temps restant pour profiter de l’offre">
      {parts.map((p, i) => (
        <div key={p.label} className="countdown-cell">
          <strong aria-hidden="true">{p.value}</strong>
          <span>{p.label}</span>
          {i < parts.length - 1 && <i aria-hidden="true">:</i>}
        </div>
      ))}
    </div>
  )
}
