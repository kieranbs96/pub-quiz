CREATE TABLE "rulings" (
	"game_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"round" integer NOT NULL,
	"position" integer NOT NULL,
	"correct" boolean NOT NULL,
	"by" text NOT NULL,
	CONSTRAINT "rulings_game_id_team_id_round_position_pk" PRIMARY KEY("game_id","team_id","round","position"),
	CONSTRAINT "ruling_by" CHECK ("rulings"."by" in ('host', 'ballot'))
);
--> statement-breakpoint
CREATE TABLE "votes" (
	"game_id" uuid NOT NULL,
	"round" integer NOT NULL,
	"position" integer NOT NULL,
	"voter_team_id" uuid NOT NULL,
	"accept" boolean NOT NULL,
	CONSTRAINT "votes_game_id_round_position_voter_team_id_pk" PRIMARY KEY("game_id","round","position","voter_team_id")
);
--> statement-breakpoint
ALTER TABLE "games" DROP CONSTRAINT "game_stage";--> statement-breakpoint
ALTER TABLE "entrants" ADD COLUMN "joker_round" integer;--> statement-breakpoint
ALTER TABLE "game_items" ADD COLUMN "extra_answers" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "game_items" ADD COLUMN "voided" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "game_items" ADD COLUMN "ballot_closes_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "revealed" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "scored_last" integer;--> statement-breakpoint
UPDATE "games" SET "scored_last" = jsonb_array_length("counts") - 1;--> statement-breakpoint
ALTER TABLE "games" ALTER COLUMN "scored_last" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "discarded" integer;--> statement-breakpoint
ALTER TABLE "rulings" ADD CONSTRAINT "ruling_entrant" FOREIGN KEY ("game_id","team_id") REFERENCES "public"."entrants"("game_id","team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rulings" ADD CONSTRAINT "ruling_item" FOREIGN KEY ("game_id","round","position") REFERENCES "public"."game_items"("game_id","round","position") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "vote_entrant" FOREIGN KEY ("game_id","voter_team_id") REFERENCES "public"."entrants"("game_id","team_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "vote_item" FOREIGN KEY ("game_id","round","position") REFERENCES "public"."game_items"("game_id","round","position") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "game_stage" CHECK ("games"."stage" in ('intro', 'answering', 'finalising', 'locked', 'results'));