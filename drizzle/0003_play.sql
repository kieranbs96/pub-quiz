CREATE TABLE "answers" (
	"game_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"round" integer NOT NULL,
	"position" integer NOT NULL,
	"value" jsonb,
	"seq" bigint NOT NULL,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "answers_game_id_team_id_round_position_pk" PRIMARY KEY("game_id","team_id","round","position")
);
--> statement-breakpoint
CREATE TABLE "entrants" (
	"game_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_round" integer,
	CONSTRAINT "entrants_game_id_team_id_pk" PRIMARY KEY("game_id","team_id")
);
--> statement-breakpoint
CREATE TABLE "game_items" (
	"game_id" uuid NOT NULL,
	"round" integer NOT NULL,
	"position" integer NOT NULL,
	"question_id" text NOT NULL,
	"payload" jsonb NOT NULL,
	CONSTRAINT "game_items_game_id_round_position_pk" PRIMARY KEY("game_id","round","position"),
	CONSTRAINT "game_question_once" UNIQUE("game_id","question_id")
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"settings" jsonb NOT NULL,
	"counts" jsonb NOT NULL,
	"status" text DEFAULT 'playing' NOT NULL,
	"round" integer DEFAULT 0 NOT NULL,
	"stage" text DEFAULT 'intro' NOT NULL,
	"visible" integer DEFAULT 0 NOT NULL,
	"countdown_ends_at" timestamp with time zone,
	"lock_at" timestamp with time zone,
	"paused_at" timestamp with time zone,
	"paused_remaining_ms" integer,
	"pause_reason" text,
	"version" integer DEFAULT 1 NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "game_sequence" UNIQUE("room_id","sequence"),
	CONSTRAINT "game_status" CHECK ("games"."status" in ('playing', 'finished')),
	CONSTRAINT "game_stage" CHECK ("games"."stage" in ('intro', 'answering', 'finalising', 'locked')),
	CONSTRAINT "game_pause" CHECK ("games"."pause_reason" is null or "games"."pause_reason" in ('host', 'manual'))
);
--> statement-breakpoint
ALTER TABLE "memberships" DROP CONSTRAINT "membership_status";--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "live" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "answers" ADD CONSTRAINT "answer_entrant" FOREIGN KEY ("game_id","team_id") REFERENCES "public"."entrants"("game_id","team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "answers" ADD CONSTRAINT "answer_item" FOREIGN KEY ("game_id","round","position") REFERENCES "public"."game_items"("game_id","round","position") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entrants" ADD CONSTRAINT "entrants_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entrants" ADD CONSTRAINT "entrants_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_items" ADD CONSTRAINT "game_items_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "answer_round" ON "answers" USING btree ("game_id","round");--> statement-breakpoint
CREATE UNIQUE INDEX "one_live_game" ON "games" USING btree ("room_id") WHERE "games"."status" = 'playing';--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "membership_status" CHECK ("memberships"."status" in ('active', 'pending', 'removed'));