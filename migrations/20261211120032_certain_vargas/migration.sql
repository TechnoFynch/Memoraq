ALTER TABLE "documents" ADD COLUMN "content_hash" varchar(64) NOT NULL;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "user_id_content_hash" UNIQUE("user_id","content_hash");