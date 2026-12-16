import type { GlobalBeforeChangeHook, GlobalConfig } from 'payload'
import { anyone, isAdmin } from '../access'
import { CURRENCIES } from '../lib/payments/money'

/**
 * Le compte à rebours démarre quand l'administrateur coche « Compte à rebours actif » et sauvegarde.
 * - Date de début vide : il démarre tout de suite.
 * - Date de début choisie dans le calendrier : il démarre à cette date (programmé à l'avance).
 * - « Redémarrer à zéro » : repart de maintenant, sauf si une nouvelle date est choisie dans la même sauvegarde.
 * - Décocher « actif » arrête l'offre.
 */
const time = (v: unknown) => (v ? new Date(String(v)).getTime() : NaN)

const startStop: GlobalBeforeChangeHook = ({ data, originalDoc }) => {
  if (!data.active) {
    if (originalDoc?.active) data.startedAt = null // arrêt de l'offre
    data.restart = false
    return data
  }
  const chosen = Number.isFinite(time(data.startedAt)) && time(data.startedAt) !== time(originalDoc?.startedAt)
  if (!chosen && (data.restart || !originalDoc?.active || !data.startedAt)) {
    data.startedAt = new Date().toISOString()
  }
  data.restart = false
  return data
}

export const PreorderCampaign: GlobalConfig = {
  slug: 'preorder-campaign',
  label: 'Précommande du livre (compte à rebours)',
  admin: {
    group: 'Mon site',
    hideAPIURL: true,
    components: {
      elements: {
        Description: {
          path: '/components/admin/Description#Description',
          clientProps: {
            text: 'Lancez l’offre de précommande : cochez « Compte à rebours actif » puis Sauvegarder. Le compte à rebours remplace le grand titre de l’accueil pendant la durée choisie, puis le titre habituel revient tout seul.',
          },
        },
      },
    },
  },
  access: { read: anyone, update: isAdmin },
  hooks: { beforeChange: [startStop] },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'active',
          type: 'checkbox',
          label: 'Compte à rebours actif',
          defaultValue: false,
          admin: { description: 'Cochez puis Sauvegarder = démarrage (immédiat, ou à la date choisie ci-dessous). Décochez pour arrêter.' },
        },
        {
          name: 'restart',
          type: 'checkbox',
          label: 'Redémarrer à zéro',
          defaultValue: false,
          admin: { description: 'Cochez puis Sauvegarder pour relancer toute la durée.' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'durationHours', type: 'number', label: 'Durée (heures)', defaultValue: 48, min: 1, max: 720, required: true },
        {
          name: 'startedAt',
          type: 'date',
          label: 'Date et heure de début',
          admin: {
            date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd/MM/yyyy HH:mm', timeIntervals: 15 },
            description:
              'Laissez vide pour démarrer dès la sauvegarde. Pour programmer l’offre, cliquez sur le calendrier, choisissez le jour et l’heure, cochez « actif » puis Sauvegarder.',
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'regularPrice', type: 'number', label: 'Prix normal (avant remise)', defaultValue: 39.99, min: 0, required: true },
        { name: 'discountPercent', type: 'number', label: 'Remise (%)', defaultValue: 25, min: 1, max: 90, required: true },
        { name: 'currency', type: 'select', label: 'Devise', defaultValue: 'eur', options: [...CURRENCIES] },
      ],
    },
    { name: 'eyebrow', type: 'text', label: 'Surtitre (accueil)', defaultValue: 'Précommande · Livre CONCEPT' },
    { name: 'buttonLabel', type: 'text', label: 'Texte du bouton (accueil)', defaultValue: 'Avoir CONCEPT à −25 %' },
  ],
}
