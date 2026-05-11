// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ShieldXProtectionRegistry
/// @notice Stores wallet-signed ShieldX protection intents as lightweight ValueChain proofs.
contract ShieldXProtectionRegistry {
    struct ProtectionProof {
        address user;
        bytes32 planHash;
        uint8 mode;
        uint256 riskScore;
        bytes signature;
        uint256 timestamp;
    }

    event ProtectionRecorded(
        address indexed user,
        bytes32 indexed planHash,
        uint8 indexed mode,
        uint256 riskScore,
        bytes signature,
        uint256 timestamp
    );

    mapping(address => bytes32[]) private userPlanHashes;
    mapping(bytes32 => ProtectionProof) public proofs;

    function recordProtection(bytes32 planHash, uint8 mode, uint256 riskScore, bytes calldata signature) external {
        require(planHash != bytes32(0), "ShieldX: empty plan");
        require(riskScore <= 100, "ShieldX: invalid risk");
        require(signature.length >= 64, "ShieldX: signature required");

        ProtectionProof memory proof = ProtectionProof({
            user: msg.sender,
            planHash: planHash,
            mode: mode,
            riskScore: riskScore,
            signature: signature,
            timestamp: block.timestamp
        });

        proofs[planHash] = proof;
        userPlanHashes[msg.sender].push(planHash);

        emit ProtectionRecorded(msg.sender, planHash, mode, riskScore, signature, block.timestamp);
    }

    function getUserPlanHashes(address user) external view returns (bytes32[] memory) {
        return userPlanHashes[user];
    }
}
