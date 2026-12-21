CREATE TABLE "access_windows" (
	"scope" text PRIMARY KEY NOT NULL,
	"started" timestamp with time zone NOT NULL,
	"hits" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guest_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"digest" text NOT NULL,
	"host_grant" text,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "guest_sessions_digest_unique" UNIQUE("digest")
);
--> statement-breakpoint
CREATE INDEX "session_expiry" ON "guest_sessions" USING btree ("expires_at");