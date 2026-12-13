import { defineMiddleware } from "astro:middleware";
import { signalerRobotIA } from "./lib/robots-ia.ts";

// En-têtes de sécurité, sur toutes les réponses du serveur Node (pages, 404, flux, API).
// Les fichiers statiques servis directement par nginx (dist/client) ne passent pas ici.
//
// Scripts : politique « stricte » à nonce. Chaque page reçoit un jeton aléatoire, ajouté ici
// à toutes ses balises <script> ; seuls ces scripts s'exécutent. 'strict-dynamic' autorise ce
// qu'ils chargent à leur tour (Google Analytics, AdSense et son bandeau de consentement).
// Aucun attribut onclick / onerror… dans le HTML : ils seraient bloqués (voir Base.astro).
function csp(nonce: string): string {
  return [
    "default-src 'self'",
    // 'wasm-unsafe-eval' : le lecteur de codes-barres (ZXing en WebAssembly, servi par le site).
    `script-src 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'`,
    "style-src 'self' 'unsafe-inline'",
    // Photos (RappelConso, Open Food Facts, en secours) et images des annonces.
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
}

const EN_TETES: Record<string, string> = {
  // Un an, sans includeSubDomains : un sous-domaine (messagerie…) ne doit pas être forcé en HTTPS sans le vouloir.
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  // Caméra (scanner) et position (près de chez moi) : seulement pour le site lui-même.
  "Permissions-Policy": "camera=(self), geolocation=(self), microphone=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
};

function nouveauNonce(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
}

export const onRequest = defineMiddleware(async (contexte, suivant) => {
  const debut = performance.now();
  const reponse = await suivant();
  const enTetes = new Headers(reponse.headers);
  for (const [nom, valeur] of Object.entries(EN_TETES)) if (!enTetes.has(nom)) enTetes.set(nom, valeur);

  // Pages HTML : nonce sur chaque <script>, et la politique qui l'autorise.
  let corps: BodyInit | null = reponse.body;
  if ((enTetes.get("Content-Type") ?? "").includes("text/html") && reponse.body) {
    const nonce = nouveauNonce();
    const html = await reponse.text();
    const page = html.replace(/<script(?=[\s>])(?![^>]*\snonce=)/g, `<script nonce="${nonce}"`);
    corps = page;
    enTetes.set("Content-Security-Policy", csp(nonce));
    enTetes.delete("Content-Length");
    signalerRobotIA(contexte.request, reponse.status, "text/html", Buffer.byteLength(page), performance.now() - debut);
  } else {
    if (!enTetes.has("Content-Security-Policy")) enTetes.set("Content-Security-Policy", csp(nouveauNonce()));
    const taille = Number(enTetes.get("Content-Length"));
    signalerRobotIA(contexte.request, reponse.status, enTetes.get("Content-Type") ?? "", Number.isFinite(taille) && taille > 0 ? taille : null, performance.now() - debut);
  }
  return new Response(corps, { status: reponse.status, statusText: reponse.statusText, headers: enTetes });
});
