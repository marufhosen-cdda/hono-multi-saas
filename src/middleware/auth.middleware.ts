import type { Context, Next } from "hono";
import { db } from "../lib/prismaFunction";
import type { ContextVariables, Env } from "../types";
import { extractBearerToken, verifyAccessToken } from "../utils/jwt";

/**
 * Authentication Middleware
 * Verifies JWT access token and attaches user to context
 */
export async function authMiddleware(
	c: Context<{ Bindings: Env; Variables: ContextVariables }>,
	next: Next,
) {
	try {
		const authHeader = c.req.header("Authorization") as string;
		const token = extractBearerToken(authHeader);

		if (!token) {
			return c.json(
				{
					success: false,
					message: "Unauthorized - No token provided",
				},
				401,
			);
		}

		const jwtSecret = (c.env as { JWT_SECRET: string }).JWT_SECRET;
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);

		// Verify the token
		let payload: any;
		try {
			payload = await verifyAccessToken(token, jwtSecret);
		} catch (error) {
			return c.json(
				{
					success: false,
					message:
						error instanceof Error ? error.message : "Invalid access token",
				},
				401,
			);
		}

		// Check if session exists and is not revoked
		const session = await prisma.session.findFirst({
			where: {
				accessToken: token,
				userId: payload.userId,
				isRevoked: false,
			},
			select: {
				id: true,
				accessTokenExpiresAt: true,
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

		// Check if token has expired (additional check)
		if (session.accessTokenExpiresAt < new Date()) {
			return c.json(
				{
					success: false,
					message: "Access token has expired",
				},
				401,
			);
		}

		// Fetch user details
		const user = await prisma.user.findUnique({
			where: { id: payload.userId },
			select: {
				id: true,
				email: true,
				name: true,
				role: true,
				avatar: true,
			},
		});

		if (!user) {
			return c.json(
				{
					success: false,
					message: "User not found",
				},
				401,
			);
		}

		// Attach user and session to context
		c.set("user", user);
		c.set("sessionId", session.id);

		await next();
	} catch (error) {
		console.error("Auth middleware error:", error);
		return c.json(
			{
				success: false,
				message: "Authentication failed",
				error: error instanceof Error ? error.message : String(error),
			},
			500,
		);
	}
}

/**
 * Optional Authentication Middleware
 * Tries to authenticate but doesn't block if token is missing
 */
export async function optionalAuthMiddleware(
	c: Context<{ Bindings: Env; Variables: ContextVariables }>,
	next: Next,
) {
	try {
		const authHeader = c.req.header("Authorization") as string;
		const token = extractBearerToken(authHeader);

		if (!token) {
			await next();
			return;
		}

		const jwtSecret = (c.env as { JWT_SECRET: string }).JWT_SECRET;
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);

		try {
			const payload = await verifyAccessToken(token, jwtSecret);

			const session = await prisma.session.findFirst({
				where: {
					accessToken: token,
					userId: payload.userId,
					isRevoked: false,
					accessTokenExpiresAt: {
						gt: new Date(),
					},
				},
				select: {
					id: true,
				},
			});

			if (session) {
				const user = await prisma.user.findUnique({
					where: { id: payload.userId },
					select: {
						id: true,
						email: true,
						name: true,
						role: true,
						avatar: true,
					},
				});

				if (user) {
					c.set("user", user);
					c.set("sessionId", session.id);
				}
			}
		} catch (error) {
			// Token is invalid but we don't block the request
			console.log("Optional auth failed:", error);
		}

		await next();
	} catch (error) {
		console.error("Optional auth middleware error:", error);
		await next();
	}
}

/**
 * Role-based Authorization Middleware
 * Requires specific roles to access routes
 */
export function requireRole(...allowedRoles: string[]) {
	return async (
		c: Context<{ Bindings: Env; Variables: ContextVariables }>,
		next: Next,
	) => {
		const user = c.get("user");

		if (!user) {
			return c.json(
				{
					success: false,
					message: "Unauthorized - Authentication required",
				},
				401,
			);
		}

		if (!allowedRoles.includes(user.role)) {
			return c.json(
				{
					success: false,
					message: "Forbidden - Insufficient permissions",
				},
				403,
			);
		}

		await next();
	};
}
