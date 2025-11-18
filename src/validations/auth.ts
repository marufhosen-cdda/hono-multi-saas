import { z } from "zod";

/**
 * Signup validation schema
 */
export const signupSchema = z.object({
	email: z
		.string({
			message: "Email is required",
		})
		.email({ message: "Invalid email format" })
		.toLowerCase()
		.trim(),
	name: z
		.string({
			message: "Name is required",
		})
		.min(2, { message: "Name must be at least 2 characters long" })
		.max(100, { message: "Name must not exceed 100 characters" })
		.trim(),
	password: z
		.string({
			message: "Password is required",
		})
		.min(6, { message: "Password must be at least 6 characters long" })
		.max(100, { message: "Password must not exceed 100 characters" }),
	avatar: z
		.string()
		.url({ message: "Invalid avatar URL" })
		.optional()
		.or(z.literal("")),
});

/**
 * Login validation schema
 */
export const loginSchema = z.object({
	email: z
		.string({
			message: "Email is required",
		})
		.email({ message: "Invalid email format" })
		.toLowerCase()
		.trim(),
	password: z
		.string({
			message: "Password is required",
		})
		.min(1, { message: "Password is required" }),
});

export const refreshTokenSchema = z.object({
	refreshToken: z
		.string({
			message: "Refresh token is required",
		})
		.min(1, { message: "Refresh token is required" }),
});

// Type exports for TypeScript
export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
