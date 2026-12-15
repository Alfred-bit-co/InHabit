/**
 * Recrée les 4 projets d'origine (contenu de démonstration) qui ont été supprimés.
 *
 * - Ne crée QUE ceux qui manquent (comparaison sur le titre) : rien n'est modifié ni supprimé.
 * - Réutilise les images déjà présentes dans la médiathèque (aucun nouvel envoi).
 *
 * Simulation (n'écrit rien) :
 *   npx tsx --env-file=.env.supabase.local src/restaurer-projets.ts
 * Pour de vrai :
 *   $env:APPLIQUER="1"; npx tsx --env-file=.env.supabase.local src/restaurer-projets.ts
 */
import { getPayload } from 'payload'
import config from './payload.config'
import type { Project } from './payload-types'

// true = les projets réapparaissent sur le site ; false = ils reviennent masqués (case « Publié » à cocher)
const PUBLIE = true
const APPLIQUER = process.env.APPLIQUER === '1'

const rt = (...paragraphs: string[]) => ({
  root: {
    type: 'root',
    format: '' as const,
    indent: 0,
    version: 1,
    direction: 'ltr' as const,
    children: paragraphs.map((text) => ({
      type: 'paragraph',
      format: '' as const,
      indent: 0,
      version: 1,
      direction: 'ltr' as const,
      textFormat: 0,
      textStyle: '',
      children: [{ type: 'text', text, format: 0, detail: 0, mode: 'normal', style: '', version: 1 }],
    })),
  },
})

const PROJETS = [
  {
    title: 'Maison Cour d’Ivoire',
    summary: 'Une composition résidentielle apaisée, structurée par une lumière filtrée et des jardins intérieurs.',
    country: '204' as Project['country'], city: 'Cotonou', year: '2026', status: 'en-cours' as const, featured: true,
    fichier: 'projet1',
  },
  {
    title: 'Pavillon Bronze',
    summary: 'Une enveloppe commerciale raffinée, avec un rythme de matériaux chaleureux et une façade poreuse.',
    country: '384' as Project['country'], city: 'Abidjan', year: '2025', status: 'realise' as const, featured: true,
    fichier: 'projet2',
  },
  {
    title: 'Colonne civique linéaire',
    summary: 'Une séquence publique reliant mouvement, ombre, pause et vie collective.',
    country: '768' as Project['country'], city: 'Lomé', year: '2025', status: 'concours' as const, featured: true,
    fichier: 'projet3',
  },
  {
    title: 'The Inward House',
    summary: 'Une étude sur la retenue, le calme des matériaux et l’introspection spatiale.',
    country: '288' as Project['country'], city: 'Accra', year: '2024', status: 'etude' as const, featured: false,
    fichier: 'project',
  },
]

async function main() {
  const payload = await getPayload({ config })
  console.log(APPLIQUER ? '== MODE RÉEL : les projets manquants vont être créés ==' : '== SIMULATION : rien ne sera écrit ==')

  // Retrouve l'image la plus ancienne dont le nom de fichier commence par « base. » ou « base- »
  const image = async (base: string) => {
    const res = await payload.find({
      collection: 'media',
      where: { or: [{ filename: { like: `${base}.` } }, { filename: { like: `${base}-` } }] },
      sort: 'id',
      limit: 1,
      depth: 0,
    })
    const doc = res.docs[0]
    return doc ? { id: doc.id as number, filename: doc.filename ?? '' } : undefined
  }

  const galerie = [await image('hero-main'), await image('hero-secondary')]
  const existants = await payload.find({ collection: 'projects', limit: 100, depth: 0, pagination: false })
  const titres = new Set(existants.docs.map((p) => p.title))
  console.log(`Projets déjà présents : ${[...titres].join(', ') || '(aucun)'}`)

  let crees = 0
  for (const [i, p] of PROJETS.entries()) {
    const { fichier, ...champs } = p
    if (titres.has(p.title)) {
      console.log(`- ${p.title} : déjà présent, ignoré`)
      continue
    }
    const couv = await image(fichier)
    if (!couv) {
      console.log(`- ${p.title} : IMAGE « ${fichier} » INTROUVABLE dans la médiathèque, ignoré (à recréer à la main)`)
      continue
    }
    const cover = couv.id
    console.log(`- ${p.title} : à créer (image n° ${cover} : ${couv.filename})`)
    if (!APPLIQUER) continue
    await payload.create({
      collection: 'projects',
      data: {
        ...champs,
        cover,
        order: i,
        published: PUBLIE,
        role: 'Architecte concepteur',
        context: 'Contexte du projet à compléter : site, climat, enjeux urbains et sociaux.',
        program: 'Programme à compléter : surfaces, usages, nombre d’usagers.',
        approach: rt('Démarche conceptuelle à compléter depuis l’administration.'),
        gallery: galerie
          .filter((g): g is { id: number; filename: string } => Boolean(g))
          .map((g, k) => ({
            image: g.id,
            kind: k ? ('perspective' as const) : ('photo' as const),
            caption: k ? 'Perspective' : 'Vue d’ensemble',
          })),
      },
    })
    crees++
  }
  console.log(APPLIQUER ? `Terminé : ${crees} projet(s) créé(s).` : 'Simulation terminée : rien n’a été écrit.')
  process.exit(0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
