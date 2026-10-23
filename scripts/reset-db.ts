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

/**
 * The reset drops the database under a running `next dev`, which would then keep serving errors
 * (or, if restarted by hand, land on port 3001). Stop this project's dev server first so
 * `npm run dev:seeded` can start a fresh one on port 3000. macOS / Linux only.
 */
function stopDevServer() {
  if (process.platform === "win32") return;
  const listening = spawnSync("lsof", ["-ti", "tcp:3000", "-sTCP:LISTEN"], {
    encoding: "utf8",
  });
  for (const pid of listening.stdout.split("\n").filter(Boolean)) {
    // Only stop a process whose working directory is this project, never another app on :3000.
    const cwd = spawnSync("lsof", ["-a", "-p", pid, "-d", "cwd", "-Fn"], {
      encoding: "utf8",
    })
      .stdout.split("\n")
      .find((line) => line.startsWith("n"))
      ?.slice(1);
    if (cwd !== process.cwd()) {
      console.info(
        `Port 3000 is in use by another app (pid ${pid}); left alone.`,
      );
      continue;
    }
    // Take the whole process group (npm → next dev → next-server) down together.
    const parent = spawnSync("ps", ["-o", "ppid=", "-p", pid], {
      encoding: "utf8",
    }).stdout.trim();
    for (const target of [pid, parent]) {
      try {
        process.kill(Number(target), "SIGTERM");
      } catch {
        // already gone
      }
    }
    console.info(`Stopped the dev server on port 3000 (pid ${pid}).`);
  }
}

function main() {
  assertLocal();
  stopDevServer();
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
