import { type Env, Hono } from "hono";
import { db } from "../../lib/prismaFunction";
import {
	ACCESS_TOKEN_EXPIRY,
	calculateExpiryDate,
	generateAccessToken,
	generateRefreshToken,
	REFRESH_TOKEN_EXPIRY,
} from "../../utils/jwt";
import { verifyPassword } from "../../utils/password";
import { extractIpAddress } from "../../utils/security";
import { type LoginInput, loginSchema } from "../../validations/auth";

const signinRoute = new Hono<{ Bindings: Env }>();

signinRoute.post("/signin", async (c) => {
	try {
		const body = await c.req.json();
		const validationResult = loginSchema.safeParse(body);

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

		const { email, password }: LoginInput = validationResult.data;
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);

		const userRecord = await prisma.user.findUnique({
			where: { email },
			select: {
				id: true,
				email: true,
				name: true,
				role: true,
				avatar: true,
				password: true,
			},
		});

		if (!userRecord) {
			return c.json(
				{ success: false, message: "Invalid email or password" },
				401,
			);
		}

		const isValid = await verifyPassword(password, userRecord.password);
		if (!isValid) {
			return c.json(
				{ success: false, message: "Invalid email or password" },
				401,
			);
		}

		const jwtSecret = (c.env as { JWT_SECRET: string }).JWT_SECRET;
		const sessionId = crypto.randomUUID();

		const accessToken = await generateAccessToken(
			{ userId: userRecord.id, email: userRecord.email, role: userRecord.role },
			jwtSecret,
		);
		const refreshToken = await generateRefreshToken(
			{ userId: userRecord.id, sessionId },
			jwtSecret,
		);

		const accessTokenExpiresAt = calculateExpiryDate(ACCESS_TOKEN_EXPIRY);
		const refreshTokenExpiresAt = calculateExpiryDate(REFRESH_TOKEN_EXPIRY);

		const ipAddress = extractIpAddress(c.req.raw.headers);
		const userAgent = c.req.header("user-agent") || null;

		await prisma.session.create({
			data: {
				id: sessionId,
				userId: userRecord.id,
				accessToken,
				refreshToken,
				accessTokenExpiresAt,
				refreshTokenExpiresAt,
				ipAddress,
				userAgent,
			},
		});

		const { password: _, ...user } = userRecord;

		return c.json(
			{
				success: true,
				message: "Signed in successfully",
				data: {
					user,
					tokens: {
						accessToken,
						refreshToken,
						accessTokenExpiresAt,
						refreshTokenExpiresAt,
					},
				},
			},
			200,
		);
	} catch (error) {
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

export default signinRoute;
