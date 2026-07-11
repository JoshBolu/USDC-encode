import "dotenv/config";
import { createPublicClient, http, formatUnits } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia, baseSepolia } from "viem/chains";

async function main() {
  const pk = process.env.PRIVATE_KEY?.startsWith("0x")
    ? process.env.PRIVATE_KEY
    : `0x${process.env.PRIVATE_KEY}`;
  const account = privateKeyToAccount(pk as `0x${string}`);
  const eth = createPublicClient({ chain: sepolia, transport: http() });
  const base = createPublicClient({ chain: baseSepolia, transport: http() });

  const [baseBal, ethBal, baseId, ethId, baseNonce] = await Promise.all([
    base.getBalance({ address: account.address }),
    eth.getBalance({ address: account.address }),
    base.getChainId(),
    eth.getChainId(),
    base.getTransactionCount({ address: account.address }),
  ]);

  const dest = process.env.RECIPIENT_ADDRESS?.toLowerCase();
  const accountPadded =
    "0x" + account.address.slice(2).toLowerCase().padStart(64, "0");

  const payload = {
    sessionId: "76da46",
    runId: "balance-probe",
    hypothesisId: "A",
    location: "probe-balances.ts:main",
    message: "Direct balance probe without mint",
    data: {
      account: account.address,
      baseEthWei: baseBal.toString(),
      baseEthEther: formatUnits(baseBal, 18),
      ethEthWei: ethBal.toString(),
      ethEthEther: formatUnits(ethBal, 18),
      baseChainId: baseId,
      ethChainId: ethId,
      baseNonce,
      destinationCaller: dest,
      accountPadded,
      callerMatchesAccount: dest === accountPadded,
    },
    timestamp: Date.now(),
  };

  console.log(JSON.stringify(payload, null, 2));
  await fetch(
    "http://127.0.0.1:7247/ingest/5d4fb9fa-a73a-4277-b93c-adba9064741f",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Debug-Session-Id": "76da46",
      },
      body: JSON.stringify(payload),
    }
  ).catch(() => {});
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
