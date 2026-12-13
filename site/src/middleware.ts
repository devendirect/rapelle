import { defineMiddleware } from "astro:middleware";

// En-têtes de sécurité, sur toutes les réponses du serveur Node (pages, 404, flux, API).
// Les fichiers statiques servis directement par nginx (dist/client) ne passent pas ici.
//
// La politique de contenu (CSP) garde 'unsafe-inline' et toute source https: pour les scripts :
// Google Analytics, AdSense et son bandeau de consentement chargent des scripts depuis de
// nombreux domaines, et Astro insère de petits scripts dans la page. Le reste est verrouillé :
// pas de plugin, pas d'intégration du site dans une autre page, formulaires vers le site seul.
const CSP = [
  "default-src 'self'",
  // 'wasm-unsafe-eval' : le lecteur de codes-barres (ZXing en WebAssembly, servi par le site).
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https:",
  "style-src 'self' 'unsafe-inline'",
  // Photos des fiches (RappelConso, Open Food Facts) et images des annonces.
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  // Mesure d'audience, annonces, consentement.
  "connect-src 'self' https:",
  "frame-src https:",
  // MapLibre dessine la carte dans un worker créé à partir d'un blob.
  "worker-src 'self' blob:",
  "child-src 'self' blob: https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const EN_TETES: Record<string, string> = {
  "Content-Security-Policy": CSP,
  // Un an, sans includeSubDomains : un sous-domaine (messagerie…) ne doit pas être forcé en HTTPS sans le vouloir.
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  // Caméra (scanner) et position (près de chez moi) : seulement pour le site lui-même.
  "Permissions-Policy": "camera=(self), geolocation=(self), microphone=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
};

export const onRequest = defineMiddleware(async (_contexte, suivant) => {
  let reponse = await suivant();
  try {
    for (const [nom, valeur] of Object.entries(EN_TETES)) if (!reponse.headers.has(nom)) reponse.headers.set(nom, valeur);
  } catch {
    // En-têtes en lecture seule (redirection, réponse copiée) : on recopie la réponse.
    reponse = new Response(reponse.body, reponse);
    for (const [nom, valeur] of Object.entries(EN_TETES)) if (!reponse.headers.has(nom)) reponse.headers.set(nom, valeur);
  }
  return reponse;
});
