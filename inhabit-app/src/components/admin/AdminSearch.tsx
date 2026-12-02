import type { Field, Payload, SanitizedCollectionConfig, SanitizedGlobalConfig } from 'payload'
import { AdminSearchClient, type SearchEntry } from './AdminSearchClient'

type Labelish = unknown

/** Libellé lisible (texte, ou version française d'un libellé traduit). */
const text = (v: Labelish): string => {
  if (typeof v === 'string') return v
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return typeof o.fr === 'string' ? o.fr : typeof o.en === 'string' ? o.en : ''
  }
  return ''
}

const humanize = (name: string) => name.replace(/([A-Z])/g, ' $1').replace(/[-_]/g, ' ').trim()

/** Parcourt les champs (onglets, lignes, groupes, listes…) et liste ceux qu'on peut chercher. */
function walk(fields: Field[], where: string[], href: string, out: SearchEntry[], section: string, path: string[] = []) {
  for (const f of fields) {
    const admin = (f as { admin?: { hidden?: boolean; description?: unknown } }).admin
    if (admin?.hidden) continue
    if (f.type === 'tabs') {
      for (const tab of f.tabs) {
        const tabLabel = text(tab.label) || ('name' in tab && tab.name ? humanize(tab.name) : '')
        const tabPath = 'name' in tab && tab.name ? [...path, tab.name] : path
        walk(tab.fields, tabLabel ? [...where, tabLabel] : where, href, out, section, tabPath)
      }
      continue
    }
    if (f.type === 'row') {
      walk(f.fields, where, href, out, section, path)
      continue
    }
    if (f.type === 'collapsible') {
      const label = text(f.label)
      walk(f.fields, label ? [...where, label] : where, href, out, section, path)
      continue
    }
    if (f.type === 'ui' || !('name' in f) || !f.name || f.name === 'id') continue
    const label = text('label' in f ? f.label : '') || humanize(f.name)
    const description = typeof admin?.description === 'string' ? admin.description : ''
    const fieldPath = [...path, f.name]
    out.push({
      title: label,
      where: [section, ...where].join(' › '),
      hint: description,
      href: `${href}#field-${fieldPath.join('__')}`,
      kind: 'champ',
    })
    if (f.type === 'group' || f.type === 'array' || f.type === 'blocks') {
      if (f.type === 'blocks') continue
      walk(f.fields, [...where, label], href, out, section, fieldPath)
    }
  }
}

const groupOf = (c: SanitizedCollectionConfig | SanitizedGlobalConfig) =>
  text((c.admin as { group?: unknown } | undefined)?.group)

const descriptionOf = (c: SanitizedCollectionConfig | SanitizedGlobalConfig) => {
  const comp = (c.admin as { components?: { Description?: { clientProps?: { text?: string } }; elements?: { Description?: { clientProps?: { text?: string } } } } } | undefined)?.components
  return comp?.Description?.clientProps?.text || comp?.elements?.Description?.clientProps?.text || ''
}

/** Index de recherche : rubriques, réglages (champs) et raccourcis de l'admin. */
export function buildSearchEntries(payload: Payload): SearchEntry[] {
  const adminRoute = payload.config.routes.admin || '/admin'
  const entries: SearchEntry[] = [
    {
      title: 'Paiements à valider',
      where: 'Ventes & membres › Commandes',
      hint: 'Commandes payées qui attendent votre validation pour ouvrir l’accès du membre.',
      href: `${adminRoute}/collections/orders?where[status][equals]=a-valider`,
      kind: 'raccourci',
    },
  ]

  for (const c of payload.config.collections) {
    if ((c.admin as { hidden?: unknown })?.hidden === true) continue
    if (c.slug.startsWith('payload-')) continue
    const name = text(c.labels?.plural) || humanize(c.slug)
    const href = `${adminRoute}/collections/${c.slug}`
    entries.push({ title: name, where: groupOf(c) || 'Rubriques', hint: descriptionOf(c), href, kind: 'rubrique' })
    entries.push({ title: `Ajouter : ${text(c.labels?.singular) || name}`, where: name, hint: '', href: `${href}/create`, kind: 'raccourci' })
    walk(c.fields, [], `${href}/create`, entries, name)
  }
  for (const g of payload.config.globals) {
    if ((g.admin as { hidden?: unknown })?.hidden === true) continue
    const name = text(g.label) || humanize(g.slug)
    const href = `${adminRoute}/globals/${g.slug}`
    entries.push({ title: name, where: groupOf(g) || 'Réglages', hint: descriptionOf(g), href, kind: 'rubrique' })
    walk(g.fields, [], href, entries, name)
  }

  // Les champs des collections mènent à la liste de la rubrique (pas à la création)
  return entries.map((e) =>
    e.kind === 'champ' && e.href.includes('/create#') ? { ...e, href: e.href.replace(/\/create#.*$/, '') } : e,
  )
}

/**
 * Loupe de recherche de l'admin (en haut du menu, et dans le bandeau du tableau de bord) :
 * trouve une rubrique ou un réglage (« prix », « taille du livre », « précommande »…) et y mène directement.
 */
export async function AdminSearch({ payload }: { payload?: Payload }) {
  if (!payload) return null
  return <AdminSearchClient entries={buildSearchEntries(payload)} />
}
