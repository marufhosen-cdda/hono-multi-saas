import { Hono } from "hono";
import { db } from "./lib/prismaFunction";
import signinRoute from "./routes/auth/signin";
import signupRoute from "./routes/auth/signup";

const app = new Hono();

// Health check route
app.get("/", (c) => {
	return c.json({
		success: true,
		message: "API is running",
		timestamp: new Date().toISOString(),
	});
});

// Test route to get all users (you may want to remove this in production)
app.get("/users", async (c) => {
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
			users,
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

// Mount auth routes
app.route("/auth", signupRoute);
app.route("/auth", signinRoute);

export default app;
