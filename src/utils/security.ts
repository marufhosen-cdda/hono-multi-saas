/**
 * Security Utilities
 * Additional security features for the authentication system
 */

/**
 * Rate Limiter using in-memory store (for Cloudflare Workers KV in production)
 * This is a simple implementation - use Cloudflare KV or Durable Objects for production
 */
interface RateLimitEntry {
	count: number;
	resetAt: number;
}

class InMemoryRateLimiter {
	private store: Map<string, RateLimitEntry> = new Map();

	/**
	 * Check if request should be rate limited
	 * @param key - Unique identifier (IP address, user ID, etc.)
	 * @param limit - Maximum number of requests
	 * @param windowMs - Time window in milliseconds
	 * @returns true if rate limit exceeded
	 */
	isRateLimited(key: string, limit: number, windowMs: number): boolean {
		const now = Date.now();
		const entry = this.store.get(key);

		// Clean up expired entries
		if (entry && entry.resetAt < now) {
			this.store.delete(key);
			return false;
		}

		// Check if limit exceeded
		if (entry) {
			if (entry.count >= limit) {
				return true;
			}
			entry.count++;
			return false;
		}

		// Create new entry
		this.store.set(key, {
			count: 1,
			resetAt: now + windowMs,
		});

		return false;
	}

	/**
	 * Get remaining attempts
	 */
	getRemainingAttempts(key: string, limit: number): number {
		const entry = this.store.get(key);
		if (!entry) return limit;
		return Math.max(0, limit - entry.count);
	}

	/**
	 * Get time until reset (in seconds)
	 */
	getResetTime(key: string): number {
		const entry = this.store.get(key);
		if (!entry) return 0;
		return Math.max(0, Math.floor((entry.resetAt - Date.now()) / 1000));
	}

	/**
	 * Reset rate limit for a key
	 */
	reset(key: string): void {
		this.store.delete(key);
	}

	/**
	 * Clean up expired entries (call periodically)
	 */
	cleanup(): void {
		const now = Date.now();
		for (const [key, entry] of this.store.entries()) {
			if (entry.resetAt < now) {
				this.store.delete(key);
			}
		}
	}
}

// Export singleton instance
export const rateLimiter = new InMemoryRateLimiter();

/**
 * Rate limit configuration presets
 */
export const RATE_LIMITS = {
	// Authentication endpoints
	AUTH: {
		limit: 5, // 5 attempts
		windowMs: 15 * 60 * 1000, // 15 minutes
	},
	// Token refresh
	REFRESH: {
		limit: 10, // 10 attempts
		windowMs: 15 * 60 * 1000, // 15 minutes
	},
	// General API
	API: {
		limit: 100, // 100 requests
		windowMs: 15 * 60 * 1000, // 15 minutes
	},
	// Strict rate limit for sensitive operations
	STRICT: {
		limit: 3, // 3 attempts
		windowMs: 60 * 60 * 1000, // 1 hour
	},
};

/**
 * Token Blacklist
 * For revoking tokens before they expire
 */
class TokenBlacklist {
	private blacklist: Set<string> = new Set();
	private expiryMap: Map<string, number> = new Map();

	/**
	 * Add token to blacklist
	 * @param token - JWT token to blacklist
	 * @param expiresAt - Token expiration timestamp
	 */
	add(token: string, expiresAt: Date): void {
		this.blacklist.add(token);
		this.expiryMap.set(token, expiresAt.getTime());
	}

	/**
	 * Check if token is blacklisted
	 */
	isBlacklisted(token: string): boolean {
		return this.blacklist.has(token);
	}

	/**
	 * Remove token from blacklist
	 */
	remove(token: string): void {
		this.blacklist.delete(token);
		this.expiryMap.delete(token);
	}

	/**
	 * Clean up expired tokens from blacklist
	 */
	cleanup(): void {
		const now = Date.now();
		for (const [token, expiry] of this.expiryMap.entries()) {
			if (expiry < now) {
				this.blacklist.delete(token);
				this.expiryMap.delete(token);
			}
		}
	}

	/**
	 * Get blacklist size
	 */
	size(): number {
		return this.blacklist.size;
	}
}

// Export singleton instance
export const tokenBlacklist = new TokenBlacklist();

/**
 * Generate a secure random token
 * Useful for reset tokens, verification codes, etc.
 */
