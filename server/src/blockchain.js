import fs from "node:fs";

import path from "node:path";

import ganache from "ganache";

import solc from "solc";

import { BrowserProvider, Contract, ContractFactory, id } from "ethers";

import { DATA, decrypt, hash } from "./config.js";

import { one, query } from "./db.js";

let contract;

let provider;

let queue = Promise.resolve();

const serialized = (fn) => {
  const pending = queue.then(fn);
  queue = pending.catch(() => {});
  return pending;
};

export async function initChain() {
  const source = fs.readFileSync(
    path.resolve("contracts/TouristIdentity.sol"),
    "utf8",
  );

  const compiled = JSON.parse(
    solc.compile(
      JSON.stringify({
        language: "Solidity",
        sources: { "TouristIdentity.sol": { content: source } },
        settings: {
          evmVersion: "shanghai",
          optimizer: { enabled: true, runs: 200 },
          outputSelection: { "*": { "*": ["abi", "evm.bytecode"] } },
        },
      }),
    ),
  );

  const errors = compiled.errors?.filter((e) => e.severity === "error");
  if (errors?.length)
    throw Error(errors.map((e) => e.formattedMessage).join("\n"));

  const artifact = compiled.contracts["TouristIdentity.sol"].TouristIdentity;

  const engine = ganache.provider({
    database: { dbPath: path.join(DATA, "chain") },
    wallet: { deterministic: true },
    chain: { chainId: 1337, hardfork: "shanghai" },
    logging: { quiet: true },
  });

  provider = new BrowserProvider(engine);
  provider.pollingInterval = 100;

  const signer = await provider.getSigner();
  const metadata = await one("SELECT value FROM app_meta WHERE key='chain'");

  if (metadata && (await provider.getCode(metadata.value.address)) !== "0x")
    contract = new Contract(metadata.value.address, artifact.abi, signer);
  else {
    contract = await new ContractFactory(
      artifact.abi,
      artifact.evm.bytecode.object,
      signer,
    ).deploy();
    await contract.waitForDeployment();

    await query(
      "INSERT INTO app_meta(key,value) VALUES('chain',$1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      [JSON.stringify({ address: await contract.getAddress(), chainId: 1337 })],
    );
  }
}

export async function issueIdentity(tourist) {
  return serialized(async () => {
    const key = id(tourist.reference);

    try {
      const existing = await contract.getIDDetails(key);

      if (existing.revoked) {
        await query(
          "UPDATE digital_ids SET status='REVOKED' WHERE tourist_id=$1",
          [tourist.id],
        );
        throw Error("Identity has been revoked.");
      }

      let transactionHash = null;

      if (!existing.exists) {
        const from = Math.floor(
          new Date(
            new Date(tourist.trip_start).toISOString().slice(0, 10) +
              "T00:00:00Z",
          ).getTime() / 1000,
        );

        const until = Math.floor(
          new Date(
            new Date(tourist.trip_end).toISOString().slice(0, 10) +
              "T23:59:59Z",
          ).getTime() / 1000,
        );

        const tx = await contract.issueID(
          key,
          "0x" + tourist.kyc_hash,
          from,
          until,
        );
        await tx.wait();
        transactionHash = tx.hash;
      }

      await query(
        "INSERT INTO digital_ids(tourist_id,chain_key,transaction_hash,contract_address,status,issued_at) VALUES($1,$2,$3,$4,'ACTIVE',now()) ON CONFLICT(tourist_id) DO UPDATE SET transaction_hash=COALESCE(excluded.transaction_hash,digital_ids.transaction_hash),contract_address=excluded.contract_address,status='ACTIVE',issued_at=now(),error=NULL",
        [tourist.id, key, transactionHash, await contract.getAddress()],
      );
    } catch (error) {
      await query(
        "INSERT INTO digital_ids(tourist_id,chain_key,status,error) VALUES($1,$2,'FAILED',$3) ON CONFLICT(tourist_id) DO UPDATE SET status=CASE WHEN digital_ids.status='REVOKED' THEN 'REVOKED' ELSE 'FAILED' END,error=excluded.error",
        [tourist.id, key, "Blockchain issuance failed; retry from ID page."],
      );

      throw error;
    }
  });
}

export async function verifyIdentity(tourist) {
  const key = id(tourist.reference),
    record = await contract.getIDDetails(key);

  const computed = hash(
    JSON.stringify({
      name: tourist.name,
      document: decrypt(tourist.kyc_cipher),
      salt: tourist.kyc_salt,
    }),
  );

  const hashMatches =
    record.dataHash === "0x" + computed && computed === tourist.kyc_hash;

  const from = Math.floor(
    new Date(
      new Date(tourist.trip_start).toISOString().slice(0, 10) + "T00:00:00Z",
    ).getTime() / 1000,
  );

  const until = Math.floor(
    new Date(
      new Date(tourist.trip_end).toISOString().slice(0, 10) + "T23:59:59Z",
    ).getTime() / 1000,
  );

  const datesMatch =
    Number(record.validFrom) === from && Number(record.validUntil) === until;

  const valid =
    hashMatches &&
    datesMatch &&
    (await contract.verifyID(key, "0x" + computed));

  return {
    valid,
    exists: record.exists,
    hashMatches,
    datesMatch,
    revoked: record.revoked,
    validFrom: Number(record.validFrom),
    validUntil: Number(record.validUntil),
    contract: await contract.getAddress(),
    chainId: 1337,
    network: "Local EVM (Ganache)",
    blockNumber: await provider.getBlockNumber(),
  };
}

export async function revokeIdentity(tourist) {
  return serialized(async () => {
    const tx = await contract.revokeID(id(tourist.reference));
    await tx.wait();
    await query(
      "UPDATE digital_ids SET status='REVOKED',revoked_at=now() WHERE tourist_id=$1",
      [tourist.id],
    );
    return tx.hash;
  });
}
