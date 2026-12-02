'use client'
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export type BookPage = { id: string; src: string; alt: string; caption?: string | null }

/**
 * Pages du livre (les plus récentes d'abord) : les `visible` premières s'affichent, avec une pastille « +N » s'il en reste.
 * Un clic agrandit l'image sur un fond flou :
 * - toucher l'image passe à la suivante (la dernière referme) ;
 * - toucher le fond flou referme ;
 * - glisser, la molette, les flèches du clavier ou les boutons font défiler ; Échap referme.
 */
export function BookPages({ pages, visible = 3 }: { pages: BookPage[]; visible?: number }) {
  const [open, setOpen] = useState<number | null>(null)
  const [index, setIndex] = useState(0)
  const trackRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const wheelLock = useRef(0)

  const shown = pages.slice(0, visible)
  const more = pages.length - shown.length

  const close = useCallback(() => {
    setOpen(null)
    openerRef.current?.focus()
  }, [])

  const go = useCallback(
    (i: number) => {
      const track = trackRef.current
      if (!track) return
      if (i < 0) return
      if (i >= pages.length) return close()
      track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' })
    },
    [pages.length, close],
  )

  // Ouverture : on se place sur l'image cliquée, on bloque la page derrière
  useEffect(() => {
    if (open === null) return
    const track = trackRef.current
    if (track) track.scrollLeft = open * track.clientWidth
    closeRef.current?.focus()
    const root = document.documentElement
    root.classList.add('lightbox-open')
    return () => root.classList.remove('lightbox-open')
  }, [open])

  // Clavier
  useEffect(() => {
    if (open === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      else if (e.key === 'ArrowRight') go(index + 1 < pages.length ? index + 1 : index)
      else if (e.key === 'ArrowLeft') go(index - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, index, pages.length, go, close])

  // Molette verticale = image suivante / précédente
  useEffect(() => {
    const track = trackRef.current
    if (open === null || !track) return
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return // défilement horizontal : laissé au navigateur
      e.preventDefault()
      const now = Date.now()
      if (now - wheelLock.current < 450 || Math.abs(e.deltaY) < 4) return
      wheelLock.current = now
      const current = Math.round(track.scrollLeft / track.clientWidth)
      if (e.deltaY > 0 && current < pages.length - 1) go(current + 1)
      else if (e.deltaY < 0) go(current - 1)
    }
    track.addEventListener('wheel', onWheel, { passive: false })
    return () => track.removeEventListener('wheel', onWheel)
  }, [open, pages.length, go])

  if (!pages.length) return null

  return (
    <>
      <div className={`book-pages book-pages-${Math.min(shown.length, 3)}`}>
        {shown.map((p, i) => {
          const last = i === shown.length - 1 && more > 0
          return (
            <figure key={p.id}>
              <button
                type="button"
                className="book-page-thumb"
                data-cursor={last ? `+${more}` : 'Agrandir'}
                aria-label={last ? `Agrandir la page ${i + 1} — ${more} autre${more > 1 ? 's' : ''} page${more > 1 ? 's' : ''} à voir` : `Agrandir la page ${i + 1}`}
                onClick={(e) => {
                  openerRef.current = e.currentTarget
                  setIndex(i)
                  setOpen(i)
                }}
              >
                <img src={p.src} alt={p.alt} loading="lazy" decoding="async" />
                {last && (
                  <span className="book-pages-more" aria-hidden="true">
                    <strong>+{more}</strong>
                    <span>page{more > 1 ? 's' : ''} à feuilleter</span>
                  </span>
                )}
              </button>
              {p.caption && <figcaption>{p.caption}</figcaption>}
            </figure>
          )
        })}
      </div>

      {open !== null &&
        createPortal(
          <div className="lightbox" role="dialog" aria-modal="true" aria-label="Pages du livre" data-lenis-prevent>
            <div
              ref={trackRef}
              className="lightbox-track"
              onScroll={(e) => {
                const t = e.currentTarget
                setIndex(Math.round(t.scrollLeft / t.clientWidth))
              }}
            >
              {pages.map((p, i) => (
                // Le fond flou autour de l'image referme ; l'image elle-même passe à la suivante
                <div
                  key={p.id}
                  className="lightbox-slide"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) close()
                  }}
                >
                  <figure>
                    <img
                      src={p.src}
                      alt={p.alt}
                      decoding="async"
                      loading={Math.abs(i - open) <= 1 ? undefined : 'lazy'}
                      onClick={() => go(i + 1)}
                    />
                  </figure>
                </div>
              ))}
            </div>

            <div className="lightbox-bar">
              <span className="lightbox-count" aria-live="polite">
                {index + 1} / {pages.length}
              </span>
              {pages[index]?.caption && <span className="lightbox-caption">{pages[index].caption}</span>}
              <div className="lightbox-nav">
                <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Page précédente">
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => go(index + 1)}
                  disabled={index >= pages.length - 1}
                  aria-label="Page suivante"
                >
                  →
                </button>
                <button ref={closeRef} type="button" onClick={close} aria-label="Fermer">
                  ✕
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
