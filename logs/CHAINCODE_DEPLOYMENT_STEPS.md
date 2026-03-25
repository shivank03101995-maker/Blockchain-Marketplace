# Chaincode Deployment Steps

## Overview
This guide walks through deploying the updated approval-chaincode with event emissions for blockchain explorer visibility.

## Prerequisites
- ✅ Fabric network is running
- ✅ Approval-channel exists
- ✅ Current approval-chaincode (v1.2) is deployed
- ✅ All peers (DTCP, ULBs) are running

## Step 1: Verify Chaincode Changes

The following changes have been made to `/chaincode/approval-chaincode/lib/approvalContract.js`:

1. ✅ Added event emission to `ApproveDRC` function:
   ```javascript
   ctx.stub.setEvent('DRCApproved', Buffer.from(JSON.stringify({
       eventType: 'DRCApproved',
       drcId: drcId,
       verifiedBy: verifiedBy,
       txId: ctx.stub.getTxID(),
       timestamp: isoTime
   })));
   ```

2. ✅ Added event emission to `RejectDRC` function:
   ```javascript
   ctx.stub.setEvent('DRCRejected', Buffer.from(JSON.stringify({
       eventType: 'DRCRejected',
       drcId: drcId,
       verifiedBy: verifiedBy,
       rejectionReason: rejectionReason,
       txId: ctx.stub.getTxID(),
       timestamp: isoTime
   })));
   ```

## Step 2: Deploy Updated Chaincode

Run the upgrade script:

```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network
./scripts/upgradeApprovalChaincode.sh
```

The script will:
1. Package the updated chaincode (v1.3, sequence 4)
2. Install on DTCP and ULBs peers
3. Approve chaincode definition for both organizations
4. Check commit readiness
5. Commit the chaincode definition
6. Verify deployment

## Step 3: Verify Deployment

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
Version: 1.3, Sequence: 4, Endorsement Plugin: escc, Validation Plugin: vscc
```

## Step 4: Test Approve/Reject Actions

1. **From Frontend:**
   - Log in as Authority user
   - Go to "Pending Requests"
   - Click "Approve" or "Reject" on a DRC

2. **Verify in Blockchain Explorer:**
   - Open Hyperledger Explorer
   - Select "approval-channel"
   - Go to "Transactions" tab
   - You should see new transactions with:
     - Event: `DRCApproved` or `DRCRejected`
     - Transaction ID
     - Timestamp

3. **Verify in Database:**
   - Check MongoDB for updated DRC status
   - Verify `blockchainTxId` is stored
   - Check transaction history

## Step 5: Monitor Logs

Watch backend logs for transaction confirmations:

```bash
# In backend terminal
# You should see logs like:
# "DRC DRC-005 approved on approval-chaincode by user@example.com, txId: abc123..."
```

## Troubleshooting

### If deployment fails:
1. Check peer logs: `docker logs peer0.dtcp.example.com`
2. Check orderer logs: `docker logs orderer.mpsedc.example.com`
3. Verify network is running: `docker ps | grep peer`

### If transactions don't appear in explorer:
1. Refresh explorer page
2. Check explorer logs: `docker logs explorer`
3. Verify explorer connection profile includes approval-channel

### If transaction IDs are not captured:
1. Check backend logs for errors
2. Verify `getTransactionId()` is being called correctly
3. Check MongoDB for stored transaction IDs

## Expected Results

After successful deployment:
- ✅ Approve/Reject actions create blockchain transactions
- ✅ Transactions appear in blockchain explorer
- ✅ Transaction IDs are stored in database
- ✅ Events are emitted and visible in explorer
- ✅ DRC status is updated correctly

---

**Date:** 2026-01-06
**Version:** 1.3
**Sequence:** 4
