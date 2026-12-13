// Réglages lus dans l'environnement (site/.env), au démarrage du serveur.
// Tant qu'une valeur est vide, la fonction correspondante n'apparaît pas sur le site :
// pas de script Google sans identifiant, pas de bouton de don sans lien.
const lire = (cle: string): string => (import.meta.env?.[cle] ?? process.env[cle] ?? "").trim();

/** Identifiant d'éditeur AdSense, de la forme « ca-pub-1234567890123456 ». */
export const ADSENSE_CLIENT = lire("ADSENSE_CLIENT");
/** Identifiant de mesure Google Analytics 4, de la forme « G-XXXXXXXXXX ». */
export const GA_ID = lire("GA_ID");
/** Page de don (Ko-fi, Tipeee, PayPal…). */
export const DON_URL = lire("DON_URL");

/** Google est chargé (publicité ou mesure d'audience) : il faut le bandeau de consentement et le lien pour le rouvrir. */
export const GOOGLE_ACTIF = ADSENSE_CLIENT !== "" || GA_ID !== "";
