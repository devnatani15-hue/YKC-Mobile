import { z } from 'zod';

export const postDraftSchema = z.object({ body: z.string().trim().min(1).max(5000) });
export type PostDraft = z.infer<typeof postDraftSchema>;

export const signupRoles = ['volunteer', 'student', 'community_enthusiast', 'non_profit', 'business_member'] as const;
export type SignupRole = (typeof signupRoles)[number];

export const signupAgeRanges = ['under_18', '19_30', '31_50', 'over_50'] as const;
export type SignupAgeRange = (typeof signupAgeRanges)[number];

export const UNDER_13_SIGNUP_ERROR = 'You must be at least 13 years old to create a Your Kindness Corner account.';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(80),
  nickname: z.string().trim().regex(/^[a-zA-Z0-9_-]{3,30}$/, 'Username must be 3–30 letters, numbers, hyphens or underscores.'),
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  role: z.enum(signupRoles, { errorMap: () => ({ message: 'Choose how you want to join.' }) }),
  mobile: z.string().trim().min(8, 'Mobile number is required.').regex(/^\+?[0-9\s()-]{8,20}$/, 'Enter a valid mobile number.'),
  address: z.string().trim().min(2, 'Enter your city or location.').max(200),
  ageRange: z.union([z.enum(signupAgeRanges), z.literal('')]).optional(),
  confirmAge13Plus: z.boolean().refine(value => value === true, { message: UNDER_13_SIGNUP_ERROR }),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  confirmPassword: z.string().min(8, 'Confirm your new password.'),
}).refine(values => values.password === values.confirmPassword, {
  message: 'Passwords do not match.',
  path: ['confirmPassword'],
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

// Validate again on the server; client validation only improves form feedback.
