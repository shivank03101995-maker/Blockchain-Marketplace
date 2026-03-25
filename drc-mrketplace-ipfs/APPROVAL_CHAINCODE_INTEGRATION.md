# Approval Chaincode Integration Guide

## Overview
This document describes the integration of the `approval-chaincode` (running on `approval-channel`) with the DRC Marketplace backend and frontend.

## Architecture

### Channels
- **drc-marketplace**: Main marketplace channel with `drc-marketplace-chaincode`
  - Organizations: Marketplace, DTCP, ULBs, MPSEDC
  - Used for: Listing, buying, transferring DRCs
  
- **approval-channel**: Approval workflow channel with `approval-chaincode`
  - Organizations: DTCP, ULBs, MPSEDC
  - Used for: Issuing and approving DRCs

### Workflow

#### Approval Chaincode Workflow (approval-channel)
1. **DTCP Issues DRC**: `IssueDRC(drcId, projectId, amount, description)`
   - Status: `ISSUED`
   - VerificationStatus: `PENDING`
   
2. **ULBs Approves DRC**: `ApproveDRC(drcId, verifiedBy)`
   - Status: `APPROVED`
   - VerificationStatus: `VERIFIED`
   
3. **ULBs Rejects DRC**: `RejectDRC(drcId, verifiedBy, rejectionReason)`
   - Status: `REJECTED`
   - VerificationStatus: `REJECTED`

#### Marketplace Chaincode Workflow (drc-marketplace)
1. **Create DRC**: `CreateDRC(...)` - Creates DRC with status `pending`
2. **Approve L1**: `ApproveL1(drcId, appUserId)` - Status: `approved-l1`
3. **Approve L2**: `ApproveL2(drcId, appUserId)` - Status: `approved-l2`
4. **List for Sale**: `ListForSale(...)` - Status: `listed`

## Integration Points

### Backend Routes (`/api/approval/`)

#### POST `/api/approval/issue-drc`
- **Purpose**: Issue a new DRC on approval-channel (DTCP function)
- **Authentication**: Authority role required
- **Process**:
  1. Upload DRC metadata to IPFS
  2. Issue DRC on approval-chaincode (`IssueDRC`)
  3. Create/update DRC in MongoDB database
  4. Return transaction ID and IPFS hash

**Request Body**:
```json
{
  "drcId": "DRC-001",
  "projectId": "PROJ-001",
  "amount": 10000,
  "description": "Development Rights Certificate"
}
```

#### POST `/api/approval/approve-drc`
- **Purpose**: Approve DRC on approval-channel (ULBs function)
- **Authentication**: Authority role required
- **Process**:
  1. Approve DRC on approval-chaincode (`ApproveDRC`)
  2. Update DRC status in database to `approved-l2` (ready for marketplace)
  3. Return transaction ID

**Request Body**:
```json
{
  "drcId": "DRC-001"
}
```

#### POST `/api/approval/reject-drc`
- **Purpose**: Reject DRC on approval-channel (ULBs function)
- **Authentication**: Authority role required
- **Process**:
  1. Reject DRC on approval-chaincode (`RejectDRC`)
  2. Update DRC status in database to `rejected`
  3. Return transaction ID

**Request Body**:
```json
{
  "drcId": "DRC-001",
  "rejectionReason": "Incomplete documentation"
}
```

#### GET `/api/approval/pending-drcs`
- **Purpose**: Get pending DRCs from approval-chaincode
- **Returns**: List of DRCs with `VerificationStatus: PENDING`

#### GET `/api/approval/all-drcs`
- **Purpose**: Get all DRCs from approval-chaincode
- **Returns**: Complete list of DRCs

#### GET `/api/approval/drc/:drcId`
- **Purpose**: Get specific DRC from approval-chaincode
- **Returns**: DRC details

### Frontend Integration

#### API Service Methods (`src/services/api.js`)
- `issueDRC(drcData)` - Issue DRC on approval-channel
- `approveDRC(drcId)` - Approve DRC on approval-channel
- `rejectDRC(drcId, rejectionReason)` - Reject DRC on approval-channel
- `getPendingDRCs()` - Get pending DRCs
- `getAllApprovalDRCs()` - Get all DRCs from approval-channel
- `getApprovalDRC(drcId)` - Get specific DRC

#### Authority Dashboard (`AuthorityDashboard.jsx`)
- Updated `handleApproveSubmit()` to:
  1. First check if DRC exists on approval-channel
  2. If yes, use approval-chaincode approval
  3. If no, fall back to marketplace-chaincode (L1/L2) approval

- Updated `handleReject()` to:
  1. First check if DRC exists on approval-channel
  2. If yes, use approval-chaincode rejection
  3. If no, fall back to existing rejection endpoint

## MSP Configuration

### Approval Chaincode MSP Selection
The `approvalChaincode.js` utility automatically selects the correct MSP:
- **DTCPMSP**: For issuing operations (`IssueDRC`)
- **ULBsMSP**: For approval/rejection operations (`ApproveDRC`, `RejectDRC`)

The selection is based on the `_approvalOrg` property set in routes:
- `{ ...user, _approvalOrg: 'DTCP' }` → DTCPMSP
- `{ ...user, _approvalOrg: 'ULBs' }` → ULBsMSP

## Connection Profile

The `connection-profile.json` has been updated to include the `approval-channel`:
```json
{
  "channels": {
    "drc-marketplace": { ... },
    "approval-channel": {
      "orderers": ["orderer.mpsedc.example.com"],
      "peers": {
        "peer0.dtcp.example.com": { ... },
        "peer0.ulbs.example.com": { ... }
      }
    }
  }
}
```

## IPFS Integration

All approval operations maintain IPFS integration:
- **Issue DRC**: Uploads DRC metadata to IPFS before blockchain transaction
- **Approve/Reject**: IPFS hash is preserved in database

## Database Synchronization

The MongoDB database maintains synchronization with both chains:
- **approval-channel**: DRCs issued/approved/rejected are stored in MongoDB
- **drc-marketplace**: DRCs listed/bought/transferred are stored in MongoDB

Status mapping:
- Approval-chaincode `ISSUED` → Database `pending`
- Approval-chaincode `APPROVED` → Database `approved-l2`
- Approval-chaincode `REJECTED` → Database `rejected`

## Error Handling

- **Blockchain failures**: Operations fall back to database-only updates
- **IPFS failures**: Operations continue with blockchain transaction
- **Transaction timeouts**: Increased to 600 seconds (10 minutes)

## Testing

### Test Issue DRC
```bash
POST /api/approval/issue-drc
{
  "drcId": "DRC-TEST-001",
  "projectId": "PROJ-001",
  "amount": 10000,
  "description": "Test DRC"
}
```

### Test Approve DRC
```bash
POST /api/approval/approve-drc
{
  "drcId": "DRC-TEST-001"
}
```

### Test Reject DRC
```bash
POST /api/approval/reject-drc
{
  "drcId": "DRC-TEST-001",
  "rejectionReason": "Test rejection"
}
```

## Notes

1. **Dual Chaincode Support**: The system supports both approval-chaincode and marketplace-chaincode workflows
2. **Backward Compatibility**: Existing marketplace-chaincode operations (L1/L2 approval) continue to work
3. **Automatic Fallback**: Frontend automatically falls back to marketplace-chaincode if DRC not found on approval-channel
4. **IPFS Preservation**: All IPFS hashes are preserved across both workflows