export function generateSecureToken(length: number = 32): string {
	const array = new Uint8Array(length);
	crypto.getRandomValues(array);
	return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join(
		"",
	);
}

/**
 * Generate a numeric OTP code
 */
export function generateOTP(length: number = 6): string {
	const max = 10 ** length;
	const min = 10 ** (length - 1);
	const otp = Math.floor(Math.random() * (max - min) + min);
	return otp.toString();
}

/**
 * Hash a value for comparison (e.g., for storing OTPs)
 */
export async function hashValue(value: string): Promise<string> {
	const encoder = new TextEncoder();
	const data = encoder.encode(value);
	const hashBuffer = await crypto.subtle.digest("SHA-256", data);
	const hashArray = Array.from(new Uint8Array(hashBuffer));
	return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Verify a hashed value
 */
export async function verifyHash(
	value: string,
	hash: string,
): Promise<boolean> {
	const valueHash = await hashValue(value);
	return valueHash === hash;
}

/**
 * Extract IP address from request headers
 */
export function extractIpAddress(headers: Headers): string | null {
	return (
		headers.get("cf-connecting-ip") ||
		headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
		headers.get("x-real-ip") ||
		null
	);
}

/**
 * Generate a fingerprint from request
 * Useful for detecting suspicious activity
 */
export async function generateFingerprint(
	ipAddress: string | null,
	userAgent: string | null,
): Promise<string> {
	const data = `${ipAddress || "unknown"}-${userAgent || "unknown"}`;
	return await hashValue(data);
}

/**
 * Check if password meets security requirements
 */
export function validatePasswordStrength(password: string): {
	isValid: boolean;
	errors: string[];
} {
	const errors: string[] = [];

	if (password.length < 8) {
		errors.push("Password must be at least 8 characters long");
	}

	if (!/[a-z]/.test(password)) {
		errors.push("Password must contain at least one lowercase letter");
	}

	if (!/[A-Z]/.test(password)) {
		errors.push("Password must contain at least one uppercase letter");
	}

	if (!/[0-9]/.test(password)) {
		errors.push("Password must contain at least one number");
	}

	if (!/[^a-zA-Z0-9]/.test(password)) {
		errors.push("Password must contain at least one special character");
	}

	return {
		isValid: errors.length === 0,
		errors,
	};
}

/**
 * Calculate password entropy (strength score)
 * Returns a score from 0-100
 */
export function calculatePasswordEntropy(password: string): number {
	let entropy = 0;
	const length = password.length;

	// Character set size estimation
	let charSetSize = 0;
	if (/[a-z]/.test(password)) charSetSize += 26;
	if (/[A-Z]/.test(password)) charSetSize += 26;
	if (/[0-9]/.test(password)) charSetSize += 10;
	if (/[^a-zA-Z0-9]/.test(password)) charSetSize += 32;

	// Calculate entropy: E = log2(R^L) where R = charset size, L = length
	if (charSetSize > 0) {
		entropy = Math.log2(charSetSize ** length);
	}

	// Normalize to 0-100 scale (assuming 128 bits is maximum)
	const score = Math.min(100, (entropy / 128) * 100);

	return Math.round(score);
}

/**
 * Sanitize user input to prevent XSS
 */
export function sanitizeInput(input: string): string {
	return input
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#x27;")
		.replace(/\//g, "&#x2F;");
}

/**
 * Check if email domain is disposable
 * (Basic check - extend with a comprehensive list in production)
 */
export function isDisposableEmail(email: string): boolean {
	const disposableDomains = [
		"tempmail.com",
		"10minutemail.com",
		"guerrillamail.com",
		"mailinator.com",
		"throwaway.email",
		"temp-mail.org",
	];

	const domain = email.split("@")[1]?.toLowerCase();
	return disposableDomains.includes(domain);
}

/**
 * Generate a secure session ID
 */
export function generateSessionId(): string {
	return crypto.randomUUID();
}

/**
 * Constant-time string comparison to prevent timing attacks
 */
export function constantTimeCompare(a: string, b: string): boolean {
	if (a.length !== b.length) {
		return false;
	}

	let result = 0;
	for (let i = 0; i < a.length; i++) {
		result |= a.charCodeAt(i) ^ b.charCodeAt(i);
	}

	return result === 0;
}
