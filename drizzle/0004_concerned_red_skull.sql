CREATE TABLE "post_email_sends" (
	"slug" text NOT NULL,
	"user_id" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "post_email_sends_slug_user_id_pk" PRIMARY KEY("slug","user_id")
);
--> statement-breakpoint
ALTER TABLE "post_email_sends" ADD CONSTRAINT "post_email_sends_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;