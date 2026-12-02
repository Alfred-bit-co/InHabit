'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

export type SearchEntry = { title: string; where: string; hint: string; href: string; kind: 'rubrique' | 'champ' | 'raccourci' }

/** Sans accents ni majuscules : « précommande » trouve « Precommande ». */
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

const KIND: Record<SearchEntry['kind'], string> = { rubrique: 'Rubrique', champ: 'Réglage', raccourci: 'Raccourci' }

export function AdminSearchClient({ entries, autoFocus = false }: { entries: SearchEntry[]; autoFocus?: boolean }) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  const indexed = useMemo(
    () => entries.map((e) => ({ e, title: norm(e.title), rest: norm(`${e.where} ${e.hint}`) })),
    [entries],
  )

  const results = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean)
    if (!words.length) return []
    return indexed
      .map(({ e, title, rest }) => {
        let score = 0
        for (const w of words) {
          if (title.startsWith(w)) score += 6
          else if (title.includes(w)) score += 4
          else if (rest.includes(w)) score += 1
          else return null
        }
        if (e.kind === 'rubrique') score += 2
        if (e.kind === 'raccourci') score += 1
        return { e, score }
      })
      .filter((r): r is { e: SearchEntry; score: number } => r !== null)
      .sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title, 'fr'))
      .slice(0, 12)
      .map((r) => r.e)
  }, [q, indexed])

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus()
  }, [autoFocus])

  // Ctrl+K (ou ⌘K) place le curseur dans la recherche (si elle est affichée sur cette page)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!inputRef.current || inputRef.current.offsetParent === null) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
    }
    const onClick = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
    }
  }, [])

  const go = (e: SearchEntry) => {
    setOpen(false)
    setQ('')
    router.push(e.href)
  }

  const showList = open && q.trim().length > 0

  return (
    <div className="ih-find" ref={boxRef}>
      <label className="ih-find-field">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span className="sr-only">Rechercher un réglage ou une rubrique</span>
        <input
          ref={inputRef}
          type="search"
          value={q}
          placeholder="Rechercher un réglage…"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((i) => Math.min(i + 1, results.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((i) => Math.max(i - 1, 0))
            } else if (e.key === 'Enter' && results[active]) {
              e.preventDefault()
              go(results[active])
            } else if (e.key === 'Escape') {
              setOpen(false)
            }
          }}
        />
        <kbd aria-hidden="true">Ctrl K</kbd>
      </label>
      {showList && (
        <ul className="ih-find-results" id={listId} role="listbox">
          {results.length === 0 && <li className="ih-find-empty">Aucun résultat pour « {q} ».</li>}
          {results.map((e, i) => (
            <li
              key={`${e.href}-${e.title}-${i}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(ev) => {
                ev.preventDefault()
                go(e)
              }}
            >
              <span className="ih-find-kind">{KIND[e.kind]}</span>
              <strong>{e.title}</strong>
              <span className="ih-find-where">{e.where}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
