import { type Env, Hono } from "hono";
import { db } from "../../lib/prismaFunction";
import { hashPassword } from "../../utils/password";
import { type SignupInput, signupSchema } from "../../validations/auth";

const signupRoute = new Hono<{ Bindings: Env }>();

/**
 * Signup route
 * POST /auth/signup
 */
signupRoute.post("/signup", async (c) => {
	try {
		// Parse request body
		const body = await c.req.json();

		// Validate input with Zod
		const validationResult = signupSchema.safeParse(body);

		if (!validationResult.success) {
			return c.json(
				{
					success: false,
					message: "Validation failed",
					errors: validationResult.error.flatten().fieldErrors,
				},
				400,
			);
		}

		const { email, name, password, avatar }: SignupInput =
			validationResult.data;

		// Get Prisma client
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);

		// Check if user already exists
		const existingUser = await prisma.user.findUnique({
			where: { email },
		});

		if (existingUser) {
			return c.json(
				{
					success: false,
					message: "User with this email already exists",
				},
				409,
			);
		}

		// Hash password
		const hashedPassword = await hashPassword(password);

		// Create new user
		const newUser = await prisma.user.create({
			data: {
				email,
				name,
				password: hashedPassword,
				avatar,
				role: "USER",
			},
			select: {
				id: true,
				email: true,
				name: true,
				role: true,
				avatar: true,
				createdAt: true,
				updatedAt: true,
			},
		});

		return c.json(
			{
				success: true,
				message: "User created successfully",
				user: newUser,
			},
			201,
		);
	} catch (error) {
		console.error("Signup error:", error);
		return c.json(
			{
				success: false,
				message: "Internal server error",
				error: error instanceof Error ? error.message : String(error),
			},
			500,
		);
	}
});

export default signupRoute;
