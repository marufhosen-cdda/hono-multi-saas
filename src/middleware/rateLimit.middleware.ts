import type { Context, Next } from "hono";
import type { Env } from "../types";
import { extractIpAddress, RATE_LIMITS, rateLimiter } from "../utils/security";

/**
 * Rate Limiting Middleware Factory
 * Creates a middleware with custom rate limit configuration
 */
export function createRateLimiter(
	limit: number,
	windowMs: number,
	keyGenerator?: (c: Context) => string,
) {
	return async (c: Context<{ Bindings: Env }>, next: Next) => {
		try {
			// Generate rate limit key (default: IP address)
			const key =
				keyGenerator?.(c) ||
				extractIpAddress(c.req.raw.headers) ||
				"unknown-ip";

			// Check rate limit
			const isLimited = rateLimiter.isRateLimited(key, limit, windowMs);

			if (isLimited) {
				const remaining = rateLimiter.getRemainingAttempts(key, limit);
				const resetTime = rateLimiter.getResetTime(key);

				return c.json(
					{
						success: false,
						message: "Too many requests. Please try again later.",
						data: {
							limit,
							remaining,
							resetIn: resetTime,
						},
					},
					429,
				);
			}

			// Add rate limit headers
			const remaining = rateLimiter.getRemainingAttempts(key, limit);
			const resetTime = rateLimiter.getResetTime(key);

			c.header("X-RateLimit-Limit", limit.toString());
			c.header("X-RateLimit-Remaining", remaining.toString());
			c.header("X-RateLimit-Reset", resetTime.toString());

			await next();
		} catch (error) {
			console.error("Rate limiter error:", error);
			// Don't block request if rate limiter fails
			await next();
		}
	};
}

/**
 * Predefined rate limiters for common use cases
 */

/**
 * Auth Rate Limiter
 * For login, signup, and password reset endpoints
 * 5 attempts per 15 minutes per IP
 */
export const authRateLimiter = createRateLimiter(
	RATE_LIMITS.AUTH.limit,
	RATE_LIMITS.AUTH.windowMs,
);

/**
 * Refresh Token Rate Limiter
 * For token refresh endpoint
 * 10 attempts per 15 minutes per IP
 */
export const refreshRateLimiter = createRateLimiter(
	RATE_LIMITS.REFRESH.limit,
	RATE_LIMITS.REFRESH.windowMs,
);

/**
 * API Rate Limiter
 * For general API endpoints
 * 100 requests per 15 minutes per IP
 */
export const apiRateLimiter = createRateLimiter(
	RATE_LIMITS.API.limit,
	RATE_LIMITS.API.windowMs,
);

/**
 * Strict Rate Limiter
 * For sensitive operations (account deletion, etc.)
 * 3 attempts per hour per IP
 */
export const strictRateLimiter = createRateLimiter(
	RATE_LIMITS.STRICT.limit,
	RATE_LIMITS.STRICT.windowMs,
);

/**
 * User-based Rate Limiter
 * Rate limit per authenticated user instead of IP
 */
export function createUserRateLimiter(limit: number, windowMs: number) {
	return createRateLimiter(limit, windowMs, (c: Context) => {
		const user = c.get("user");
		return user
			? `user-${user.id}`
			: extractIpAddress(c.req.raw.headers) || "unknown-ip";
	});
}

/**
 * Combined Rate Limiter
 * Apply multiple rate limiters (e.g., per-IP and per-user)
 */
export function combineRateLimiters(
	...limiters: Array<(c: Context, next: Next) => Promise<Response | void>>
) {
	return async (c: Context, next: Next) => {
		for (const limiter of limiters) {
			const result = await limiter(c, async () => {});
			if (result) {
				return result; // Return rate limit response
			}
		}
		await next();
	};
}

/**
 * Endpoint-specific rate limiter
 * Different limits for different endpoints
 */
export const endpointRateLimiter = (endpoint: string) => {
	const limits: Record<string, { limit: number; windowMs: number }> = {
		"/auth/signin": RATE_LIMITS.AUTH,
		"/auth/signup": RATE_LIMITS.AUTH,
		"/auth/refresh": RATE_LIMITS.REFRESH,
		"/auth/logout": RATE_LIMITS.API,
		"/auth/logout-all": RATE_LIMITS.STRICT,
		"/profile/me": RATE_LIMITS.API,
	};

	const config = limits[endpoint] || RATE_LIMITS.API;
	return createRateLimiter(config.limit, config.windowMs);
};
