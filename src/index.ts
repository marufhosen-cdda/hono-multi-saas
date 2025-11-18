import { Hono } from "hono";
import { db } from "./lib/prismaFunction";
import { authMiddleware, requireRole } from "./middleware/auth.middleware";
import refreshRoute from "./routes/auth/refresh";
import sessionRoute from "./routes/auth/session";
import signinRoute from "./routes/auth/signin";
import signupRoute from "./routes/auth/signup";
import profileRoute from "./routes/user/profile";

const app = new Hono();

// Health check route
app.get("/", (c) => {
	return c.json({
		success: true,
		message: "API is running",
		timestamp: new Date().toISOString(),
		version: "1.0.0",
	});
});

// Public routes - No authentication required
app.route("/auth", signupRoute);
app.route("/auth", signinRoute);
app.route("/auth", refreshRoute);

// Protected routes - Authentication required
app.route("/auth", sessionRoute);
app.route("/profile", profileRoute);

// Test route to get all users (protected, admin only)
app.get("/users", authMiddleware, requireRole("SUPER_ADMIN"), async (c) => {
	try {
		const prisma = db((c.env as { DATABASE_URL: string }).DATABASE_URL);
		const users = await prisma.user.findMany({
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
		return c.json({
			success: true,
			data: {
				users,
				total: users.length,
			},
		});
	} catch (error) {
		return c.json(
			{
				success: false,
				message: "Failed to fetch users",
				error: error instanceof Error ? error.message : String(error),
			},
			500,
		);
	}
});

// Example protected route
app.get("/protected", authMiddleware, (c) => {
	const user = c.get("user");
	return c.json({
		success: true,
		message: "This is a protected route",
		data: {
			user,
		},
	});
});

// Example admin-only route
app.get("/admin", authMiddleware, requireRole("SUPER_ADMIN"), (c) => {
	const user = c.get("user");
	return c.json({
		success: true,
		message: "This is an admin-only route",
		data: {
			user,
		},
	});
});

export default app;
