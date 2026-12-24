import z from 'zod';

export const RegisterUserSchema = z
  .object({
    name: z.string().trim().min(3),
    email: z.email(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be 72 characters or fewer')
      .regex(/\d/, 'Password must contain at least one number'),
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
  rememberMe: z.boolean().optional(),
});

export const EmailOnlySchema = z.object({ email: z.email() });

export const TokenOnlySchema = z.object({ token: z.string().min(32) });

export const ResetPasswordSchema = z
  .object({
    token: z.string().min(32),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be 72 characters or fewer')
      .regex(/\d/, 'Password must contain at least one number'),
    confirmPassword: z.string().min(1),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type LoginUserPayload = z.infer<typeof LoginUserSchema>;

export type LoggedInUser = {
  id: string;
  email: string;
};

export const UpdateProfileSchema = z.object({ name: z.string().trim().min(3).max(120) });
