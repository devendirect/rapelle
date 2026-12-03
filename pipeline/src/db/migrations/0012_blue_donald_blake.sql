ALTER TABLE "commune" ADD COLUMN "codes_postaux" text[];--> statement-breakpoint
CREATE INDEX "commune_codes_postaux_idx" ON "commune" USING gin ("codes_postaux");