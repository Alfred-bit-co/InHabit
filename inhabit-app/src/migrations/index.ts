import * as migration_20261113_103247_initial from './20261113_103247_initial';
import * as migration_20261115_120818_media_alt_facultatif from './20261115_120818_media_alt_facultatif';
import * as migration_20261123_004525_espace_membre_paiements from './20261123_004525_espace_membre_paiements';
import * as migration_20261123_142007_membres_google from './20261123_142007_membres_google';
import * as migration_20261125_011159_page_produits from './20261125_011159_page_produits';
import * as migration_20261201_203914_paiements_prets from './20261201_203914_paiements_prets';
import * as migration_20261202_005049_modifications_client from './20261202_005049_modifications_client';
import * as migration_20261215_201935_precommande_livre from './20261215_201935_precommande_livre';
import * as migration_20261216_215147_anti_spam_precommandes from './20261216_215147_anti_spam_precommandes';
import * as migration_20261222_120926_securite_limites from './20261222_120926_securite_limites';

export const migrations = [
  {
    up: migration_20261113_103247_initial.up,
    down: migration_20261113_103247_initial.down,
    name: '20261113_103247_initial',
  },
  {
    up: migration_20261115_120818_media_alt_facultatif.up,
    down: migration_20261115_120818_media_alt_facultatif.down,
    name: '20261115_120818_media_alt_facultatif',
  },
  {
    up: migration_20261123_004525_espace_membre_paiements.up,
    down: migration_20261123_004525_espace_membre_paiements.down,
    name: '20261123_004525_espace_membre_paiements',
  },
  {
    up: migration_20261123_142007_membres_google.up,
    down: migration_20261123_142007_membres_google.down,
    name: '20261123_142007_membres_google',
  },
  {
    up: migration_20261125_011159_page_produits.up,
    down: migration_20261125_011159_page_produits.down,
    name: '20261125_011159_page_produits',
  },
  {
    up: migration_20261201_203914_paiements_prets.up,
    down: migration_20261201_203914_paiements_prets.down,
    name: '20261201_203914_paiements_prets',
  },
  {
    up: migration_20261202_005049_modifications_client.up,
    down: migration_20261202_005049_modifications_client.down,
    name: '20261202_005049_modifications_client',
  },
  {
    up: migration_20261215_201935_precommande_livre.up,
    down: migration_20261215_201935_precommande_livre.down,
    name: '20261215_201935_precommande_livre',
  },
  {
    up: migration_20261216_215147_anti_spam_precommandes.up,
    down: migration_20261216_215147_anti_spam_precommandes.down,
    name: '20261216_215147_anti_spam_precommandes',
  },
  {
    up: migration_20261222_120926_securite_limites.up,
    down: migration_20261222_120926_securite_limites.down,
    name: '20261222_120926_securite_limites'
  },
];
