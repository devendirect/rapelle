// Contenus écrits à la main, versionnés avec le site.
// Actualités : un fichier Markdown par article dans src/content/actualites/ (voir le README).
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const actualites = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/actualites" }),
  schema: z.object({
    titre: z.string().max(110),
    /** Une ou deux phrases : description pour les moteurs et chapeau de l'article. */
    description: z.string().max(260),
    /** Date de publication (AAAA-MM-JJ). Un article daté dans le futur n'est pas encore publié. */
    date: z.coerce.date(),
    /** Dernière mise à jour importante, si elle diffère de la date de publication. */
    maj: z.coerce.date().optional(),
    /** analyse, bilan, explication… : étiquette affichée au-dessus du titre. */
    genre: z.enum(["Analyse", "Bilan", "Explication", "Affaire"]).default("Analyse"),
    /** Image de partage (chemin dans public/), sinon une image fabriquée avec le titre (/partage/actualite/…). */
    image: z.string().optional(),
    /** Brouillon : visible seulement en développement (npm run dev). */
    brouillon: z.boolean().default(false),
  }),
});

export const collections = { actualites };
