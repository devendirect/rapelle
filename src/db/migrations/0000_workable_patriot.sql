CREATE TYPE "public"."fiche_statut" AS ENUM('en_cours', 'close', 'inconnu');--> statement-breakpoint
CREATE TYPE "public"."resolution_date_fin" AS ENUM('champ_structure', 'texte_libre', 'absente');--> statement-breakpoint
CREATE TYPE "public"."enseigne_type" AS ENUM('enseigne', 'generique');--> statement-breakpoint
CREATE TYPE "public"."ingestion_statut" AS ENUM('en_cours', 'succes', 'echec');--> statement-breakpoint
CREATE TYPE "public"."triage_axe" AS ENUM('marque', 'enseigne', 'risque');--> statement-breakpoint
CREATE TABLE "categorie" (
	"id" serial PRIMARY KEY NOT NULL,
	"nom" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	CONSTRAINT "categorie_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "sous_categorie" (
	"id" serial PRIMARY KEY NOT NULL,
	"categorie_id" integer NOT NULL,
	"nom" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	CONSTRAINT "sous_categorie_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "marque" (
	"id" serial PRIMARY KEY NOT NULL,
	"nom" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"nb_fiches" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "marque_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "marque_alias" (
	"valeur_brute" varchar(255) PRIMARY KEY NOT NULL,
	"marque_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fiche" (
	"id" serial PRIMARY KEY NOT NULL,
	"numero_fiche" varchar(32) NOT NULL,
	"source_id" integer NOT NULL,
	"rappel_guid" varchar(64) NOT NULL,
	"statut" "fiche_statut" DEFAULT 'inconnu' NOT NULL,
	"date_publication" timestamp with time zone NOT NULL,
	"date_fin_procedure" date,
	"date_fin_procedure_resolue_de" "resolution_date_fin" DEFAULT 'absente' NOT NULL,
	"nature_juridique_rappel" varchar(255),
	"categorie_id" integer,
	"sous_categorie_id" integer,
	"marque_id" integer,
	"libelle" varchar(1024) NOT NULL,
	"modeles_ou_references" text,
	"motif_rappel" text,
	"conditionnements" text,
	"date_debut_commercialisation" date,
	"date_fin_commercialisation" date,
	"temperature_conservation" text,
	"marque_salubrite" text,
	"informations_complementaires" text,
	"zone_geographique_texte" text,
	"preconisations_sanitaires" text,
	"description_complementaire_risque" text,
	"conduites_a_tenir_par_le_consommateur" text,
	"numero_contact" varchar(64),
	"modalites_de_compensation" text,
	"informations_complementaires_publiques" text,
	"liens_images" text[],
	"lien_liste_produits" text,
	"lien_liste_distributeurs" text,
	"lien_affichette_pdf" text NOT NULL,
	"lien_fiche_rappel" text NOT NULL,
	"presente_dans_source" boolean DEFAULT true NOT NULL,
	"derniere_observation" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fiche_numero_fiche_unique" UNIQUE("numero_fiche"),
	CONSTRAINT "fiche_source_id_unique" UNIQUE("source_id"),
	CONSTRAINT "fiche_rappel_guid_unique" UNIQUE("rappel_guid")
);
--> statement-breakpoint
CREATE TABLE "produit_rappele" (
	"id" serial PRIMARY KEY NOT NULL,
	"fiche_id" integer NOT NULL,
	"gtin_14" char(14),
	"gtin_brut" varchar(32),
	"gtin_valide" boolean NOT NULL,
	"lot" varchar(255),
	"date_limite" date,
	"type_date" varchar(255)
);
--> statement-breakpoint
CREATE TABLE "enseigne" (
	"id" serial PRIMARY KEY NOT NULL,
	"nom" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"type" "enseigne_type" NOT NULL,
	CONSTRAINT "enseigne_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "enseigne_alias" (
	"valeur_brute" varchar(255) PRIMARY KEY NOT NULL,
	"enseigne_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fiche_enseigne" (
	"fiche_id" integer NOT NULL,
	"enseigne_id" integer NOT NULL,
	CONSTRAINT "fiche_enseigne_fiche_id_enseigne_id_pk" PRIMARY KEY("fiche_id","enseigne_id")
);
--> statement-breakpoint
CREATE TABLE "fiche_risque" (
	"fiche_id" integer NOT NULL,
	"risque_id" integer NOT NULL,
	CONSTRAINT "fiche_risque_fiche_id_risque_id_pk" PRIMARY KEY("fiche_id","risque_id")
);
--> statement-breakpoint
CREATE TABLE "risque" (
	"id" serial PRIMARY KEY NOT NULL,
	"libelle" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"famille" varchar(255),
	CONSTRAINT "risque_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "risque_alias" (
	"valeur_brute" varchar(255) PRIMARY KEY NOT NULL,
	"risque_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fiche_snapshot" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"fiche_id" integer NOT NULL,
	"numero_version" integer NOT NULL,
	"contenu_hash" char(64) NOT NULL,
	"payload" jsonb NOT NULL,
	"observe_a" timestamp with time zone DEFAULT now() NOT NULL,
	"ingestion_run_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ingestion_run" (
	"id" serial PRIMARY KEY NOT NULL,
	"demarre_a" timestamp with time zone NOT NULL,
	"termine_a" timestamp with time zone,
	"nb_nouvelles" integer DEFAULT 0 NOT NULL,
	"nb_modifiees" integer DEFAULT 0 NOT NULL,
	"nb_disparues" integer DEFAULT 0 NOT NULL,
	"statut" "ingestion_statut" DEFAULT 'en_cours' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "triage" (
	"valeur_brute" varchar(255) NOT NULL,
	"type_axe" "triage_axe" NOT NULL,
	"nb_occurrences" integer DEFAULT 1 NOT NULL,
	"vu_a" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "triage_valeur_brute_type_axe_pk" PRIMARY KEY("valeur_brute","type_axe")
);
--> statement-breakpoint
ALTER TABLE "sous_categorie" ADD CONSTRAINT "sous_categorie_categorie_id_categorie_id_fk" FOREIGN KEY ("categorie_id") REFERENCES "public"."categorie"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marque_alias" ADD CONSTRAINT "marque_alias_marque_id_marque_id_fk" FOREIGN KEY ("marque_id") REFERENCES "public"."marque"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiche" ADD CONSTRAINT "fiche_categorie_id_categorie_id_fk" FOREIGN KEY ("categorie_id") REFERENCES "public"."categorie"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiche" ADD CONSTRAINT "fiche_sous_categorie_id_sous_categorie_id_fk" FOREIGN KEY ("sous_categorie_id") REFERENCES "public"."sous_categorie"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiche" ADD CONSTRAINT "fiche_marque_id_marque_id_fk" FOREIGN KEY ("marque_id") REFERENCES "public"."marque"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "produit_rappele" ADD CONSTRAINT "produit_rappele_fiche_id_fiche_id_fk" FOREIGN KEY ("fiche_id") REFERENCES "public"."fiche"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enseigne_alias" ADD CONSTRAINT "enseigne_alias_enseigne_id_enseigne_id_fk" FOREIGN KEY ("enseigne_id") REFERENCES "public"."enseigne"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiche_enseigne" ADD CONSTRAINT "fiche_enseigne_fiche_id_fiche_id_fk" FOREIGN KEY ("fiche_id") REFERENCES "public"."fiche"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiche_enseigne" ADD CONSTRAINT "fiche_enseigne_enseigne_id_enseigne_id_fk" FOREIGN KEY ("enseigne_id") REFERENCES "public"."enseigne"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiche_risque" ADD CONSTRAINT "fiche_risque_fiche_id_fiche_id_fk" FOREIGN KEY ("fiche_id") REFERENCES "public"."fiche"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiche_risque" ADD CONSTRAINT "fiche_risque_risque_id_risque_id_fk" FOREIGN KEY ("risque_id") REFERENCES "public"."risque"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risque_alias" ADD CONSTRAINT "risque_alias_risque_id_risque_id_fk" FOREIGN KEY ("risque_id") REFERENCES "public"."risque"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiche_snapshot" ADD CONSTRAINT "fiche_snapshot_fiche_id_fiche_id_fk" FOREIGN KEY ("fiche_id") REFERENCES "public"."fiche"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiche_snapshot" ADD CONSTRAINT "fiche_snapshot_ingestion_run_id_ingestion_run_id_fk" FOREIGN KEY ("ingestion_run_id") REFERENCES "public"."ingestion_run"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fiche_statut_idx" ON "fiche" USING btree ("statut");--> statement-breakpoint
CREATE INDEX "fiche_marque_id_idx" ON "fiche" USING btree ("marque_id");--> statement-breakpoint
CREATE INDEX "fiche_sous_categorie_id_idx" ON "fiche" USING btree ("sous_categorie_id");--> statement-breakpoint
CREATE INDEX "fiche_date_publication_idx" ON "fiche" USING btree ("date_publication");--> statement-breakpoint
CREATE INDEX "fiche_presente_dans_source_idx" ON "fiche" USING btree ("presente_dans_source");--> statement-breakpoint
CREATE INDEX "produit_rappele_gtin_14_idx" ON "produit_rappele" USING btree ("gtin_14");--> statement-breakpoint
CREATE INDEX "produit_rappele_fiche_id_idx" ON "produit_rappele" USING btree ("fiche_id");--> statement-breakpoint
CREATE INDEX "fiche_snapshot_fiche_id_observe_a_idx" ON "fiche_snapshot" USING btree ("fiche_id","observe_a");