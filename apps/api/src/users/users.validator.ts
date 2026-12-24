import z from 'zod';

export const RegisterUserSchema = z
  .object({
    name: z.string().trim().min(3),
    email: z.email(),
    password: z.string().min(1),
    confirmPassword: z.string().min(1),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type RegisterUserPayload = z.infer<typeof RegisterUserSchema>;

export const LoginUserSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export type LoginUserPayload = z.infer<typeof LoginUserSchema>;

export type LoggedInUser = {
  id: string;
  email: string;
};

export const UpdateProfileSchema = z.object({ name: z.string().trim().min(3).max(120) });
