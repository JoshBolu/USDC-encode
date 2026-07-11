import "dotenv/config";
import { initiateDeveloperControlledWalletsClient } from "@circle-fin/developer-controlled-wallets";

const client = initiateDeveloperControlledWalletsClient({
  apiKey: process.env.ENCODE_CIRCLE_WALLET_DEMO ?? "",
  entitySecret: process.env.ENTITY_SECRET ?? "",
});

console.log("SDK initialised");

const walletSet = await client.createWalletSet({
  name: "Demo Wallet Set",
});

const wallets = await client.createWallets({
  blockchains: ["ETH-SEPOLIA"],
  count: 2,
  accountType: "SCA",
  walletSetId: walletSet.data?.walletSet.id!,
});

const walletA = wallets.data?.wallets[0];
const walletB = wallets.data?.wallets[1];

console.log("WalletA id: ", walletA?.id);
console.log("WalletA address: ", walletA?.address);
console.log("WalletB id: ", walletB?.id);
console.log("WalletB address: ", walletB?.address);
