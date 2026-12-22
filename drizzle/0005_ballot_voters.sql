CREATE TABLE "ballot_voters" (
	"game_id" uuid NOT NULL,
	"round" integer NOT NULL,
	"position" integer NOT NULL,
	"team_id" uuid NOT NULL,
	CONSTRAINT "ballot_voters_game_id_round_position_team_id_pk" PRIMARY KEY("game_id","round","position","team_id")
);
--> statement-breakpoint
ALTER TABLE "votes" DROP CONSTRAINT "vote_entrant";
--> statement-breakpoint
ALTER TABLE "game_items" ADD COLUMN "ballot_extensions" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ballot_voters" ADD CONSTRAINT "ballot_voter_item" FOREIGN KEY ("game_id","round","position") REFERENCES "public"."game_items"("game_id","round","position") ON DELETE cascade ON UPDATE no action;