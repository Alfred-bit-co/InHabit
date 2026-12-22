import { APIError, type CollectionBeforeOperationHook } from 'payload'
import {
  consume,
  FORGOT_EMAIL_LIMITS,
  FORGOT_IP_LIMITS,
  LOGIN_LIMITS,
  RATE_LIMITED_MESSAGE,
  requestIp,
} from '../lib/rateLimit'

const tooMany = () => new APIError(RATE_LIMITED_MESSAGE, 429, undefined, true)

/**
 * Limites anti-abus des comptes (administrateurs et membres), quelle que soit la porte d'entrée :
 * formulaires du site, API REST (/api/users/login…) ou GraphQL.
 * - connexion : 10 essais par 15 minutes et 20 par jour, par adresse IP ;
 * - mot de passe oublié : 5 demandes par heure par adresse IP, 3 par heure pour un même email.
 */
export const authRateLimit: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  if (operation !== 'login' && operation !== 'forgotPassword') return args

  const ip = await requestIp(req.headers)
  if (operation === 'login') {
    if (!(await consume(req.payload, `login:${args.collection?.config?.slug ?? ''}`, ip, LOGIN_LIMITS)).ok) throw tooMany()
    return args
  }

  if (!(await consume(req.payload, 'forgot-ip', ip, FORGOT_IP_LIMITS)).ok) throw tooMany()
  const email = typeof args.data?.email === 'string' ? args.data.email.trim().toLowerCase() : ''
  if (!(await consume(req.payload, 'forgot-email', email, FORGOT_EMAIL_LIMITS)).ok) throw tooMany()
  return args
}
