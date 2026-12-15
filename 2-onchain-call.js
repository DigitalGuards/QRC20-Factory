const contractCompiler = require("./contract-compiler")
const { Web3 } = require('@theqrl/web3')
const fs = require('fs');
const { readDeployerSeed } = require("./utils/deployerSeed");
const {
    Q_ZERO_ADDRESS,
    assertContractCode,
    assertExpectedChain,
    loadNetworkConfig,
    requireConfirmationCount,
    requireExpectedChainId,
    requireQAddress,
    requireRpcUrl,
    waitForTransactionConfirmations,
} = require("./utils/deploymentSafety");
require('dotenv').config({ quiet: true })

const config = loadNetworkConfig()
const provider = requireRpcUrl(process.env.RPC_URL);
const expectedChainId = requireExpectedChainId(config.chain_id)
const requiredConfirmations = requireConfirmationCount(config.tx_required_confirmations)
const web3 = new Web3(new Web3.providers.HttpProvider(provider))

const contractAddress = requireQAddress(
    process.env.CUSTOM_ERC20_FACTORY_ADDRESS,
    "factory address"
)

let hexseed
try {
    hexseed = readDeployerSeed()
} catch (error) {
    console.error(error.message)
    process.exit(1)
}

const acc = web3.qrl.accounts.seedToAccount(hexseed)
requireQAddress(acc.address, "deployer address")
web3.qrl.accounts.wallet.add(hexseed)

// Topic 0 of TokenCreated on QRL 2.0: the whole 64-byte Keccak-512 hash of its
// signature. Its first indexed argument, the new token, fills the next 64-byte
// topic word.
const TOKEN_CREATED_TOPIC = web3.qrl.abi.encodeEventSignature("TokenCreated(address,address)")

/** The token a confirmed createToken receipt created, from its TokenCreated log. */
function createdTokenAddress(receipt) {
    const log = (receipt.logs || []).find(
        (entry) =>
            String(entry.address).toLowerCase() === contractAddress.toLowerCase() &&
            Array.isArray(entry.topics) &&
            String(entry.topics[0]).toLowerCase() === TOKEN_CREATED_TOPIC
    )
    if (!log) throw new Error("The receipt has no TokenCreated log from the factory")
    const word = String(log.topics[1])
    if (!/^0x[0-9a-fA-F]{128}$/.test(word)) {
        throw new Error("TokenCreated carries a malformed token address topic")
    }
    return requireQAddress(Web3.utils.toChecksumAddress(`Q${word.slice(2)}`), "created token address")
}

const handleConfirmation = (data) => {
    fs.writeFileSync(
        './confirmation.json',
        JSON.stringify(data, (_, value) =>
            typeof value === 'bigint' ? value.toString() : value,
            4
        ),
        'utf-8'
    );
};

const handleReceipt = (data) => {
    fs.writeFileSync(
        './receipt.json',
        JSON.stringify(data, (_, value) =>
            typeof value === 'bigint' ? value.toString() : value,
            4
        ),
        'utf-8'
    );
};

const tokenName = "QRL Token"
const tokenSymbol = "QT"
const initialSupply = "1000000000000000000000000000"
const decimals = 18
const maxSupply = "1000000000000000000000000000"
const recipient = Q_ZERO_ADDRESS
const maxWalletAmount = "100000000000000000000000"
const maxTxLimit = "100000000000000000000000"

const createCustomQRC20Token = async () => {
    const chainId = await assertExpectedChain(web3, expectedChainId, config.genesis_hash)
    await assertContractCode(web3, contractAddress, "CustomERC20Factory")
    console.log(`Connected to chain ${chainId}`)
    console.log('Attempting to call the contract createToken method from account:', acc.address)

    let output = contractCompiler.GetCompilerOutput()

    const contractABI = output.contracts['CustomERC20Factory.hyp']['CustomERC20Factory'].abi

    const contract = new web3.qrl.Contract(contractABI, contractAddress)

    const createTokenMethod = contract.methods.createToken(tokenName, tokenSymbol, initialSupply, decimals, maxSupply, recipient, maxWalletAmount, maxTxLimit);
    const estimatedGas = await createTokenMethod.estimateGas({ from: acc.address })
    const gas = (estimatedGas * 12n) / 10n
    // Type 2 with no fee fields: web3 fills maxFeePerGas and maxPriorityFeePerGas
    // from the latest block (2.5 Shor tip, cap 2 * baseFee + tip), the pair this
    // script has always signed. @theqrl/web3 1.0.3 dropped the legacy gasPrice the
    // script used to pass, and 2.0.0 refuses it.
    const txObj = { type: '0x2', gas, chainId, from: acc.address, data: createTokenMethod.encodeABI(), to: contractAddress }

    await assertExpectedChain(web3, expectedChainId, config.genesis_hash)
    const receipt = await web3.qrl.sendTransaction(
        txObj,
        undefined,
        { checkRevertBeforeSending: true }
    )
    handleReceipt(receipt)
    const confirmedReceipt = await waitForTransactionConfirmations(
        web3,
        receipt,
        requiredConfirmations
    )
    handleConfirmation({
        confirmations: requiredConfirmations,
        receipt: confirmedReceipt,
    })
    console.log("Token address:", createdTokenAddress(confirmedReceipt))
}

createCustomQRC20Token().catch((error) => {
    console.error("Token creation failed:", error.message)
    process.exitCode = 1
})
