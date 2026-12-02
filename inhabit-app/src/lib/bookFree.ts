import type { Payload } from 'payload'

/**
 * Le livre est-il offert à tous les membres ? (produit « Lecture en ligne » de l'espace membre
 * réglé sur « Gratuit » dans l'admin). Fichier sans autre dépendance : utilisé aussi par la
 * configuration (droits de lecture des chapitres).
 */
export async function isBookFree(payload: Payload) {
  const { totalDocs } = await payload.count({
    collection: 'member-products',
    where: { and: [{ kind: { equals: 'lecture' } }, { access: { equals: 'gratuit' } }, { published: { equals: true } }] },
    overrideAccess: true,
  })
  return totalDocs > 0
}
