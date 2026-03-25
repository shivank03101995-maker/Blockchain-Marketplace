# DRC Market Network Organization Setup

This document describes the Hyperledger Fabric network setup with 5 organizations configured with specific roles.

## Organizations and Roles

| Organization | Role | MSP ID | Domain |
|-------------|------|-------|--------|
| **MPSEDC** | Network Owner, Orderer, Root CA | MPSEDCMSP | mpsedc.example.com |
| **DTCP** | DRC Issuer & Approver | DTCPMSP | dtcp.example.com |
| **ULBs** | Project Verification | ULBsMSP | ulbs.example.com |
| **Registrar** | Read-only Audit | RegistrarMSP | registrar.example.com |
| **Marketplace** | Trading Execution | MarketplaceMSP | marketplace.example.com |

## Network Configuration

### Orderer Organization
- **MPSEDC** serves as the ordering organization and root CA
- Orderer endpoint: `orderer.mpsedc.example.com:7050`
- MSP ID: `MPSEDCMSP`

### Peer Organizations
All peer organizations are configured with:
- One peer node each
- Full read/write capabilities (except Registrar which is read-only)
- Endorsement capabilities

#### Port Assignments
- **DTCP**: peer0.dtcp.example.com:7051
- **ULBs**: peer0.ulbs.example.com:8051
- **Registrar**: peer0.registrar.example.com:9051
- **Marketplace**: peer0.marketplace.example.com:10051

## Role-Based Policies

### Registrar (Read-only)
The Registrar organization has restricted write capabilities:
- **Readers**: All members (admin, peer, client)
- **Writers**: Admin only (no client write access)
- **Endorsement**: Peer endorsement allowed

### Other Organizations (DTCP, ULBs, Marketplace)
Full read/write/endorsement capabilities:
- **Readers**: All members
- **Writers**: Admin and clients
- **Endorsement**: Peer endorsement

## Starting the Network

To start the network using the `network up` command:

```bash
cd fabric-samples/test-network
./network.sh up
```

This will:
1. Generate crypto material for all 5 organizations using cryptogen
2. Create the genesis block with all organizations
3. Start all peer and orderer nodes

## Using Organizations in Scripts

When using scripts that require organization selection, use:
- `dtcp` or `1` for DTCP
- `ulbs` or `2` for ULBs
- `registrar` or `3` for Registrar
- `marketplace` or `4` for Marketplace

Example:
```bash
# Set environment for DTCP
. scripts/envVar.sh
setGlobals dtcp

# Or use numeric ID
setGlobals 1
```

## Files Modified

1. **Crypto Configuration Files**:
   - `organizations/cryptogen/crypto-config-mpsedc.yaml`
   - `organizations/cryptogen/crypto-config-dtcp.yaml`
   - `organizations/cryptogen/crypto-config-ulbs.yaml`
   - `organizations/cryptogen/crypto-config-registrar.yaml`
   - `organizations/cryptogen/crypto-config-marketplace.yaml`

2. **Network Configuration**:
   - `configtx/configtx.yaml` - Updated with all organizations and policies
   - `network.sh` - Updated to generate crypto for all organizations
   - `compose/compose-test-net.yaml` - Updated with all peer and orderer services
   - `compose/docker/docker-compose-test-net.yaml` - Updated override file
   - `scripts/envVar.sh` - Updated environment variable setup

## Network Architecture

```
┌─────────────────────────────────────────┐
│         MPSEDC (Orderer Org)            │
│  - Network Owner                         │
│  - Orderer Service                       │
│  - Root CA                               │
└─────────────────────────────────────────┘
                    │
        ┌───────────┼───────────┐
        │           │           │
┌───────▼───┐ ┌────▼────┐ ┌───▼────────┐
│   DTCP    │ │   ULBs  │ │  Registrar │
│           │ │         │ │            │
│ DRC Issuer│ │ Project │ │ Read-only  │
│ & Approver│ │ Verify  │ │ Audit      │
└───────────┘ └─────────┘ └────────────┘
        │
┌───────▼────────┐
│  Marketplace   │
│                │
│ Trading Exec   │
└────────────────┘
```

## Notes

- The network uses cryptogen by default for certificate generation
- All organizations are part of the same channel
- Registrar has read-only access as per its role
- The network can be started with `./network.sh up` command (no docker compose needed directly)

