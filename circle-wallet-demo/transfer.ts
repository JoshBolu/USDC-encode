import "dotenv/config";
import { initiateDeveloperControlledWalletsClient } from "@circle-fin/developer-controlled-wallets";

// initiate the client
const client = initiateDeveloperControlledWalletsClient({
  apiKey: process.env.ENCODE_CIRCLE_WALLET_DEMO ?? "",
  entitySecret: process.env.ENTITY_SECRET ?? "",
});

const WALLET_A_ID = process.env.WALLET_A_ID ?? "";
const WALLET_B_ADDRESS = process.env.WALLET_B_ADDRESS ?? "";
const CHAIN = "ETH-SEPOLIA";

const response = await client.getWalletTokenBalance({
  id: WALLET_A_ID,
});

console.log(response.data?.tokenBalances);

const USDC_TOKEN_ID = process.env.USDC_TOKEN_ID ?? "";

const transfer = await client.createTransaction({
  walletId: WALLET_A_ID,
  tokenId: USDC_TOKEN_ID,
  amount: ["1"],
  destinationAddress: WALLET_B_ADDRESS,
  fee: {
    type: "level",
    config: { feeLevel: "HIGH" },
  },
});

console.log("Transfer Submitted (id): ", transfer.data?.id);

let state = "INITIATED";
let tx_hash = "";

while (state !== "CONFIRMED") {
  const { data } = await client.getTransaction({ id: transfer.data?.id! });
  state = data?.transaction?.state!;
  tx_hash = data?.transaction?.txHash!;
  if (state !== "CONFIRMED") {
    console.log("_status", state);
    await new Promise((r) => setTimeout(r, 1000));
  }
}

console.log("Transfer Confirmed, (tx_hash): ", tx_hash);
