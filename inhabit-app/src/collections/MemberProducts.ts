import type { CollectionConfig, GlobalConfig } from 'payload'
import { adminOnly, anyone, isAdmin } from '../access'
import { CURRENCIES } from '../lib/payments/money'

export const MEMBER_PRODUCT_KINDS = [
  { label: 'Lecture en ligne du livre CONCEPT', value: 'lecture' },
  { label: 'Contenu à lire dans l’espace membre (texte, vidéo…)', value: 'contenu' },
  { label: 'Lien (page du site, document, vidéo, dossier en ligne…)', value: 'lien' },
] as const

const isLink = (v: unknown) =>
  !v || /^(\/(?!\/)|https:\/\/)/i.test(String(v).trim())
    ? true
    : 'Indiquez une page du site (commence par /) ou une adresse complète (https://…).'

/**
 * Produits affichés dans l'espace membre. L'administrateur choisit pour chacun s'il est gratuit
 * ou payant. Un produit payant reste visible avec un cadenas : un clic mène à la page de paiement.
 * Le contenu (texte, lien) n'est jamais envoyé à un membre qui ne l'a pas débloqué.
 */
export const MemberProducts: CollectionConfig = {
  slug: 'member-products',
  labels: { singular: 'Produit de l’espace membre', plural: 'Espace membre — produits' },
  defaultSort: 'order',
  admin: {
    group: 'Ventes & membres',
    useAsTitle: 'title',
    defaultColumns: ['title', 'access', 'kind', 'priceAmount', 'published'],
    hideAPIURL: true,
    components: {
      Description: {
        path: '/components/admin/Description#Description',
        clientProps: {
          text: 'Tout ce que voient vos membres une fois connectés. Choisissez pour chaque produit « Gratuit » ou « Payant » : un produit payant s’affiche avec un cadenas et mène à la page de paiement. Tant que cette liste est vide, l’espace membre propose la lecture en ligne du livre (payante).',
        },
      },
    },
  },
  // Les membres ne lisent jamais cette collection directement : les pages du site la lisent côté serveur
  access: adminOnly,
  fields: [
    { name: 'title', type: 'text', label: 'Nom du produit', required: true },
    {
      type: 'row',
      fields: [
        {
          name: 'access',
          type: 'radio',
          label: 'Accès',
          required: true,
          defaultValue: 'payant',
          options: [
            { label: 'Payant (cadenas)', value: 'payant' },
            { label: 'Gratuit pour tous les membres', value: 'gratuit' },
          ],
          admin: { layout: 'horizontal' },
        },
        {
          name: 'kind',
          type: 'select',
          label: 'Ce que le membre obtient',
          required: true,
          defaultValue: 'contenu',
          options: [...MEMBER_PRODUCT_KINDS],
        },
      ],
    },
    { name: 'summary', type: 'textarea', label: 'Description courte (visible par tous les membres)' },
    { name: 'image', type: 'upload', relationTo: 'media', label: 'Image' },
    {
      type: 'row',
      admin: {
        condition: (_, s) => s?.access === 'payant' && s?.kind !== 'lecture',
      },
      fields: [
        { name: 'priceAmount', type: 'number', label: 'Prix (nombre seul, ex. 15)', min: 0 },
        { name: 'currency', type: 'select', label: 'Devise', defaultValue: 'eur', options: [...CURRENCIES] },
      ],
    },
    {
      type: 'ui',
      name: 'lectureNote',
      admin: {
        condition: (_, s) => s?.kind === 'lecture',
        components: {
          Field: {
            path: '/components/admin/Description#Description',
            clientProps: {
              text: 'Lecture en ligne : le prix et la durée se règlent dans « Livre CONCEPT → Éditions » (éditions « Ouvre la lecture en ligne »). Mettez « Gratuit » pour ouvrir le livre à tous les membres.',
            },
          },
        },
      },
    },
    {
      name: 'content',
      type: 'richText',
      label: 'Contenu (visible seulement une fois débloqué)',
      admin: { condition: (_, s) => s?.kind === 'contenu' },
    },
    {
      name: 'url',
      type: 'text',
      label: 'Lien (donné seulement une fois débloqué)',
      validate: isLink,
      admin: {
        condition: (_, s) => s?.kind === 'lien',
        description: 'Une page du site (ex. /publications) ou une adresse complète https://…',
      },
    },
    {
      name: 'published',
      type: 'checkbox',
      label: 'Affiché dans l’espace membre',
      defaultValue: true,
      admin: { position: 'sidebar' },
    },
    {
      name: 'order',
      type: 'number',
      label: 'Ordre d’affichage',
      defaultValue: 0,
      admin: { position: 'sidebar', description: 'Les plus petits nombres en premier.' },
    },
  ],
}

/** Réglages de l'espace membre : validation des paiements par l'administrateur. */
export const MemberSpace: GlobalConfig = {
  slug: 'member-space',
  label: 'Espace membre — réglages',
  admin: {
    group: 'Ventes & membres',
    hideAPIURL: true,
    components: {
      elements: {
        Description: {
          path: '/components/admin/Description#Description',
          clientProps: {
            text: 'Après un paiement, le membre est prévenu que son paiement doit être vérifié et validé par vous. Validez-le dans « Commandes » (bouton « Valider le paiement ») : l’accès s’ouvre et le membre reçoit un email.',
          },
        },
      },
    },
  },
  access: { read: anyone, update: isAdmin },
  fields: [
    {
      name: 'manualValidation',
      type: 'checkbox',
      label: 'Valider chaque paiement à la main avant d’ouvrir l’accès',
      defaultValue: true,
      admin: {
        description:
          'Décoché : l’accès s’ouvre dès que le paiement est confirmé, sans validation. Ne concerne pas l’accompagnement (déjà confirmé par vous avant le paiement).',
      },
    },
    {
      name: 'validationDelay',
      type: 'text',
      label: 'Délai annoncé au membre',
      defaultValue: '2 à 3 jours',
      admin: { description: 'Affiché dans le message : « … validé par l’administrateur sous 2 à 3 jours maximum ».' },
    },
  ],
}
