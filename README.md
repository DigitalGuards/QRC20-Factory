# Custom QRC20 Factory

Hyperion contracts and deployment tooling for custom QRC20 tokens on the QRL v2.0 RC1 Testnet (chain ID `32382`). Tokens support configurable supply, wallet and transaction limits. The network uses native 64-byte QIP-55 addresses, and its block and transaction hashes are 64-byte Keccak-512 hashes. A function selector is the first 4 bytes of the Keccak-512 hash of its signature, and topic 0 of an event is all 64 bytes of that hash.

## Requirements

- Node.js 22 and npm.
- The exact qualified Hyperion compiler in `config/hyperion-toolchain.json`.
- `@theqrl/web3` 6.1.0 and `@theqrl/wallet.js` 6.4.0 (with `@theqrl/mldsa87` 2.2.1), installed by `npm ci`.
- An explicitly configured RPC endpoint and a funded ML-DSA-87 test wallet whose seed sits in a file.

## Compiler qualification

The default compiler is `../hyperion/build/hypc/hypc`. `HYPERION_COMPILER` or `HYPC_BIN` may select the same qualified binary at another location. Compilation verifies both its version and SHA-256 before accepting output.

The pinned compiler is the `hypc-static-linux` asset of the `theQRL/hyperion` v0.4.0 release (commit `52ac040998f45a9ddaf857d4898159b56de0bc93`). Its version and SHA-256 are recorded in the toolchain configuration. The deployment path consumes the compiler's 64-byte QRVM output.

```bash
npm ci
HYPERION_COMPILER=/path/to/hypc-static-linux npm test
HYPERION_COMPILER=/path/to/hypc-static-linux npm run build
```

Tests cover compiler substitution rejection, QIP-55 wallet/account/ABI composition, distinct addresses sharing their low 32 bytes, network identity, the seed file reader, receipt checks, and the transactions the deploy and token creation scripts sign against a fake local node that hashes with Keccak-512. Address-keyed token mappings use explicit typed accessors.

## RC1 deployment

The factory is live on the QRL v2.0 RC1 Testnet at

```
Qcfc5f3242cE7d413F308D4181fd45D441d535298d78fd2d26833c2650408f636B46590dc10D23221480eFac958705Ba6C266eEB16B5aeafA64202715Adc84424
```

The web wallet's token creation uses it. Explorer: https://shorscan.com/address/Qcfc5f3242cE7d413F308D4181fd45D441d535298d78fd2d26833c2650408f636B46590dc10D23221480eFac958705Ba6C266eEB16B5aeafA64202715Adc84424

To check it read-only, without a seed, print the code at the factory and read a token through the scripts (`token-info` checks the chain ID, block 0 and the code before it reads):

```bash
RPC_URL=https://qrlwallet.com/api/qrl-rpc/rc1 CUSTOM_ERC20_FACTORY_ADDRESS=Qcfc5f3242cE7d413F308D4181fd45D441d535298d78fd2d26833c2650408f636B46590dc10D23221480eFac958705Ba6C266eEB16B5aeafA64202715Adc84424 npm run getcode
RPC_URL=https://qrlwallet.com/api/qrl-rpc/rc1 CUSTOM_ERC20_ADDRESS=Q3FFe12DcFb72DFa4a5d440bbA0eCF42ffD16213777f8340B43f2eC174d01b49a97Da08246A4645B5b1019E5BCD6d0393C7Dc52E6C56c1D901F79f2964b8572aB HYPERION_COMPILER=/path/to/hypc-static-linux npm run token-info
```

The token in the second line is the test token created through the factory at deploy time ("QRL Token", QT). Public endpoints for RC1: the wallet proxy `https://qrlwallet.com/api/qrl-rpc/rc1` and the Foundation's `https://rc1-rpc.qrl.dev:8545`.

## Deployment configuration

Copy `.env.example` to a private `.env` and supply `RPC_URL` and any existing contract addresses. The write scripts read the funded deployer's key from a file named by `--seed-file <path>` or `QRL_SEED_FILE`: the file holds the 51-byte extended seed in hex or the 34-word mnemonic, and only you should be able to read it. `MNEMONIC` in the environment is refused. Never commit credentials or deployment inventories.

Mind the size of the deploy request. Built with Hyperion 0.4.0, the signed factory creation transaction measured 24,947 bytes on a local QRL 2.0 network with 64-byte hashes, including its ML-DSA signature and public key, and its `qrl_sendRawTransaction` request 49,968 bytes. The public wallet proxy has a 50 KiB request limit, so the request fits with about 1.2 kB to spare. Normal `createToken` calls fit easily (16,266 bytes for the tested parameters). If the proxy refuses the deploy request, keep its limit in place and use an operator-authorized endpoint for the one-time factory deployment. Reconcile any ambiguous submission before retrying.

`config.json` pins the RC1 chain ID `32382`, its block 0 hash `0x880e3f8219e3973925460db9301c8a7c5a749ba112bf53d2cf147753d9a95aab5b9daea6da1e87e9d55ec622db2e98bf71b6728e1b8a65585d7a59b93785b1e7`, and two confirmations. `QRC20_NETWORK_CONFIG` may name another file of the same shape for a local copy of the network; the scripts check the chain and block 0 against it the same way. Write scripts verify chain and genesis before signing, include the expected chain ID in the transaction, send it as type 2 with the fee pair web3 fills from the latest block, and validate the confirmed receipt. Contract and account addresses must use `Q` followed by 128 hexadecimal characters, with a valid checksum when mixed case is used.

After deployment approval, run:

```bash
npm run deploy -- --seed-file /path/to/deployer.seed
# Set CUSTOM_ERC20_FACTORY_ADDRESS from the confirmed deployment.
npm run create-token -- --seed-file /path/to/deployer.seed
# Prints the token address from the TokenCreated log, found by its Keccak-512 topic.
# Set CUSTOM_ERC20_ADDRESS to it.
npm run token-info
```

Review the example token parameters in `2-onchain-call.js` before creating a token. A zero recipient requests the factory caller as initial recipient. `HOLDER_ADDRESS` selects the account queried by `token-info`.

Addresses from earlier test networks (v2, v3 and the 512-bit network) are historical records. A deployment on any other network needs its own address and consumer configuration; RC1 and the 512-bit network share the factory address because the same deployer deployed at the same nonce, so always pair an address with its chain ID. Passing local compilation and tests does not establish that a factory is deployed or enabled in the web wallet.

## License

See [LICENSE](LICENSE).
