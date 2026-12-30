import { createDemoPrisma } from "@/lib/demo/memoryDb";

// One set of sample data for every route, kept through hot reloads.
const shared = globalThis as unknown as { demoPrisma?: ReturnType<typeof createDemoPrisma> };
export const prisma = shared.demoPrisma ??= createDemoPrisma();
