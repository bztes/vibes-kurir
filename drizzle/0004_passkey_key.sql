-- the WebAuthn credential id moves out of the json into its own column
ALTER TABLE "credential" ADD COLUMN "key" text;--> statement-breakpoint
UPDATE "credential" SET "key" = "data"->>'credentialId', "data" = "data" - 'credentialId';--> statement-breakpoint
ALTER TABLE "credential" ALTER COLUMN "key" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "credential_key_idx" ON "credential" USING btree ("key");
