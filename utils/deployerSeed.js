const fs = require("node:fs");
const { MLDSA87 } = require("@theqrl/wallet.js");

// The deployer's key for the write scripts, read from a file named by
// `--seed-file <path>` or QRL_SEED_FILE. The file holds the 51-byte extended
// seed in hex or the 34-word mnemonic. MNEMONIC in the environment is refused,
// so the key never sits in a .env file or a shell history. Nothing here prints
// the key or the file's contents.

const HEX_SEED = /^(?:0[xX])?([0-9a-fA-F]{102})$/;

function seedFilePath(argv = process.argv.slice(2), env = process.env) {
  if (env.MNEMONIC) {
    throw new Error(
      "MNEMONIC is no longer read: put the seed or mnemonic in a file only you can read and pass " +
        "--seed-file <path> or QRL_SEED_FILE=<path>"
    );
  }
  const flag = argv.indexOf("--seed-file");
  const fromArg = flag === -1 ? undefined : argv[flag + 1];
  if (flag !== -1 && (!fromArg || fromArg.startsWith("--"))) {
    throw new Error("--seed-file needs a path");
  }
  const fromEnv = env.QRL_SEED_FILE || undefined;
  if (fromArg && fromEnv) {
    throw new Error("name the seed file once, with --seed-file or with QRL_SEED_FILE");
  }
  const file = fromArg ?? fromEnv;
  if (!file) {
    throw new Error("a seed file is required: --seed-file <path> or QRL_SEED_FILE=<path>");
  }
  return file;
}

/** The deployer's extended seed as @theqrl/web3 parses it: 0x and 102 hex digits. */
function readDeployerSeed(argv = process.argv.slice(2), env = process.env) {
  const text = fs.readFileSync(seedFilePath(argv, env), "utf8").trim();
  const hex = HEX_SEED.exec(text);
  if (hex) return `0x${hex[1]}`;
  const words = text.split(/\s+/);
  if (words.length !== 34) {
    throw new Error("the seed file holds neither a 51-byte hex seed nor a 34-word mnemonic");
  }
  const wallet = MLDSA87.newWalletFromMnemonic(words.join(" "));
  try {
    return wallet.getHexExtendedSeed();
  } finally {
    wallet.zeroize();
  }
}

module.exports = { readDeployerSeed, seedFilePath };
