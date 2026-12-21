CREATE TABLE "code_leases" (
	"code" text PRIMARY KEY NOT NULL,
	"room_id" uuid NOT NULL,
	"reusable_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"team_id" uuid,
	"role" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reacted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membership_per_session" UNIQUE("room_id","session_id"),
	CONSTRAINT "membership_role" CHECK ("memberships"."role" in ('host', 'player', 'display')),
	CONSTRAINT "membership_status" CHECK ("memberships"."status" in ('active', 'removed'))
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"invite_digest" text NOT NULL,
	"host_role" text NOT NULL,
	"pool" text NOT NULL,
	"plan" jsonb NOT NULL,
	"entry" text DEFAULT 'open' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "rooms_invite_digest_unique" UNIQUE("invite_digest"),
	CONSTRAINT "room_code_digits" CHECK ("rooms"."code" ~ '^[0-9]{6}$'),
	CONSTRAINT "room_host_role" CHECK ("rooms"."host_role" in ('playing', 'quizmaster')),
	CONSTRAINT "room_pool" CHECK ("rooms"."pool" in ('draft', 'verified')),
	CONSTRAINT "room_entry" CHECK ("rooms"."entry" in ('open', 'locked'))
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"emoji" text NOT NULL,
	"colour" text NOT NULL,
	"ready" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_name_per_room" UNIQUE("room_id","name_key")
);
--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_session_id_guest_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."guest_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lease_release" ON "code_leases" USING btree ("reusable_at");--> statement-breakpoint
CREATE UNIQUE INDEX "one_controller_per_team" ON "memberships" USING btree ("team_id") WHERE "memberships"."status" = 'active' and "memberships"."team_id" is not null;--> statement-breakpoint
CREATE INDEX "membership_session" ON "memberships" USING btree ("session_id","created_at");--> statement-breakpoint
CREATE INDEX "room_activity" ON "rooms" USING btree ("last_activity_at");--> statement-breakpoint
CREATE INDEX "room_code" ON "rooms" USING btree ("code");