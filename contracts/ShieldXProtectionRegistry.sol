// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ShieldXProtectionRegistry
/// @notice Stores wallet-signed ShieldX protection intents as lightweight ValueChain proofs.
contract ShieldXProtectionRegistry {
    bytes32 private constant EIP712_DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant PROTECTION_INTENT_TYPEHASH =
        keccak256("ProtectionIntent(address wallet,uint8 mode,uint256 riskScore,bytes32 planHash,uint256 timestamp)");
    bytes32 private constant NAME_HASH = keccak256("ShieldX Protection");
    bytes32 private constant VERSION_HASH = keccak256("1");
    uint256 private constant SECP256K1_HALF_ORDER =
        0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0;
    uint256 public constant MAX_SIGNATURE_AGE = 10 minutes;
    uint256 public constant MAX_CLOCK_SKEW = 1 minutes;

    struct ProtectionProof {
        address user;
        bytes32 planHash;
        uint8 mode;
        uint256 riskScore;
        uint256 signedAt;
        bytes signature;
        uint256 timestamp;
    }

    event ProtectionRecorded(
        address indexed user,
        bytes32 indexed planHash,
        uint8 indexed mode,
        uint256 riskScore,
        uint256 signedAt,
        bytes signature,
        uint256 timestamp
    );

    mapping(address => bytes32[]) private userPlanHashes;
    mapping(bytes32 => ProtectionProof) public proofs;

    function recordProtection(
        bytes32 planHash,
        uint8 mode,
        uint256 riskScore,
        uint256 signedAt,
        bytes calldata signature
    ) external {
        require(planHash != bytes32(0), "ShieldX: empty plan");
        require(mode >= 1 && mode <= 3, "ShieldX: invalid mode");
        require(riskScore <= 100, "ShieldX: invalid risk");
        require(signedAt != 0, "ShieldX: invalid timestamp");
        require(signedAt <= block.timestamp + MAX_CLOCK_SKEW, "ShieldX: future timestamp");
        require(signedAt + MAX_SIGNATURE_AGE >= block.timestamp, "ShieldX: expired timestamp");
        require(proofs[planHash].user == address(0), "ShieldX: plan exists");
        require(_recoverSigner(_intentDigest(msg.sender, mode, riskScore, planHash, signedAt), signature) == msg.sender, "ShieldX: invalid signature");

        ProtectionProof memory proof = ProtectionProof({
            user: msg.sender,
            planHash: planHash,
            mode: mode,
            riskScore: riskScore,
            signedAt: signedAt,
            signature: signature,
            timestamp: block.timestamp
        });

        proofs[planHash] = proof;
        userPlanHashes[msg.sender].push(planHash);

        emit ProtectionRecorded(msg.sender, planHash, mode, riskScore, signedAt, signature, block.timestamp);
    }

    function getUserPlanHashes(address user) external view returns (bytes32[] memory) {
        return userPlanHashes[user];
    }

    function _intentDigest(
        address user,
        uint8 mode,
        uint256 riskScore,
        bytes32 planHash,
        uint256 signedAt
    ) private view returns (bytes32) {
        bytes32 structHash = keccak256(abi.encode(PROTECTION_INTENT_TYPEHASH, user, mode, riskScore, planHash, signedAt));
        return keccak256(abi.encodePacked("\x19\x01", _domainSeparator(), structHash));
    }

    function _domainSeparator() private view returns (bytes32) {
        return keccak256(abi.encode(EIP712_DOMAIN_TYPEHASH, NAME_HASH, VERSION_HASH, block.chainid, address(this)));
    }

    function _recoverSigner(bytes32 digest, bytes calldata signature) private pure returns (address) {
        require(signature.length == 65, "ShieldX: bad signature length");

        bytes32 r;
        bytes32 s;
        uint8 v;

        assembly {
            r := calldataload(signature.offset)
            s := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }

        if (v < 27) {
            v += 27;
        }

        require(v == 27 || v == 28, "ShieldX: bad signature v");
        require(uint256(s) <= SECP256K1_HALF_ORDER, "ShieldX: bad signature s");

        address signer = ecrecover(digest, v, r, s);
        require(signer != address(0), "ShieldX: bad signature");
        return signer;
    }
}
