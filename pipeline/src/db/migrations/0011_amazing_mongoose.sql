CREATE TABLE "magasin" (
	"osm_id" varchar(32) PRIMARY KEY NOT NULL,
	"enseigne_id" integer NOT NULL,
	"nom" varchar(255),
	"commune_code" varchar(5),
	"departement_code" varchar(3),
	"longitude" double precision NOT NULL,
	"latitude" double precision NOT NULL
);
--> statement-breakpoint
ALTER TABLE "magasin" ADD CONSTRAINT "magasin_enseigne_id_enseigne_id_fk" FOREIGN KEY ("enseigne_id") REFERENCES "public"."enseigne"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "magasin_enseigne_idx" ON "magasin" USING btree ("enseigne_id");--> statement-breakpoint
CREATE INDEX "magasin_departement_idx" ON "magasin" USING btree ("departement_code");