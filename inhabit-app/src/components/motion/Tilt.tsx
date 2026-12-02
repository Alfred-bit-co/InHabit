'use client'

import { useRef } from 'react'

/**
 * Incline légèrement son contenu en 3D selon la position de la souris.
 * Un seul calcul par image affichée (requestAnimationFrame), même si la souris envoie plus d'événements.
 */
export function Tilt({ children, max = 7, className = '' }: { children: React.ReactNode; max?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const frame = useRef(0)
  const pos = useRef({ x: 0, y: 0 })

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    pos.current = { x: e.clientX, y: e.clientY }
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      const el = ref.current
      if (!el || !window.matchMedia('(pointer: fine)').matches) return
      const r = el.getBoundingClientRect()
      const x = (pos.current.x - r.left) / r.width - 0.5
      const y = (pos.current.y - r.top) / r.height - 0.5
      el.style.transform = `perspective(1200px) rotateY(${x * max}deg) rotateX(${-y * max}deg)`
    })
  }
  const reset = () => {
    if (frame.current) cancelAnimationFrame(frame.current)
    frame.current = 0
    if (ref.current) ref.current.style.transform = 'perspective(1200px) rotateY(0) rotateX(0)'
  }

  return (
    <div ref={ref} className={`tilt ${className}`} onMouseMove={onMove} onMouseLeave={reset}>
      {children}
    </div>
  )
}
