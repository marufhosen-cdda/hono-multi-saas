import { type Env, Hono } from "hono";
import { db } from "../../lib/prismaFunction";
import { authMiddleware } from "../../middleware/auth.middleware";
import type { ContextVariables } from "../../types";

const sessionRoute = new Hono<{ Bindings: Env; Variables: ContextVariables }>();

/**
 * Logout Route
 * POST /auth/logout
 * Revokes the current session
 */
sessionRoute.post("/logout", authMiddleware, async (c) => {
	try {
		const sessionId = c.get("sessionId");
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);

		// Revoke the current session
		await prisma.session.update({
			where: { id: sessionId },
			data: {
				isRevoked: true,
				updatedAt: new Date(),
			},
		});

		return c.json(
			{
				success: true,
				message: "Logged out successfully",
			},
			200,
		);
	} catch (error) {
		console.error("Logout error:", error);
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
 * Logout All Devices Route
 * POST /auth/logout-all
 * Revokes all sessions for the current user
 */
sessionRoute.post("/logout-all", authMiddleware, async (c) => {
	try {
		const user = c.get("user");
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);

		// Revoke all sessions for this user
		const result = await prisma.session.updateMany({
			where: {
				userId: user.id,
				isRevoked: false,
			},
			data: {
				isRevoked: true,
				updatedAt: new Date(),
			},
		});

		return c.json(
			{
				success: true,
				message: "Logged out from all devices successfully",
				data: {
					revokedSessions: result.count,
				},
			},
			200,
		);
	} catch (error) {
		console.error("Logout all error:", error);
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
 * Get All Sessions Route
 * GET /auth/sessions
 * Returns all active sessions for the current user
 */
sessionRoute.get("/sessions", authMiddleware, async (c) => {
	try {
		const user = c.get("user");
		const currentSessionId = c.get("sessionId");
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);

		const sessions = await prisma.session.findMany({
			where: {
				userId: user.id,
				isRevoked: false,
			},
			select: {
				id: true,
				ipAddress: true,
				userAgent: true,
				createdAt: true,
				accessTokenExpiresAt: true,
				refreshTokenExpiresAt: true,
			},
			orderBy: {
				createdAt: "desc",
			},
		});

		// Mark current session
		const sessionsWithCurrent = sessions.map((session) => ({
			...session,
			isCurrent: session.id === currentSessionId,
		}));

		return c.json(
			{
				success: true,
				data: {
					sessions: sessionsWithCurrent,
					total: sessionsWithCurrent.length,
				},
			},
			200,
		);
	} catch (error) {
		console.error("Get sessions error:", error);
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
 * Revoke Specific Session Route
 * DELETE /auth/sessions/:sessionId
 * Revokes a specific session by ID
 */
sessionRoute.delete("/sessions/:sessionId", authMiddleware, async (c) => {
	try {
		const user = c.get("user");
		const sessionIdToRevoke = c.req.param("sessionId");
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);

		// Find the session
		const session = await prisma.session.findFirst({
			where: {
				id: sessionIdToRevoke,
				userId: user.id,
			},
		});

		if (!session) {
			return c.json(
				{
					success: false,
					message: "Session not found",
				},
				404,
			);
		}

		if (session.isRevoked) {
			return c.json(
				{
					success: false,
					message: "Session is already revoked",
				},
				400,
			);
		}

		// Revoke the session
		await prisma.session.update({
			where: { id: sessionIdToRevoke },
			data: {
				isRevoked: true,
				updatedAt: new Date(),
			},
		});

		return c.json(
			{
				success: true,
				message: "Session revoked successfully",
			},
			200,
		);
	} catch (error) {
		console.error("Revoke session error:", error);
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
 * Clean Expired Sessions Route
 * POST /auth/sessions/cleanup
 * Removes expired and revoked sessions (admin only or user's own)
 */
sessionRoute.post("/sessions/cleanup", authMiddleware, async (c) => {
	try {
		const user = c.get("user");
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);

		// Delete expired or revoked sessions for this user
		const result = await prisma.session.deleteMany({
			where: {
				userId: user.id,
				OR: [
					{ isRevoked: true },
					{ refreshTokenExpiresAt: { lt: new Date() } },
				],
			},
		});

		return c.json(
			{
				success: true,
				message: "Expired sessions cleaned up successfully",
				data: {
					deletedSessions: result.count,
				},
			},
			200,
		);
	} catch (error) {
		console.error("Cleanup sessions error:", error);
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

export default sessionRoute;
