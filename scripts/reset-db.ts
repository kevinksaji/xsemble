/**
 * Local development only: wipes the Docker Postgres volume (and the local uploads folder),
 * then recreates it, migrates and seeds demo data. Refuses any non-local DATABASE_URL.
 */
import "dotenv/config";

import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";

function run(command: string, args: string[]) {
  // One fixed string through the shell: `npm` is `npm.cmd` on Windows. Args are constants.
  const line = [command, ...args].join(" ");
  console.info(`\n> ${line}`);
  if (spawnSync(line, { stdio: "inherit", shell: true }).status !== 0)
    throw new Error(`"${line}" failed`);
}

function assertLocal() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const { hostname, port } = new URL(url);
  // docker-compose.yml publishes the dev database on 127.0.0.1:5434 only.
  if (!["localhost", "127.0.0.1"].includes(hostname) || port !== "5434")
    throw new Error(
      `Refusing to reset ${hostname}:${port} — db:reset only resets the local Docker database (localhost:5434).`,
    );
}

function main() {
  assertLocal();
  run("docker", ["compose", "down", "-v"]);

  const uploads = path.resolve(process.env.UPLOAD_DIR ?? "./uploads");
  // Only ever delete an uploads folder inside this project.
  if (uploads.startsWith(process.cwd() + path.sep) && existsSync(uploads)) {
    rmSync(uploads, { recursive: true, force: true });
    console.info(`\nRemoved ${uploads}`);
  }

  run("npm", ["run", "db:up"]);
  run("npm", ["run", "migrate"]);
  run("npm", ["run", "seed"]);
  console.info(
    "\nDatabase reset and seeded. Start the app with `npm run dev:local`; it recreates the super admin from .env.",
  );
}

try {
  main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
