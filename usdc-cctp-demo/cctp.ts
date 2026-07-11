/**
 * CCTP (Cross-Chain Transfer Protocol) USDC Transfer Example
 *
 * This script demonstrates how to transfer USDC between two chains using the CCTP protocol. ETH Sepolia X BASE Sepolia
 *
 * CCTP FLOWS:
 * 1. Approvee USDC spending on source chain (ETH Sepolia)
 * 2. Burn USDC on source chain using Token Messenger
 * 3. Retrieve attestation from circle's attestation service
 * 4. Mint USDC on destination chain (Base Sepolia) using Message Transmitter
 *
 * Prerequisites:
 * - Node.js and npm installed
 * - Testnet USDC on ETH Sepolia
 * - Testnet ETH for gas fees on both chains
 * - Private keys and recipient address in .env file
 *
 * Setup:
 * 1. npm install viem axios dotenv @types/node
 * 2. Create .env file with your PRIVATE_KEY and RECIPIENT_ADDRESS
 *
 * if you see error about "process", "require", or modules, run: npm i --save-dev @types/node
 *
 *  */

import "dotenv/config";
import axios from "axios";
import {
  createWalletClient,
  http,
  encodeFunctionData,
  createPublicClient,
  formatUnits,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia, baseSepolia } from "viem/chains";

// === STEP 1: Set up on viem clients and wallet ===
/**
 * Initialize wallet and public clients for both chains
 *
 * we need seperate clients for:
 * - ETH sepolia (source chain where we burn USDC)
 * - BASE sepolia (destination chain where we mint USDC)
 *
 * The wallet clients are used for sending transactions (approve, burn and mint)
 * The public clients are used for reading chain data (balance, token allowance, etc.) and waiting for confirmations
 */

// Load and validate private key from environment variable
const privateKey = process.env.PRIVATE_KEY?.startsWith("0x")
  ? process.env.PRIVATE_KEY
  : `0x${process.env.PRIVATE_KEY}`;
if (!privateKey) throw new Error("PRIVATE_KEY is not set in .env file");
const account = privateKeyToAccount(privateKey as `0x${string}`);

// Create wallet clients for sending transactions
const ethereumClient = createWalletClient({
  chain: sepolia,
  transport: http(),
  account,
});
const baseClient = createWalletClient({
  chain: baseSepolia,
  transport: http(),
  account,
});

// Create public clients for reading contract state and waiting for confirmations
const ethereumPublicClient = createPublicClient({
  chain: sepolia,
  transport: http(),
});
const basePublicClient = createPublicClient({
  chain: baseSepolia,
  transport: http(),
});

// === STEP 2: Define contract addresses and ABIs ===
/**
 * The addresses are specific to the testnet environment:
 * - Ethereum Sepolia: Testnet for ETH L1
 * - Base Sepolia: Testnet for Base L2
 */

// Contract Addresses for Ethereum sepolia (source chain)
const ETHEREUM_SEPOLIA_USDC = "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238";
const ETHEREUM_SEPOLIA_TOKEN_MESSENGER =
  "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA";

// contract addresses for base sepolia (destination chain)
const BASE_SEPOLIA_USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
const BASE_SEPOLIA_MESSAGE_TRANSMITTER =
  "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275";

// CCTP domain identifiers for each chain
const ETHEREUM_SEPOLIA_DOMAIN = 0;
const BASE_SEPOLIA_DOMAIN = 6;

// Transfer configuration
const DESTINATION_ADDRESS = process.env.RECIPIENT_ADDRESS;
const AMOUNT = 1_000_000n; // 1 USDC (6 decimals, so 1 000_000 = 1 USDC)
const MAX_FEE = 500000n; // Maximum fee for the cross-chain transaction

// ===== STEP 3: Approve USDC spending on source chain =====
/**
 * Approve the token Messenger contract to spend USDC on behalf of the user.
 *
 * This is the first step in the CCTP process. Before the Token Messenger can burn USDC, it needs explicit permission to spend the user's USDC tokens.
 *
 * The approval amount (10 USDC) should be sufficient for transfer amount plus fees
 */

