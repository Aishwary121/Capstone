import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ganache from "ganache";
import solc from "solc";
import { BrowserProvider, ContractFactory, id } from "ethers";
test("contract enforces issuer, duplicate prevention, hash verification and revocation", async () => {
  const source = fs.readFileSync("contracts/TouristIdentity.sol", "utf8");
  const output = JSON.parse(
    solc.compile(
      JSON.stringify({
        language: "Solidity",
        sources: { "TouristIdentity.sol": { content: source } },
        settings: {
          evmVersion: "shanghai",
          outputSelection: { "*": { "*": ["abi", "evm.bytecode"] } },
        },
      }),
    ),
  );
  const artifact = output.contracts["TouristIdentity.sol"].TouristIdentity;
  const engine = ganache.provider({
    chain: { hardfork: "shanghai" },
    logging: { quiet: true },
  });
  try {
    const p = new BrowserProvider(engine);
    p.pollingInterval = 50;
    const issuer = await p.getSigner(0),
      stranger = await p.getSigner(1);
    const c = await new ContractFactory(
      artifact.abi,
      artifact.evm.bytecode.object,
      issuer,
    ).deploy();
    await c.waitForDeployment();
    const key = id("TEST-1"),
      digest = id("salted-personal-data"),
      now = Math.floor(Date.now() / 1000);
    await assert.rejects(
      c.connect(stranger).issueID(key, digest, now - 60, now + 3600),
    );
    await (await c.issueID(key, digest, now - 60, now + 3600)).wait();
    assert.equal(await c.verifyID(key, digest), true);
    assert.equal(await c.verifyID(key, id("altered-data")), false);
    await assert.rejects(c.issueID(key, digest, now - 60, now + 3600));
    await assert.rejects(c.connect(stranger).revokeID(key));
    await (await c.revokeID(key)).wait();
    assert.equal(await c.verifyID(key, digest), false);
    await (
      await c.issueID(id("FUTURE"), digest, now + 3600, now + 7200)
    ).wait();
    assert.equal(await c.verifyID(id("FUTURE"), digest), false);
  } finally {
    await engine.disconnect();
  }
});
