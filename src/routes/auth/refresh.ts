import { type Env, Hono } from "hono";
import { db } from "../../lib/prismaFunction";
import {
	ACCESS_TOKEN_EXPIRY,
	calculateExpiryDate,
	generateAccessToken,
	generateRefreshToken,
	REFRESH_TOKEN_EXPIRY,
	verifyRefreshToken,
} from "../../utils/jwt";
import {
	type RefreshTokenInput,
	refreshTokenSchema,
} from "../../validations/auth";

const refreshRoute = new Hono<{ Bindings: Env }>();

/**
 * Token Refresh Route
 * POST /auth/refresh
 * Generates new access and refresh tokens using a valid refresh token
 */
refreshRoute.post("/refresh", async (c) => {
	try {
		const body = await c.req.json();
		const validationResult = refreshTokenSchema.safeParse(body);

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

		const { refreshToken }: RefreshTokenInput = validationResult.data;
		const jwtSecret = (c.env as { JWT_SECRET: string }).JWT_SECRET;
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);

		// Verify refresh token
		let payload: any;
		try {
			payload = await verifyRefreshToken(refreshToken, jwtSecret);
		} catch (error) {
			return c.json(
				{
					success: false,
					message:
						error instanceof Error ? error.message : "Invalid refresh token",
				},
				401,
			);
		}

		// Find the session with this refresh token
		const session = await prisma.session.findFirst({
			where: {
				id: payload.sessionId,
				userId: payload.userId,
				refreshToken: refreshToken,
				isRevoked: false,
			},
			include: {
				user: {
					select: {
						id: true,
						email: true,
						name: true,
						role: true,
						avatar: true,
					},
				},
			},
		});

		if (!session) {
			return c.json(
				{
					success: false,
					message: "Session not found or has been revoked",
				},
				401,
			);
		}

		// Check if refresh token has expired
		if (session.refreshTokenExpiresAt < new Date()) {
			// Revoke the session
			await prisma.session.update({
				where: { id: session.id },
				data: { isRevoked: true },
			});

			return c.json(
				{
					success: false,
					message: "Refresh token has expired",
				},
				401,
			);
		}

		// Generate new tokens
		const newAccessToken = await generateAccessToken(
			{
				userId: session.user.id,
				email: session.user.email,
				role: session.user.role,
			},
			jwtSecret,
		);

		const newRefreshToken = await generateRefreshToken(
			{
				userId: session.user.id,
				sessionId: session.id,
			},
			jwtSecret,
		);

		const newAccessTokenExpiresAt = calculateExpiryDate(ACCESS_TOKEN_EXPIRY);
		const newRefreshTokenExpiresAt = calculateExpiryDate(REFRESH_TOKEN_EXPIRY);

		// Update session with new tokens (token rotation)
		await prisma.session.update({
			where: { id: session.id },
			data: {
				accessToken: newAccessToken,
				refreshToken: newRefreshToken,
				accessTokenExpiresAt: newAccessTokenExpiresAt,
				refreshTokenExpiresAt: newRefreshTokenExpiresAt,
				updatedAt: new Date(),
			},
		});

		return c.json(
			{
				success: true,
				message: "Tokens refreshed successfully",
				data: {
					user: session.user,
					tokens: {
						accessToken: newAccessToken,
						refreshToken: newRefreshToken,
						accessTokenExpiresAt: newAccessTokenExpiresAt,
						refreshTokenExpiresAt: newRefreshTokenExpiresAt,
					},
				},
			},
			200,
		);
	} catch (error) {
		console.error("Refresh token error:", error);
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

export default refreshRoute;
