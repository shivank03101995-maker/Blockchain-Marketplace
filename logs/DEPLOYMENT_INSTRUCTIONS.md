# ✅ Next Steps - Chaincode Deployment Instructions

## Summary of Changes Made

### 1. ✅ Backend Routes Fixed (`approval.js`)
- Fixed undefined `issueUser` variable
- Fixed transaction ID retrieval using `transaction.getTransactionId()`
- All blockchain transactions now properly capture transaction IDs

### 2. ✅ Chaincode Updated (`approvalContract.js`)
- Added event emission to `ApproveDRC` function → emits `DRCApproved` event
- Added event emission to `RejectDRC` function → emits `DRCRejected` event
- Events will be visible in blockchain explorer

### 3. ✅ Upgrade Script Updated
- Updated to version 1.3, sequence 4
- Script ready at: `/fabric-samples/test-network/scripts/upgradeApprovalChaincode.sh`

---

## Deployment Steps

### Option 1: Run Script Manually (Recommended)

The script needs to be run from a location with Fabric CLI tools installed. You can:

1. **Ensure Fabric binaries are installed:**
   ```bash
   # Check if peer CLI is available
   which peer
   ```

2. **If peer CLI is not available, install Fabric:**
   ```bash
   # Follow Fabric installation guide
   # Or use Fabric Docker images
   ```

3. **Run the upgrade script:**
   ```bash
   cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network
   ./scripts/upgradeApprovalChaincode.sh
   ```

### Option 2: Use Docker Exec (Alternative)

If you have a CLI container or can exec into a peer container:

```bash
# Exec into a peer container
docker exec -it peer0.dtcp.example.com bash

# Then run commands manually from the script
```

### Option 3: Manual Deployment Steps

If scripts don't work, deploy manually:

```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network

# 1. Set environment
. scripts/envVar.sh
setGlobals dtcp

# 2. Package chaincode
peer lifecycle chaincode package approval.tar.gz \
  --path /home/ssingh1/Desktop/DRC-MarKEt/chaincode/approval-chaincode \
  --lang node \
  --label approval_1.3_events

# 3. Install on DTCP peer
peer lifecycle chaincode install approval.tar.gz

# 4. Install on ULBs peer
setGlobals ulbs
peer lifecycle chaincode install approval.tar.gz

# 5. Get package ID
peer lifecycle chaincode queryinstalled
# Copy the Package ID from output

# 6. Approve for DTCP
setGlobals dtcp
peer lifecycle chaincode approveformyorg \
  -o localhost:7050 \
  --ordererTLSHostnameOverride orderer.mpsedc.example.com \
  --tls --cafile "$ORDERER_CA" \
  --channelID approval-channel \
  --name approval \
  --version 1.3 \
  --package-id <PACKAGE_ID> \
  --sequence 4

# 7. Approve for ULBs
setGlobals ulbs
peer lifecycle chaincode approveformyorg \
  -o localhost:7050 \
  --ordererTLSHostnameOverride orderer.mpsedc.example.com \
  --tls --cafile "$ORDERER_CA" \
  --channelID approval-channel \
  --name approval \
  --version 1.3 \
  --package-id <PACKAGE_ID> \
  --sequence 4

# 8. Commit
setGlobals dtcp
peer lifecycle chaincode commit \
  -o localhost:7050 \
  --ordererTLSHostnameOverride orderer.mpsedc.example.com \
  --tls --cafile "$ORDERER_CA" \
  --channelID approval-channel \
  --name approval \
  --peerAddresses localhost:7051 \
  --tlsRootCertFiles "$PEER0_DTCP_CA" \
  --peerAddresses localhost:8051 \
  --tlsRootCertFiles "$PEER0_ULBS_CA" \
  --version 1.3 \
  --sequence 4
```

---

## Verification After Deployment

### 1. Verify Chaincode Version
```bash
. scripts/envVar.sh
setGlobals dtcp
peer lifecycle chaincode querycommitted --channelID approval-channel --name approval
```

Expected: `Version: 1.3, Sequence: 4`

### 2. Test Approve Action
1. Open frontend → Authority Dashboard
2. Go to "Pending Requests"
3. Click "Approve" on a DRC
4. Check backend logs for transaction ID
5. Check blockchain explorer for new transaction

### 3. Verify in Blockchain Explorer
- Open Hyperledger Explorer
- Select "approval-channel"
- Go to "Transactions" tab
- Look for transactions with events:
  - `DRCApproved` (for approvals)
  - `DRCRejected` (for rejections)

### 4. Check Database
- Verify DRC status is updated
- Verify `blockchainTxId` is stored
- Check transaction history

---

## Current Status

✅ **Code Changes Complete:**
- Backend routes fixed
- Chaincode events added
- Upgrade script updated

⏳ **Pending:**
- Chaincode deployment (requires Fabric CLI)
- Testing approve/reject actions
- Verification in blockchain explorer

---

## Troubleshooting

### If deployment fails:
1. Check Fabric network is running: `docker ps | grep peer`
2. Verify approval-channel exists
3. Check peer logs: `docker logs peer0.dtcp.example.com`
4. Ensure Fabric CLI tools are installed

### If transactions don't appear:
1. Refresh blockchain explorer
2. Check backend logs for errors
3. Verify transaction IDs are being captured
4. Check MongoDB for stored transaction IDs

---

**Ready to Deploy:** ✅ All code changes complete
**Next Action:** Run chaincode deployment script when Fabric CLI is available
