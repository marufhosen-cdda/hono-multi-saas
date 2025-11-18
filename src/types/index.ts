/**
 * Shared TypeScript types for the application
 */

/**
 * Environment variables type
 */
export interface Env {
	DATABASE_URL: string;
	JWT_SECRET: string;
}

/**
 * User type from database
 */
export interface User {
	id: number;
	email: string;
	name: string;
	role: string;
	avatar: string | null;
}

/**
 * User with timestamps
 */
export interface UserWithTimestamps extends User {
	createdAt: Date;
	updatedAt: Date;
}

/**
 * Context variables type for Hono
 */
export interface ContextVariables {
	user: User;
	sessionId: string;
}

/**
 * Session type from database
 */
export interface Session {
	id: string;
	userId: number;
	accessToken: string;
	refreshToken: string;
	accessTokenExpiresAt: Date;
	refreshTokenExpiresAt: Date;
	ipAddress: string | null;
	userAgent: string | null;
	isRevoked: boolean;
	createdAt: Date;
	updatedAt: Date;
}

/**
 * JWT Access Token Payload
 */
export interface AccessTokenPayload {
	userId: number;
	email: string;
	role: string;
	type: "access";
}

/**
 * JWT Refresh Token Payload
 */
export interface RefreshTokenPayload {
	userId: number;
	sessionId: string;
	type: "refresh";
}

/**
 * API Response types
 */
export interface SuccessResponse<T = unknown> {
	success: true;
	message?: string;
	data?: T;
}

export interface ErrorResponse {
	success: false;
	message: string;
	error?: string;
	errors?: Record<string, string[]>;
}

export type ApiResponse<T = unknown> = SuccessResponse<T> | ErrorResponse;

/**
 * Auth Response types
 */
export interface SignupResponse {
	success: true;
	message: string;
	user: UserWithTimestamps;
}

export interface SigninResponse {
	success: true;
	message: string;
	data: {
		user: User;
		tokens: {
			accessToken: string;
			refreshToken: string;
			accessTokenExpiresAt: Date;
			refreshTokenExpiresAt: Date;
		};
	};
}

export interface RefreshTokenResponse {
	success: true;
	message: string;
	data: {
		user: User;
		tokens: {
			accessToken: string;
			refreshToken: string;
			accessTokenExpiresAt: Date;
			refreshTokenExpiresAt: Date;
		};
	};
}

/**
 * Profile update request body
 */
export interface UpdateProfileInput {
	name?: string;
	avatar?: string | null;
}

/**
 * Session info for response
 */
export interface SessionInfo {
	id: string;
	ipAddress: string | null;
	userAgent: string | null;
	createdAt: Date;
	accessTokenExpiresAt: Date;
	refreshTokenExpiresAt: Date;
}
