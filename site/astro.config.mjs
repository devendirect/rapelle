// @ts-check
import node from "@astrojs/node";
import { defineConfig } from "astro/config";

// Rappelle : rendu serveur. Les pages lisent la base PostgreSQL du pipeline
// (../pipeline) à chaque requête : la recherche et les filtres combinés
// (département, statut, catégorie, risque) se font en SQL, côté serveur.
export default defineConfig({
  site: "https://rappelle.fr",
  output: "server",
  adapter: node({ mode: "standalone" }),
  trailingSlash: "never",
  security: { checkOrigin: true },
  devToolbar: { enabled: false },
});
