# Approval Chaincode

## Overview
This chaincode handles DRC (Development Rights Certificate) issuance and approval workflow for the approval-channel. DTCP issues DRCs, and ULBs verifies/approves them.

## Channel
- **Channel**: approval-channel
- **Organizations**: MPSEDC, DTCP, ULBs

## Functions

### DRC Management (DTCP)
- `IssueDRC(drcId, projectId, amount, description)` - Issue a new DRC
- `ReadDRC(drcId)` - Read DRC details
- `UpdateDRCStatus(drcId, status)` - Update DRC status

### DRC Approval (ULBs)
- `ApproveDRC(drcId, verifiedBy)` - Approve/verify a DRC
- `RejectDRC(drcId, verifiedBy, rejectionReason)` - Reject a DRC

### Query Functions
- `GetAllDRCs()` - Get all DRCs
- `GetDRCsByStatus(status)` - Get DRCs by status (ISSUED, APPROVED, REJECTED, CANCELLED)
- `GetDRCsByVerificationStatus(verificationStatus)` - Get DRCs by verification status
- `GetDRCsByIssuer(issuer)` - Get DRCs by issuer
- `GetPendingDRCs()` - Get all pending DRCs awaiting approval
- `DRCExists(drcId)` - Check if DRC exists

## DRC Status Flow
1. ISSUED - DRC issued by DTCP, awaiting verification
2. APPROVED - DRC verified and approved by ULBs
3. REJECTED - DRC rejected by ULBs
4. CANCELLED - DRC cancelled

## Usage
```bash
# Initialize ledger
peer chaincode invoke -C approval-channel -n approval -c '{"function":"InitLedger","Args":[]}'

# Issue a DRC (DTCP)
peer chaincode invoke -C approval-channel -n approval -c '{"function":"IssueDRC","Args":["DRC003","PROJ003","30000","Development Rights for Project 003"]}'

# Approve a DRC (ULBs)
peer chaincode invoke -C approval-channel -n approval -c '{"function":"ApproveDRC","Args":["DRC003","ULBs"]}'

# Get pending DRCs
peer chaincode query -C approval-channel -n approval -c '{"function":"GetPendingDRCs","Args":[]}'
```


