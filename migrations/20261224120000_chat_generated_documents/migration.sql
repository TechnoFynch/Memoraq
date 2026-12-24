ALTER TABLE "conversation_messages" ADD COLUMN "generated_document_id" uuid;
ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_generated_document_id_documents_id_fk" FOREIGN KEY ("generated_document_id") REFERENCES "documents"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
