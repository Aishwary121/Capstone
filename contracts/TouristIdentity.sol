// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
/// @title Tourist identity integrity registry. Contains no plaintext personal data.
contract TouristIdentity {
 address public immutable issuer;
 struct Identity { bytes32 dataHash; uint64 validFrom; uint64 validUntil; bool revoked; bool exists; }
 mapping(bytes32 => Identity) private identities;
 event IDIssued(bytes32 indexed id, bytes32 dataHash, uint64 validUntil);
 event IDRevoked(bytes32 indexed id);
 modifier onlyIssuer() { require(msg.sender == issuer, "Unauthorized issuer"); _; }
 constructor() { issuer = msg.sender; }
 function issueID(bytes32 id, bytes32 dataHash, uint64 from, uint64 until) external onlyIssuer {
  require(!identities[id].exists, "Already issued"); require(until >= from, "Invalid dates");
  identities[id] = Identity(dataHash, from, until, false, true); emit IDIssued(id, dataHash, until);
 }
 function verifyID(bytes32 id, bytes32 expectedHash) external view returns(bool) {
  Identity memory record = identities[id];
  return record.exists && !record.revoked && record.dataHash == expectedHash && block.timestamp >= record.validFrom && block.timestamp <= record.validUntil;
 }
 function getIDDetails(bytes32 id) external view returns(Identity memory) { return identities[id]; }
 function revokeID(bytes32 id) external onlyIssuer {
  require(identities[id].exists, "Unknown ID"); require(!identities[id].revoked, "Already revoked");
  identities[id].revoked = true; emit IDRevoked(id);
 }
}
