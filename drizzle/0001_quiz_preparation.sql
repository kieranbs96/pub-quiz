CREATE TABLE "active_questions" (
	"id" text PRIMARY KEY NOT NULL,
	"revision" text NOT NULL,
	"status" text NOT NULL,
	CONSTRAINT "active_question_status" CHECK ("active_questions"."status" in ('draft', 'verified'))
);
--> statement-breakpoint
CREATE TABLE "question_revisions" (
	"id" text NOT NULL,
	"revision" text NOT NULL,
	"payload" jsonb NOT NULL,
	CONSTRAINT "question_revisions_id_revision_pk" PRIMARY KEY("id","revision"),
	CONSTRAINT "question_payload_id" CHECK ("question_revisions"."payload"->>'id' is not distinct from "question_revisions"."id")
);
--> statement-breakpoint
CREATE TABLE "quiz_preparations" (
	"owner" uuid PRIMARY KEY NOT NULL,
	"version" uuid DEFAULT gen_random_uuid() NOT NULL,
	"snapshot" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "active_questions" ADD CONSTRAINT "active_question_revision_fk" FOREIGN KEY ("id","revision") REFERENCES "public"."question_revisions"("id","revision") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_preparations" ADD CONSTRAINT "quiz_preparations_owner_guest_sessions_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."guest_sessions"("id") ON DELETE cascade ON UPDATE no action;