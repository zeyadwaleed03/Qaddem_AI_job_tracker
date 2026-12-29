import { Database } from "../database";
import { hashPassword, validCredentials } from "./password";
import { readFileSync } from "node:fs";

async function provision() {
  const db = new Database();
  try {
    const input = JSON.parse(readFileSync(0, "utf8"));
    const { email, password } = input;
    if (!validCredentials(email, password) || typeof password !== "string") {
      throw new Error("Invalid email or password length");
    }
    await db.owner.create({ data: { singleton: 1, email: email.trim().toLowerCase(), passwordHash: await hashPassword(password) } });
    console.log("Owner provisioned.");
  } finally {
    await db.$disconnect();
  }
}

provision().catch(() => {
  console.error("Provisioning failed. Check input and whether an owner already exists.");
  process.exitCode = 1;
});
