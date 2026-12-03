import { defineConfig } from "drizzle-kit";
import { chargerFichierEnv } from "./src/config/env.ts";

chargerFichierEnv();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL est requis (voir .env.example)");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dbCredentials: {
    url: databaseUrl,
  },
});
