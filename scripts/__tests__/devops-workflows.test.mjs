import { spawnSync } from "child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { createServer } from "net";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const scripts = join(dirname(fileURLToPath(import.meta.url)), "..");
let dir;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "devops-")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function run(script, args, env = {}) {
  const r = spawnSync("bash", [join(scripts, script), ...args], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, HOME: dir, ...env },
  });
  return { code: r.status, out: r.stdout + r.stderr };
}
function executable(path, body) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
  chmodSync(path, 0o755);
}

describe("staging-reset-data.sh guards", () => {
  // Any database client call would leave this marker behind.
  const reset = (url, env = {}) => {
    for (const tool of ["psql", "pg_dump", "pg_restore"]) {
      executable(join(dir, "bin", tool), `#!/bin/sh\ntouch "${dir}/touched"\nexit 1\n`);
    }
    return run("staging-reset-data.sh", ["--apply"], {
      PATH: `${dir}/bin:${process.env.PATH}`, STAGING_DATABASE_URL: url, ...env,
    });
  };
  test.each([
    ["missing URL", ""],
    ["another database", "postgresql://u:hunter2@localhost:5432/amana"],
    ["unlisted host", "postgresql://u:hunter2@prod.example.com/amana_staging"],
    ["host override", "postgresql://u:hunter2@localhost/amana_staging?host=prod.example.com"],
  ])("refuses %s without connecting or leaking the password", (_name, url) => {
    const r = reset(url);
    expect(r.code).toBe(1);
    expect(r.out).not.toContain("hunter2");
    expect(existsSync(join(dir, "touched"))).toBe(false);
  });
  test("connects to an allowed host", () => {
    reset("postgresql://u:p@db.staging.example.com/amana_staging?sslmode=require", {
      STAGING_DB_ALLOWED_HOST: "db.staging.example.com",
    });
    expect(existsSync(join(dir, "touched"))).toBe(true);
  });
});

describe("contract-deploy-dry-run.sh", () => {
  const dryRun = (args, testExit = 0) => {
    executable(join(dir, "bin/cargo"), `#!/bin/sh
case "$1" in
  build) mkdir -p "$CARGO_TARGET_DIR/wasm32v1-none/release"; printf wasm > "$CARGO_TARGET_DIR/wasm32v1-none/release/amana_escrow.wasm" ;;
  test) exit ${testExit} ;;
esac
`);
    return run("contract-deploy-dry-run.sh", args, {
      PATH: `${dir}/bin:${process.env.PATH}`, CARGO_TARGET_DIR: join(dir, "target"),
    });
  };
  test("passes when every gate passes", () => {
    const r = dryRun([]);
    expect(r.out).toContain("Nothing was deployed");
    expect(r.code).toBe(0);
  });
  test("fails on hash mismatch", () => {
    const r = dryRun(["--expected-hash", "0".repeat(64)]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("hash mismatch");
  });
  test("fails when over the size limit", () => {
    const r = dryRun(["--max-bytes", "3"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("over the 3-byte");
  });
  test("fails when upgrade tests fail", () => {
    expect(dryRun([], 1).code).toBe(1);
  });
  test("rejects a malformed hash", () => {
    expect(dryRun(["--expected-hash", "latest"]).code).toBe(2);
  });
});

describe("frontend-preview.sh", () => {
  const freePort = () => new Promise((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(String(port)));
    });
  });
  const smoke = async (body) => {
    executable(join(dir, "node_modules/.bin/next"), body);
    return run("frontend-preview.sh", ["smoke"], {
      FRONTEND_DIR: dir, PREVIEW_PORT: await freePort(), PREVIEW_TIMEOUT_SECONDS: "3",
    });
  };
  const server = (status) => `#!${process.execPath}
require("http").createServer((_, r) => { r.statusCode = ${status}; r.end(); }).listen(process.argv.at(-1), "127.0.0.1");
`;
  test("passes for a healthy server", async () => {
    expect((await smoke(server(200))).code).toBe(0);
  });
  test("fails for a server that returns errors", async () => {
    expect((await smoke(server(500))).code).toBe(1);
  });
  test("fails when the server crashes", async () => {
    expect((await smoke("#!/bin/sh\nexit 1\n")).out).toContain("exited before");
  });
  test("refuses to package without a build", () => {
    expect(run("frontend-preview.sh", ["package", join(dir, "o.tgz")], { FRONTEND_DIR: dir }).code).toBe(1);
  });
  test("refuses to serve a tampered archive", () => {
    writeFileSync(join(dir, "a.tgz"), "x");
    const r = run("frontend-preview.sh", ["serve", join(dir, "a.tgz"), "0".repeat(64)]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("Digest mismatch");
  });
});
