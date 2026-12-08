const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { MLDSA87 } = require("@theqrl/wallet.js");
const { readDeployerSeed } = require("../utils/deployerSeed");

function seedFile(t, text) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qrc20-seed-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, "deployer.seed");
  fs.writeFileSync(file, text, { mode: 0o600 });
  return file;
}

test("reads a hex seed or a mnemonic from the named file", (t) => {
  const wallet = MLDSA87.newWallet();
  try {
    const hex = wallet.getHexExtendedSeed();
    const hexFile = seedFile(t, `${hex}\n`);
    assert.equal(readDeployerSeed(["--seed-file", hexFile], {}), hex);
    assert.equal(readDeployerSeed([], { QRL_SEED_FILE: hexFile }), hex);
    // The bare hex spelling gets the 0x prefix web3 parses.
    assert.equal(readDeployerSeed([], { QRL_SEED_FILE: seedFile(t, hex.slice(2)) }), hex);
    const words = seedFile(t, `  ${wallet.getMnemonic()}\n`);
    assert.equal(readDeployerSeed([], { QRL_SEED_FILE: words }), hex);
  } finally {
    wallet.zeroize();
  }
});

test("refuses a key in the environment, two sources, no source and other contents", (t) => {
  const file = seedFile(t, "not a seed");
  assert.throws(() => readDeployerSeed([], { MNEMONIC: "words" }), /MNEMONIC is no longer read/);
  assert.throws(
    () => readDeployerSeed(["--seed-file", file], { QRL_SEED_FILE: file }),
    /name the seed file once/
  );
  assert.throws(() => readDeployerSeed([], {}), /a seed file is required/);
  assert.throws(() => readDeployerSeed(["--seed-file"], {}), /needs a path/);
  assert.throws(() => readDeployerSeed([], { QRL_SEED_FILE: file }), /neither a 51-byte hex seed/);
});
