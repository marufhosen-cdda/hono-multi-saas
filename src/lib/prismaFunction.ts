import { withAccelerate } from "@prisma/extension-accelerate";
import { PrismaClient } from "../generated/prisma/edge";

export const db = (databaseUrl: string) => {
	const prisma = new PrismaClient({
		datasourceUrl: databaseUrl,
	}).$extends(withAccelerate());
	return prisma;
};
