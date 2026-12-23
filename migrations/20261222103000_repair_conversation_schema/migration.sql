DO $$ BEGIN
  CREATE TYPE "conversation_message_role" AS ENUM ('user', 'assistant');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"summary" text,
	"message_count" integer DEFAULT 0 NOT NULL,
	"summarized_through_message_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conversations"
	ADD COLUMN IF NOT EXISTS "summary" text,
	ADD COLUMN IF NOT EXISTS "message_count" integer DEFAULT 0 NOT NULL,
	ADD COLUMN IF NOT EXISTS "summarized_through_message_count" integer DEFAULT 0 NOT NULL,
	ADD COLUMN IF NOT EXISTS "created_at" timestamp with time zone DEFAULT now() NOT NULL,
	ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "conversation_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"conversation_id" uuid NOT NULL,
	"role" "conversation_message_role" NOT NULL,
	"content" text NOT NULL,
	"source_chunk_ids" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversations_user_project_idx"
	ON "conversations" ("user_id", "project_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversation_messages_conversation_created_idx"
	ON "conversation_messages" ("conversation_id", "created_at");
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "conversations"
		ADD CONSTRAINT "conversations_user_id_users_id_fkey"
		FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "conversations"
		ADD CONSTRAINT "conversations_project_id_projects_id_fkey"
		FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "conversation_messages"
		ADD CONSTRAINT "conversation_messages_conversation_id_conversations_id_fkey"
		FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE;
EXCEPTION
	WHEN duplicate_object THEN NULL;
END $$;
