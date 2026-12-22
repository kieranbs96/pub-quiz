CREATE TABLE "tiebreak_guesses" (
	"game_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"team_id" uuid NOT NULL,
	"value" double precision NOT NULL,
	CONSTRAINT "tiebreak_guesses_game_id_number_team_id_pk" PRIMARY KEY("game_id","number","team_id")
);
--> statement-breakpoint
CREATE TABLE "tiebreaks" (
	"game_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"question" jsonb NOT NULL,
	"contenders" jsonb NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"extensions" integer DEFAULT 0 NOT NULL,
	"outcome" text,
	CONSTRAINT "tiebreaks_game_id_number_pk" PRIMARY KEY("game_id","number")
);
--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "finale" text;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "ceremony_step" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "winners" jsonb;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "shared" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tiebreak_guesses" ADD CONSTRAINT "guess_tiebreak" FOREIGN KEY ("game_id","number") REFERENCES "public"."tiebreaks"("game_id","number") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tiebreaks" ADD CONSTRAINT "tiebreaks_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "game_finale" CHECK ("games"."finale" is null or "games"."finale" in ('tiebreak', 'ceremony', 'done'));