async function approveUSDC() {
  console.log("Approving USDC spending for the transfer...");

  // Send approval transaction to USDC contract
  const approveTx = await ethereumClient.sendTransaction({
    to: ETHEREUM_SEPOLIA_USDC,
    account,
    data: encodeFunctionData({
      abi: [
        {
          type: "function",
          name: "approve",
          stateMutability: "nonpayable",
          inputs: [
            { name: "spender", type: "address" },
            { name: "amount", type: "uint256" },
          ],
          outputs: [{ type: "bool" }],
        },
      ],
      functionName: "approve",
      args: [ETHEREUM_SEPOLIA_TOKEN_MESSENGER, 10_000_000n], // 10 USDC (6 decimals, so 10 000_000 = 10 USDC)
    }),
  });

  console.log(`Approval transaction sent: ${approveTx}`);

  // Wait for approval transaction to be confirmed
  await ethereumPublicClient.waitForTransactionReceipt({ hash: approveTx });
  console.log("Approval transaction confirmed");
}

// STEP 4: Burn USDC on source chain using Token Messenger
/**
 * Burn USDC on source chain (ETH sepolia) to initiate the cross-chain transfer.
 *
 * This is the core step in CCTP process. The Token Messenger contract:
 * 1. Burns the specify amount of USDC from the user's account
 * 2. Creates a message containing the transfer details
 * 3. Sends the message to our destination chain (Base sepolia)
 */

async function burnUSDC() {
  console.log("Burning USDC on Ethereum Sepolia...");
  const DESTINATION_CALLER_ADDRESS = process.env.DESTINATION_CALLER_ADDRESS;

  // Send burn transaction to Token Messenger contract
  const burnTx = await ethereumClient.sendTransaction({
    to: ETHEREUM_SEPOLIA_TOKEN_MESSENGER,
    account,
    data: encodeFunctionData({
      abi: [
        {
          type: "function",
          name: "depositForBurn",
          stateMutability: "nonpayable",
          inputs: [
            { name: "amount", type: "uint256" },
            { name: "destinationDomain", type: "uint32" },
            { name: "mintRecipient", type: "bytes32" },
            { name: "burnToken", type: "address" },
            { name: "destinationCaller", type: "bytes32" },
            { name: "maxFee", type: "uint256" },
            { name: "minFinalityThreshold", type: "uint32" },
          ],
          outputs: [],
        },
      ],
      functionName: "depositForBurn",
      args: [
        AMOUNT,
        BASE_SEPOLIA_DOMAIN,
        DESTINATION_ADDRESS,
        ETHEREUM_SEPOLIA_USDC,
        DESTINATION_CALLER_ADDRESS,
        MAX_FEE,
        1000,
      ],
    }),
  });

  return burnTx;
}

//  STEP 5: Retrieve attestation from Circle's Attestation Service
/**
 * retrieve the attestation from Circle's attestation service.
 *
 * After burning USDC circle attestation need to:
 * 1. Detect the burn transaction on source chain (ETH sepolia)
 * 2. Verify the transaction is valid
 * 3. Generate an attestation(cryptographic proof)
 *
 * This function polls the attestation service until the attestation is ready.
 * The attestation is requires to mint USDC on the destination chain (Base sepolia)
 *
 * @param burnTxHash - The hash of the burn transaction on source chain
 * @returns The attestation object confirming message and attestation data
 */

