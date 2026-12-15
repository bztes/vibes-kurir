CREATE TABLE "login_token" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"next" text DEFAULT '/' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "setting" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
-- unfinished two-factor logins and the old credentials (TOTP, recovery codes) go away
DELETE FROM "session" WHERE "stage" <> 'full';--> statement-breakpoint
DELETE FROM "credential" WHERE "type"::text <> 'passkey';--> statement-breakpoint
ALTER TABLE "credential" ALTER COLUMN "type" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."credential_type";--> statement-breakpoint
CREATE TYPE "public"."credential_type" AS ENUM('passkey');--> statement-breakpoint
ALTER TABLE "credential" ALTER COLUMN "type" SET DATA TYPE "public"."credential_type" USING "type"::"public"."credential_type";--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "login_token" ADD CONSTRAINT "login_token_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "login_token_account_idx" ON "login_token" USING btree ("account_id");--> statement-breakpoint
ALTER TABLE "account" DROP COLUMN "password_hash";--> statement-breakpoint
ALTER TABLE "session" DROP COLUMN "stage";--> statement-breakpoint
ALTER TABLE "session" DROP COLUMN "mfa_failures";--> statement-breakpoint
DROP TYPE "public"."session_stage";