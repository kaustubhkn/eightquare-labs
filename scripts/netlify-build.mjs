/**
 * Build command for Netlify. Its servers need a different build of Prisma's
 * engine from the machine that builds the site, so both are generated here
 * from a copy of the schema. prisma/schema.prisma itself is not changed.
 */
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const run = (command) => execSync(command, { stdio: "inherit" });

// Netlify applies netlify/database/migrations on publish. Stop here if someone
// added a Prisma migration without copying it across.
const missing = readdirSync("prisma/migrations", { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !existsSync(`netlify/database/migrations/${entry.name}/migration.sql`))
  .map((entry) => entry.name);
if (missing.length > 0) {
  console.error(`Copy these from prisma/migrations to netlify/database/migrations first:\n  ${missing.join("\n  ")}`);
  process.exit(1);
}

const folder = "prisma/.netlify";
mkdirSync(folder, { recursive: true });
const schema = readFileSync("prisma/schema.prisma", "utf8");
const provider = 'provider = "prisma-client-js"';
if (!schema.includes(provider)) throw new Error("prisma/schema.prisma has changed: update scripts/netlify-build.mjs.");
writeFileSync(`${folder}/schema.prisma`, schema.replace(provider, `${provider}\n  binaryTargets = ["native", "rhel-openssl-3.0.x"]`));
try {
  run(`npx prisma generate --schema ${folder}/schema.prisma`);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
run("npx next build");
