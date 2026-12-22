import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../stellar-testnet-smoke.sh", import.meta.url));

// Stand-in for the Stellar CLI: FAIL_ON makes one operation fail.
const STUB = `#!/usr/bin/env bash
echo "$*" >> "$CALLS"
[[ -n "\${FAIL_ON:-}" && "$*" == *"$FAIL_ON"* ]] && exit 1
[[ "$*" == *" -- "*"--config-dir"* ]] && { echo "unexpected argument" >&2; exit 2; }
case "$*" in
  "keys address"*) echo GADMIN ;;
  "contract id asset"*) echo CTOKEN ;;
  "contract deploy"*) echo CESCROW ;;
  *"-- get_admin"*|*"-- get_treasury"*) echo '"GADMIN"' ;;
  *"-- get_token_contract"*) echo '"CTOKEN"' ;;
  *"-- get_fee_bps"*) echo "\${FEE:-100}" ;;
  *"-- is_paused"*) echo false ;;
esac
exit 0
`;

describe("stellar-testnet-smoke", () => {
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "smoke-"));
    writeFileSync(path.join(dir, "stellar"), STUB, { mode: 0o755 });
    writeFileSync(path.join(dir, "c.wasm"), "");
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const run = (env = {}, wasm = path.join(dir, "c.wasm")) =>
    spawnSync(script, [wasm], {
      encoding: "utf8",
      env: { ...process.env, STELLAR_BIN: path.join(dir, "stellar"), CALLS: path.join(dir, "calls"), SMOKE_RETRY_DELAY: "0", ...env },
    });
  const calls = () => readFileSync(path.join(dir, "calls"), "utf8").trim().split("\n");

  it("passes, stays on testnet, and removes its key directory", () => {
    const result = run();
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(calls().filter((c) => c.includes("--network ")).every((c) => c.includes("--network testnet"))).toBe(true);
    const configDir = calls()[0].match(/--config-dir (\S+)/)[1];
    expect(() => readFileSync(path.join(configDir, "x"))).toThrow(/ENOENT/);
  });

  it("exits 1 when the contract returns a wrong value", () => {
    const result = run({ FEE: "999" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("get_fee_bps returned '999'");
  });

  it("retries setup three times and exits 2 on a network failure", () => {
    const result = run({ FAIL_ON: "contract deploy" });
    expect(result.status).toBe(2);
    expect(calls().filter((c) => c.startsWith("contract deploy"))).toHaveLength(3);
  });

  it("exits 1 before any network call when the WASM is too large to deploy", () => {
    writeFileSync(path.join(dir, "c.wasm"), Buffer.alloc(131073));
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("network limit is 131072");
    expect(calls).toThrow(/ENOENT/);
  });

  it("exits 2 when the WASM is missing", () => {
    expect(run({}, path.join(dir, "missing.wasm")).status).toBe(2);
  });
});
