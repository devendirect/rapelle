// Passages des assistants d'IA (ChatGPT, Perplexity, Claude…), envoyés à Matomo par le serveur :
// ces robots n'exécutent pas JavaScript, le script de mesure des pages ne les voit donc pas.
// API de suivi HTTP de Matomo, mode « robots » (recMode=1, Matomo 5.7 ou plus récent).
// Ni adresse IP ni cookie : seulement l'adresse de la page, la signature du robot et la réponse.
import { MATOMO_ACTIF, MATOMO_SITE_ID, MATOMO_URL } from "./config.ts";

/** Signatures des robots et assistants d'IA connus. Matomo écarte ceux qu'il ne classe pas. */
const ROBOTS_IA =
  /ChatGPT-User|OAI-SearchBot|GPTBot|Perplexity-User|PerplexityBot|Claude-User|Claude-SearchBot|ClaudeBot|MistralAI-User|DuckAssistBot|Meta-ExternalAgent|Meta-ExternalFetcher|Gemini-Deep-Research|Google-NotebookLM|Amazonbot|YouBot|cohere-ai|Bytespider|CCBot/i;

/** Réponses utiles à compter : pages, flux, llms.txt, plan du site, API (pas les images ni les scripts). */
const TYPES_SUIVIS = /text\/html|text\/plain|xml|json/;

export const estRobotIA = (agent: string): boolean => ROBOTS_IA.test(agent);

export function adresseSuivi(page: string, agent: string, statut: number, octets: number | null, dureeMs: number): string {
  const p = new URLSearchParams({
    idsite: MATOMO_SITE_ID,
    rec: "1",
    recMode: "1",
    url: page,
    ua: agent.slice(0, 500),
    http_status: String(statut),
    pf_srv: String(Math.max(0, Math.round(dureeMs))),
  });
  if (octets !== null) p.set("bw_bytes", String(octets));
  return `${MATOMO_URL}matomo.php?${p}`;
}

/**
 * Signale à Matomo le passage d'un assistant d'IA, sans attendre la réponse :
 * une instance Matomo lente ou en panne ne ralentit jamais le site.
 */
export function signalerRobotIA(requete: Request, statut: number, typeContenu: string, octets: number | null, dureeMs: number): void {
  if (!MATOMO_ACTIF || requete.method !== "GET") return;
  const agent = requete.headers.get("user-agent") ?? "";
  if (!estRobotIA(agent) || !TYPES_SUIVIS.test(typeContenu)) return;
  // Adresse publique du site (astro.config) : derrière le serveur web, la requête peut arriver en http://localhost.
  const recue = new URL(requete.url);
  const page = new URL(recue.pathname + recue.search, import.meta.env.SITE ?? recue.origin).href;
  fetch(adresseSuivi(page, agent, statut, octets, dureeMs), {
    headers: { "User-Agent": "Rappelle (suivi robots IA)" },
    signal: AbortSignal.timeout(3000),
  }).catch(() => {});
}
