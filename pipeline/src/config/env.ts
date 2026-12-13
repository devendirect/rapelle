import { z } from "zod";

// Aucune détection d'environnement : le comportement (TCP en dev Windows,
// socket Unix en prod Debian) découle entièrement de la forme de DATABASE_URL,
// jamais d'un test explicite sur NODE_ENV ou la plateforme.
// Pas de z.string().url() : le format socket Unix de pg
// ("postgres://user:pass@/db?host=/var/run/postgresql", hôte vide dans
// l'autorité) est rejeté par le parseur WHATWG URL utilisé par .url().
const envSchema = z.object({
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "doit commencer par postgres:// ou postgresql://"),
  RAPPELCONSO_SOURCE_URL: z
    .string()
    .url()
    .default("https://www.data.gouv.fr/api/1/datasets/r/7b212733-7f5b-4ff3-b5b2-c7fea20f9cb1"),
  // IndexNow : clé servie par le site à /<clé>.txt. Vide (poste local) : aucun envoi.
  INDEXNOW_KEY: z.string().trim().default(""),
  SITE_URL: z.string().url().default("https://rappelle.fr"),
});

export type Env = z.infer<typeof envSchema>;

// Charge .env s'il existe, sans imposer de drapeau à l'appelant : la même
// commande fonctionne sous tsx, sous node et sous systemd (où les variables
// viennent déjà de EnvironmentFile — l'absence du fichier n'est pas une erreur).
// Les variables déjà définies dans l'environnement ne sont pas écrasées.
export function chargerFichierEnv(chemin = ".env"): void {
  try {
    process.loadEnvFile(chemin);
  } catch {
    // Fichier absent ou illisible : on s'en remet à process.env.
  }
}

export function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Configuration invalide : ${result.error.message}`);
  }
  return result.data;
}
