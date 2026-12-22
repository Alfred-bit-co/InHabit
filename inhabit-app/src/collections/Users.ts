import type { CollectionConfig } from 'payload'
import { adminOnly, isAdminUser } from '../access'
import { authRateLimit } from '../hooks/authRateLimit'
import { ACCOUNT_LOCK } from '../lib/rateLimit'
import { secureCookies } from '../lib/secureCookies'

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Compte administrateur', plural: 'Comptes administrateurs' },
  admin: {
    useAsTitle: 'email',
    group: 'Réglages',
    defaultColumns: ['email', 'name'],
    hideAPIURL: true,
    components: {
      Description: { path: '/components/admin/Description#Description', clientProps: { text: 'Les personnes qui peuvent se connecter à cet espace. Ajoutez un compte par personne.' } },
    },
  },
  // Explicite : sans cela, Payload autorise tout compte connecté… y compris un membre du site.
  access: { ...adminOnly, admin: ({ req }) => isAdminUser(req.user) },
  auth: {
    // Blocage du compte après 50 échecs seulement : les essais sont d'abord limités par adresse IP
    // (voir hooks/authRateLimit), pour qu'un inconnu ne puisse pas bloquer l'administrateur.
    ...ACCOUNT_LOCK,
    cookies: { secure: secureCookies() },
  },
  hooks: { beforeOperation: [authRateLimit] },
  fields: [{ name: 'name', type: 'text', label: 'Nom' }],
}
