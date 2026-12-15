const contractCompiler = require("./contract-compiler")
const { Web3 } = require('@theqrl/web3')
const { readDeployerSeed } = require("./utils/deployerSeed");
const {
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
const provider = requireRpcUrl(process.env.RPC_URL)
const expectedChainId = requireExpectedChainId(config.chain_id)
const requiredConfirmations = requireConfirmationCount(config.tx_required_confirmations)
const web3 = new Web3(new Web3.providers.HttpProvider(provider))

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

const deployMyTokenContract = async () => {
    const chainId = await assertExpectedChain(web3, expectedChainId, config.genesis_hash)
    console.log(`Connected to chain ${chainId}`)
    console.log('Attempting to deploy CustomERC20Factory contract from account:', acc.address)

    const output = contractCompiler.GetCompilerOutput()

    const contractABI = output.contracts['CustomERC20Factory.hyp']['CustomERC20Factory'].abi
    const contractByteCode = contractCompiler.getContractBytecode(
        output,
        'CustomERC20Factory.hyp',
        'CustomERC20Factory'
    )
    const contract = new web3.qrl.Contract(contractABI)

    const deployOptions = { data: contractByteCode, arguments: [] }
    const contractDeploy = contract.deploy(deployOptions)
    const estimatedGas = await contractDeploy.estimateGas({ from: acc.address })
    const gas = (estimatedGas * 12n) / 10n
    // Type 2 with no fee fields: web3 fills maxFeePerGas and maxPriorityFeePerGas
    // from the latest block (2.5 Shor tip, cap 2 * baseFee + tip), the pair this
    // script has always signed. @theqrl/web3 1.0.3 dropped the legacy gasPrice the
    // script used to pass, and 2.0.0 refuses it.
    const txObj = { type: '0x2', gas, chainId, from: acc.address, data: contractDeploy.encodeABI() }

    await assertExpectedChain(web3, expectedChainId, config.genesis_hash)
    const receipt = await web3.qrl.sendTransaction(
        txObj,
        undefined,
        { checkRevertBeforeSending: true }
    )
    if (!receipt || !receipt.contractAddress) {
        throw new Error("Deployment receipt did not contain a contract address")
    }
    await waitForTransactionConfirmations(web3, receipt, requiredConfirmations)
    await assertContractCode(web3, receipt.contractAddress, "CustomERC20Factory")
    console.log("Contract address:", receipt.contractAddress)
}

deployMyTokenContract().catch((error) => {
    console.error("Deployment failed:", error.message)
    process.exitCode = 1
})
