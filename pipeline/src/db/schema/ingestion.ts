import { desc } from "drizzle-orm";
import {
  bigserial,
  char,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { fiche } from "./fiche.ts";

export const ingestionStatut = pgEnum("ingestion_statut", ["en_cours", "succes", "echec"]);

export const ingestionRun = pgTable("ingestion_run", {
  id: serial("id").primaryKey(),
  demarreA: timestamp("demarre_a", { withTimezone: true }).notNull(),
  termineA: timestamp("termine_a", { withTimezone: true }),
  nbNouvelles: integer("nb_nouvelles").notNull().default(0),
  nbModifiees: integer("nb_modifiees").notNull().default(0),
  nbDisparues: integer("nb_disparues").notNull().default(0),
  // Une fiche réapparue est un événement au même titre qu'une disparition.
  nbReapparues: integer("nb_reapparues").notNull().default(0),
  // Fiches écartées (validation ou insertion) sans interrompre le run.
  nbErreurs: integer("nb_erreurs").notNull().default(0),
  // Fiches inchangées mais redérivées (règles ou alias modifiés depuis).
  nbRederivees: integer("nb_rederivees").notNull().default(0),
  // Rappels passés à « clos » parce que leur date de fin est échue.
  nbCloses: integer("nb_closes").notNull().default(0),
  statut: ingestionStatut("statut").notNull().default("en_cours"),
  // Cause de l'échec : sans ça, un run en erreur n'est pas diagnosticable.
  erreur: text("erreur"),
  // Dérive de schéma agrégée sur le run (et non journalisée par fiche).
  champsInconnus: text("champs_inconnus").array(),
  champsDisparus: text("champs_disparus").array(),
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
  // Ordonner par `id` (bigserial, strictement monotone) et non par `observe_a` :
  // ce dernier vaut now(), c'est-à-dire l'horodatage de début de transaction,
  // que deux snapshots peuvent partager — l'ordre deviendrait indéterminé sur
  // la table qui constitue l'actif principal du projet.
  (table) => [index("fiche_snapshot_fiche_id_id_idx").on(table.ficheId, desc(table.id))],
);
