# Approval Chaincode Upgrade Guide

## Overview
This guide explains how to upgrade the approval-chaincode to version 1.2 with purchase request functionality.

## Current Status
- **Current Version**: 1.1
- **Current Sequence**: 2
- **Channel**: approval-channel
- **Organizations**: DTCP, ULBs

## Upgrade Details
- **New Version**: 1.2
- **New Sequence**: 3
- **New Functions**: Purchase request management

## Prerequisites
1. Fabric network must be running
2. Approval-channel must exist
3. Current approval-chaincode (v1.1) must be deployed
4. All peers (DTCP, ULBs) must be running

## Upgrade Steps

### Step 1: Navigate to Test Network
```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network
```

### Step 2: Run Upgrade Script
```bash
./scripts/upgradeApprovalChaincode.sh
```

The script will:
1. Package the updated chaincode
2. Install on DTCP and ULBs peers
3. Approve chaincode definition for both organizations
4. Check commit readiness
5. Commit the chaincode definition
6. Verify deployment

### Step 3: Verify Upgrade
After the script completes, verify the upgrade:

```bash
# Set environment for DTCP
. scripts/envVar.sh
setGlobals dtcp

# Query committed chaincode
peer lifecycle chaincode querycommitted --channelID approval-channel --name approval
```

Expected output:
```
Committed chaincode definition for chaincode 'approval' on channel 'approval-channel':
Version: 1.2, Sequence: 3, Endorsement Plugin: escc, Validation Plugin: vscc
```

## New Functions Available

### Purchase Request Functions
1. **RequestPurchaseDRC(drcId, buyerAppUserId, sellerAppUserId, price)**
   - Creates a purchase request on approval-channel
   - Returns purchase request ID

2. **ApprovePurchaseDRC(purchaseRequestId, verifiedBy)**
   - Approves a purchase request
   - Emits PurchaseApproved event

3. **RejectPurchaseDRC(purchaseRequestId, verifiedBy, rejectionReason)**
   - Rejects a purchase request
   - Emits PurchaseRejected event

4. **ReadPurchaseRequest(purchaseRequestId)**
   - Reads a purchase request by ID

5. **GetPendingPurchaseRequests()**
   - Returns all pending purchase requests

6. **GetAllPurchaseRequests()**
   - Returns all purchase requests

7. **GetPurchaseRequestsByBuyer(buyerAppUserId)**
   - Returns purchase requests for a specific buyer

## Testing New Functions

### Test Request Purchase
```bash
peer chaincode invoke \
  -C approval-channel \
  -n approval \
  -c '{"function":"RequestPurchaseDRC","Args":["DRC-001","buyer123","seller456","100000"]}'
```

### Test Approve Purchase
```bash
peer chaincode invoke \
  -C approval-channel \
  -n approval \
  -c '{"function":"ApprovePurchaseDRC","Args":["PURCHASE-DRC-001-1234567890","ULBs"]}'
```

### Test Get Pending Purchases
```bash
peer chaincode query \
  -C approval-channel \
  -n approval \
  -c '{"function":"GetPendingPurchaseRequests","Args":[]}'
```

## Rollback (If Needed)

If you need to rollback to version 1.1:

1. The previous version (1.1) remains available
2. You can query it using:
   ```bash
   peer lifecycle chaincode querycommitted --channelID approval-channel --name approval
   ```
3. To rollback, you would need to upgrade again with version 1.1 and sequence 4

## Important Notes

1. **Backward Compatibility**: All existing functions (IssueDRC, ApproveDRC, RejectDRC, etc.) remain unchanged
2. **No Data Loss**: Existing DRCs on approval-channel are not affected
3. **Same Chaincode**: Uses the same approval-chaincode, just upgraded version
4. **No Breaking Changes**: All existing integrations continue to work

## Troubleshooting

### Error: Chaincode already installed
- This is normal if upgrading. The script handles this gracefully.

### Error: Already approved
- The script checks for this and skips if already approved.

### Error: Commit failed
- Check that both DTCP and ULBs have approved
- Verify network connectivity
- Check orderer logs

## Verification Checklist

- [ ] Script runs without errors
- [ ] Chaincode version shows 1.2
- [ ] Sequence shows 3
- [ ] Both DTCP and ULBs show approval
- [ ] Can query new functions
- [ ] Existing functions still work
- [ ] Blockchain explorer shows new transactions

## Post-Upgrade

After successful upgrade:
1. Test purchase request workflow end-to-end
2. Verify transactions appear in blockchain explorer
3. Test backend API endpoints
4. Verify frontend can display purchase requests















