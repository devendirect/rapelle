import {
  bigserial,
  char,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  timestamp,
} from "drizzle-orm/pg-core";
import { fiche } from "./fiche";

export const ingestionStatut = pgEnum("ingestion_statut", ["en_cours", "succes", "echec"]);

export const ingestionRun = pgTable("ingestion_run", {
  id: serial("id").primaryKey(),
  demarreA: timestamp("demarre_a", { withTimezone: true }).notNull(),
  termineA: timestamp("termine_a", { withTimezone: true }),
  nbNouvelles: integer("nb_nouvelles").notNull().default(0),
  nbModifiees: integer("nb_modifiees").notNull().default(0),
  nbDisparues: integer("nb_disparues").notNull().default(0),
  statut: ingestionStatut("statut").notNull().default("en_cours"),
});

// APPEND-ONLY : aucun UPDATE ni DELETE au niveau applicatif. C'est l'actif
// principal du projet — l'historique que le fichier officiel ne conserve pas.
export const ficheSnapshot = pgTable(
  "fiche_snapshot",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    ficheId: integer("fiche_id")
      .notNull()
      .references(() => fiche.id),
    // Numéro de version déclaré par la source : informationnel seulement,
    // jamais utilisé comme signal de fiabilité (rien ne garantit qu'il soit
    // incrémenté pour une simple coquille — voir contenuHash).
    numeroVersion: integer("numero_version").notNull(),
    contenuHash: char("contenu_hash", { length: 64 }).notNull(),
    payload: jsonb("payload").notNull(),
    observeA: timestamp("observe_a", { withTimezone: true }).notNull().defaultNow(),
    ingestionRunId: integer("ingestion_run_id")
      .notNull()
      .references(() => ingestionRun.id),
  },
  (table) => [index("fiche_snapshot_fiche_id_observe_a_idx").on(table.ficheId, table.observeA)],
);