async function retrieveAttestation(burnTx: `0x${string}`) {
  console.log("Retrieving attestation....");

  //  Circle's attestation service URL for testnet
  const url = `https://iris-api-sandbox.circle.com/v2/messages/${ETHEREUM_SEPOLIA_DOMAIN}?transactionHash=${burnTx}`;

  while (true) {
    try {
      const response = await axios.get(url);

      // check if the attestatin is complete
      if (response.data?.messages?.[0]?.status === "complete") {
        console.log("Attestation retrieved successfully");
        return response.data?.messages?.[0];
      }

      console.log("waiting for attestation...");
      await new Promise((resolve) => setTimeout(resolve, 5000)); // wait for 5 seconds before retrying
    } catch (error: any) {
      if (error.response?.status === 404) {
        // 404 means the attestestation is not ready yet
        console.log("waiting for attestation (404)...");
        await new Promise((resolve) => setTimeout(resolve, 5000));
        continue;
      }

      console.error("Error retrieving attestation:", error.message);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

// STEP 6: ===== Mint USDC ======
/**
 * Mint USDC on destination chain (Base sepolia) using Message Transmitter
 *
 * This is the final step in CCTP process. The Message Transmitter contract:
 * 1. Receives the attestation from the source chain (ETH sepolia)
 * 2. Verifies the attestation is valid
 * 3. Mints the USDC on the destination chain (Base sepolia)
 *
 * @param attestation - The attestation object confirming message and attestation data
 * @returns The mint transaction hash
 */

async function mintUSDC(attestation: any) {
  console.log("Minting USDC on Base Sepolia...");

  // #region agent log
  const [baseEthBalance, ethEthBalance, baseChainId, ethChainId] =
    await Promise.all([
      basePublicClient.getBalance({ address: account.address }),
      ethereumPublicClient.getBalance({ address: account.address }),
      basePublicClient.getChainId(),
      ethereumPublicClient.getChainId(),
    ]);
  const destinationCaller =
    DESTINATION_ADDRESS?.toLowerCase?.() ?? String(DESTINATION_ADDRESS);
  const accountPadded = `0x${account.address.slice(2).toLowerCase().padStart(64, "0")}`;
  fetch("http://127.0.0.1:7247/ingest/5d4fb9fa-a73a-4277-b93c-adba9064741f", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Debug-Session-Id": "76da46",
    },
    body: JSON.stringify({
      sessionId: "76da46",
      runId: "pre-fix",
      hypothesisId: "A",
      location: "cctp.ts:mintUSDC:balances",
      message: "Native ETH balances and chain IDs before mint",
      data: {
        account: account.address,
        baseEthWei: baseEthBalance.toString(),
        baseEthEther: formatUnits(baseEthBalance, 18),
        ethEthWei: ethEthBalance.toString(),
        ethEthEther: formatUnits(ethEthBalance, 18),
        baseChainId,
        ethChainId,
        expectedBaseChainId: baseSepolia.id,
        expectedEthChainId: sepolia.id,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  fetch("http://127.0.0.1:7247/ingest/5d4fb9fa-a73a-4277-b93c-adba9064741f", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Debug-Session-Id": "76da46",
    },
    body: JSON.stringify({
      sessionId: "76da46",
      runId: "pre-fix",
      hypothesisId: "B",
      location: "cctp.ts:mintUSDC:caller-check",
      message: "destinationCaller vs signing account",
      data: {
        account: account.address,
        accountPadded,
        destinationCaller,
        callerMatchesAccount: destinationCaller === accountPadded,
        attestationStatus: attestation?.status,
        hasMessage: !!attestation?.message,
        hasAttestation: !!attestation?.attestation,
        messageLen: attestation?.message?.length,
        attestationLen: attestation?.attestation?.length,
        receiveMessageStateMutability: "view",
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion

  const mintData = encodeFunctionData({
    abi: [
      {
        type: "function",
        name: "receiveMessage",
        stateMutability: "view",
        inputs: [
          { name: "message", type: "bytes" },
          { name: "attestation", type: "bytes" },
        ],
        outputs: [],
      },
    ],
    functionName: "receiveMessage",
    args: [attestation.message, attestation.attestation],
  });

  // #region agent log
  try {
    const gasEstimate = await basePublicClient.estimateGas({
      account: account.address,
      to: BASE_SEPOLIA_MESSAGE_TRANSMITTER,
      data: mintData,
    });
    fetch("http://127.0.0.1:7247/ingest/5d4fb9fa-a73a-4277-b93c-adba9064741f", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Debug-Session-Id": "76da46",
      },
      body: JSON.stringify({
        sessionId: "76da46",
        runId: "pre-fix",
        hypothesisId: "C",
        location: "cctp.ts:mintUSDC:estimateGas",
        message: "estimateGas succeeded",
        data: {
          gasEstimate: gasEstimate.toString(),
          to: BASE_SEPOLIA_MESSAGE_TRANSMITTER,
          dataLen: mintData.length,
        },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
  } catch (estErr: any) {
    fetch("http://127.0.0.1:7247/ingest/5d4fb9fa-a73a-4277-b93c-adba9064741f", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Debug-Session-Id": "76da46",
      },
      body: JSON.stringify({
        sessionId: "76da46",
        runId: "pre-fix",
        hypothesisId: "C",
        location: "cctp.ts:mintUSDC:estimateGas",
        message: "estimateGas failed",
        data: {
          shortMessage: estErr?.shortMessage,
          details: estErr?.details,
          name: estErr?.name,
          causeDetails: estErr?.cause?.details,
          causeShort: estErr?.cause?.shortMessage,
          baseEthWei: baseEthBalance.toString(),
        },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
  }
  try {
    const callResult = await basePublicClient.call({
      account: account.address,
      to: BASE_SEPOLIA_MESSAGE_TRANSMITTER,
      data: mintData,
    });
    fetch("http://127.0.0.1:7247/ingest/5d4fb9fa-a73a-4277-b93c-adba9064741f", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Debug-Session-Id": "76da46",
      },
      body: JSON.stringify({
        sessionId: "76da46",
        runId: "pre-fix",
        hypothesisId: "D",
        location: "cctp.ts:mintUSDC:eth_call",
        message: "eth_call succeeded (simulation)",
        data: {
          data: callResult?.data?.slice?.(0, 66) ?? String(callResult?.data),
        },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
  } catch (callErr: any) {
    fetch("http://127.0.0.1:7247/ingest/5d4fb9fa-a73a-4277-b93c-adba9064741f", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Debug-Session-Id": "76da46",
      },
      body: JSON.stringify({
        sessionId: "76da46",
        runId: "pre-fix",
        hypothesisId: "D",
        location: "cctp.ts:mintUSDC:eth_call",
        message: "eth_call failed (simulation)",
        data: {
          shortMessage: callErr?.shortMessage,
          details: callErr?.details,
          name: callErr?.name,
          causeDetails: callErr?.cause?.details,
          causeShort: callErr?.cause?.shortMessage,
        },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
  }
  // #endregion

  // Send mint transaction to Message Transmitter contract
  const mintTx = await baseClient.sendTransaction({
    to: BASE_SEPOLIA_MESSAGE_TRANSMITTER,
    account,
    data: mintData,
  });

  // #region agent log
  fetch("http://127.0.0.1:7247/ingest/5d4fb9fa-a73a-4277-b93c-adba9064741f", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Debug-Session-Id": "76da46",
    },
    body: JSON.stringify({
      sessionId: "76da46",
      runId: "pre-fix",
      hypothesisId: "E",
      location: "cctp.ts:mintUSDC:sent",
      message: "Mint tx sent",
      data: { mintTx },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion

  console.log(`Mint transaction sent: ${mintTx}`);
}

//  ===== STEP 7: Main =====
/**
 * The main function that orchestrates the complete CCTP transfer process.
 *
 * This function executes all steps in sequence:
 * 1. Approve USDC spending on source chain
 * 2. Burn USDC on source chain using Token Messenger
 * 3. Retrieve attestation from Circle's Attestation Service
 * 4. Mint USDC on destination chain using Message Transmitter
 *
 * @returns The mint transaction hash
 */

async function main() {
  console.log("Starting USDC CCTP transfer...");

  // 1. Approve USDC spending on source chain
  await approveUSDC();

  // 2. Burn USDC on source chain using Token Messenger
  const burnTx = await burnUSDC();

  // 3. Retrieve attestation from Circle's Attestation Service
  const attestation = await retrieveAttestation(burnTx);

  // 4. Mint USDC on destination chain using Message Transmitter
  await mintUSDC(attestation);

  console.log("USDC CCTP transfer completed successfully");
}

main().catch((error) => {
  console.error("Error in CCTP transfer:", error);
  process.exit(1);
});
