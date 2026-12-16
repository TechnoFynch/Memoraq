import z from 'zod';

export const CreateProjectSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
});

export type CreateProjectPayload = z.infer<typeof CreateProjectSchema>;

export const LinkProjectDocumentsSchema = z.object({
  documentIds: z.array(z.string().uuid()).min(1).max(200),
});

export type LinkProjectDocumentsPayload = z.infer<
  typeof LinkProjectDocumentsSchema
>;
