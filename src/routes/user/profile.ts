import { type Env, Hono } from "hono";
import { z } from "zod";
import { db } from "../../lib/prismaFunction";
import { authMiddleware } from "../../middleware/auth.middleware";
import type { ContextVariables, UpdateProfileInput } from "../../types";

const profileRoute = new Hono<{ Bindings: Env; Variables: ContextVariables }>();

/**
 * Update Profile Schema
 */
const updateProfileSchema = z.object({
	name: z
		.string()
		.min(2, { message: "Name must be at least 2 characters long" })
		.max(100, { message: "Name must not exceed 100 characters" })
		.trim()
		.optional(),
	avatar: z
		.url({ message: "Invalid avatar URL" })
		.optional()
		.or(z.literal(""))
		.nullable(),
});

/**
 * Get Current User Profile Route
 * GET /profile/me
 * Returns the authenticated user's profile
 */
profileRoute.get("/me", authMiddleware, async (c) => {
	try {
		const user = c.get("user");

		return c.json(
			{
				success: true,
				data: {
					user,
				},
			},
			200,
		);
	} catch (error) {
		console.error("Get profile error:", error);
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

/**
 * Update User Profile Route
 * PATCH /profile/me
 * Updates the authenticated user's profile
 */
profileRoute.patch("/me", authMiddleware, async (c) => {
	try {
		const user = c.get("user");
		const body = await c.req.json();

		// Validate input
		const validationResult = updateProfileSchema.safeParse(body);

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

		const { name, avatar }: UpdateProfileInput = validationResult.data;
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);

		// Build update data
		const updateData: { name?: string; avatar?: string | null } = {};
		if (name !== undefined) updateData.name = name;
		if (avatar !== undefined) updateData.avatar = avatar || null;

		// Update user
		const updatedUser = await prisma.user.update({
			where: { id: user.id },
			data: updateData,
			select: {
				id: true,
				email: true,
				name: true,
				role: true,
				avatar: true,
				updatedAt: true,
			},
		});

		return c.json(
			{
				success: true,
				message: "Profile updated successfully",
				data: {
					user: updatedUser,
				},
			},
			200,
		);
	} catch (error) {
		console.error("Update profile error:", error);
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

/**
 * Delete User Account Route
 * DELETE /profile/me
 * Deletes the authenticated user's account and all sessions
 */
profileRoute.delete("/me", authMiddleware, async (c) => {
	try {
		const user = c.get("user");
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);

		// Delete user (sessions will be cascade deleted)
		await prisma.user.delete({
			where: { id: user.id },
		});

		return c.json(
			{
				success: true,
				message: "Account deleted successfully",
			},
			200,
		);
	} catch (error) {
		console.error("Delete account error:", error);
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

export default profileRoute;
