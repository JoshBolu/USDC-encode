import "dotenv/config";
import { registerEntitySecretCiphertext } from "@circle-fin/developer-controlled-wallets";
import fs from "fs";

(async () => {
  const apiKey = process.env.ENCODE_CIRCLE_WALLET_DEMO ?? "";
  const entitySecret = process.env.ENTITY_SECRET ?? "";

  const response = await registerEntitySecretCiphertext({
    apiKey,
    entitySecret,
    recoveryFileDownloadPath: ".",
  });

  fs.writeFileSync("recovery_file.dat", response.data?.recoveryFile ?? "");

  console.log("Entity secret registered and revory file saved");
})();
