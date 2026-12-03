import { desc } from "drizzle-orm";
import { bigint, bigserial, index, integer, pgEnum, pgTable, timestamp } from "drizzle-orm/pg-core";
import { ficheSnapshot, ingestionRun } from "./ingestion.ts";
import { fiche } from "./fiche.ts";

export const typeEvenement = pgEnum("type_evenement", [
  "creation",
  "modification",
  "disparition",
  "reapparition",
]);

// Chronologie des transitions observées sur une fiche. APPEND-ONLY, comme
// fiche_snapshot : aucun UPDATE ni DELETE applicatif.
//
// Complète fiche_snapshot plutôt qu'elle ne le double : un snapshot conserve
// un contenu (2,3 Ko de payload), un événement conserve un *fait* daté et
// pèse quelques dizaines d'octets. Surtout, une disparition n'a pas de
// payload : sans cette table, elle ne laissait aucune trace horodatée et
// seul le dernier épisode était reconstituable depuis `derniere_observation`.
export const evenementFiche = pgTable(
  "evenement_fiche",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    ficheId: integer("fiche_id")
      .notNull()
      .references(() => fiche.id),
    type: typeEvenement("type").notNull(),
    ingestionRunId: integer("ingestion_run_id")
      .notNull()
      .references(() => ingestionRun.id),
    // Renseigné pour creation / modification / reapparition, qui écrivent
    // toutes un snapshot. Nul pour disparition : une absence n'a pas de contenu.
    snapshotId: bigint("snapshot_id", { mode: "number" }).references(() => ficheSnapshot.id),
    survenuA: timestamp("survenu_a", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Flux « qu'est-ce qui a changé depuis T » : l'accès principal d'un
    // réutilisateur, qui évite de retélécharger le fichier source entier.
    index("evenement_fiche_survenu_a_idx").on(desc(table.survenuA)),
    // Chronologie d'une fiche donnée.
    index("evenement_fiche_fiche_id_survenu_a_idx").on(table.ficheId, desc(table.survenuA)),
  ],
);
