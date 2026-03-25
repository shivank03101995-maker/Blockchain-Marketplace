# Chaincode Upgrade Guide - Marketplace Chaincode

## Overview
This guide explains how to safely upgrade the `drc-marketplace-chaincode` with new features while maintaining backward compatibility.

## Current Status
- **Chaincode Name**: `drc-marketplace-chaincode`
- **Current Version**: 1.2
- **Current Sequence**: 3
- **Channel**: `drc-marketplace`
- **Organizations**: DTCP, ULBs, Marketplace

## Upgrade Details
- **New Version**: 1.2 (same version for compatibility)
- **New Sequence**: 4 (incremented for upgrade)
- **Upgrade Type**: Non-breaking upgrade (backward compatible)

## New Features Added
1. **Listing After L1 Approval**: DRCs can now be listed after L1 approval (previously required L2)
2. **Transfer Certificate Generation**: New function `GenerateTransferCertificate()` for L2 authority
3. **Enhanced Purchase Flow**: Automatic transfer certificate generation after purchase approval

## Prerequisites
- ✅ Fabric network is running
- ✅ All peer nodes are accessible
- ✅ Chaincode source code updated with new functions
- ✅ Chaincode compiles successfully (verified)

## Upgrade Steps

### Step 1: Verify Current Deployment
Check the current chaincode status:
```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network
. scripts/envVar.sh
setGlobals dtcp
peer lifecycle chaincode querycommitted --channelID drc-marketplace --name drc-marketplace-chaincode
```

Expected output should show: `Version: 1.2, Sequence: 3`

### Step 2: Backup Current State (Optional but Recommended)
```bash
# Backup chaincode package if exists
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network
if [ -f drc-marketplace-chaincode.tar.gz ]; then
  cp drc-marketplace-chaincode.tar.gz drc-marketplace-chaincode.tar.gz.backup
fi
```

### Step 3: Verify Chaincode Compiles
```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/chaincode/drc-marketplace-chaincode
npm install  # Ensure dependencies are installed
node -e "require('./lib/marketplaceContract.js'); console.log('✅ Chaincode compiles successfully')"
```

### Step 4: Run Upgrade Script
```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network
./scripts/upgradeDRCMarketplaceChaincode.sh
```

The script will:
1. Package the chaincode
2. Install on all peers (DTCP, ULBs, Marketplace)
3. Approve chaincode definition for all organizations
4. Check commit readiness
5. Commit the chaincode definition
6. Verify the upgrade

### Step 5: Verify Upgrade Success
After the script completes, verify the upgrade:
```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network
. scripts/envVar.sh
setGlobals dtcp
peer lifecycle chaincode querycommitted --channelID drc-marketplace --name drc-marketplace-chaincode
```

Expected output: `Version: 1.2, Sequence: 4`

### Step 6: Test New Functionality
1. **Test Listing After L1**:
   - Create a DRC
   - Approve at L1
   - Try to list the DRC (should succeed)

2. **Test Transfer Certificate**:
   - Complete a purchase approval as L2 authority
   - Verify transfer certificate is generated
   - Check blockchain for `TransferCertificateGenerated` event

## Rollback Plan (If Needed)

If something goes wrong, you can rollback by:
1. Stopping the network
2. Restoring from backup
3. Redeploying previous sequence

However, since this is a non-breaking upgrade, rollback should not be necessary.

## Troubleshooting

### Issue: Chaincode installation fails
**Solution**: Check that:
- Network is running (`docker ps` should show all containers)
- Peer nodes are accessible
- Chaincode path is correct

### Issue: Approval fails
**Solution**: Check that:
- All organizations have admin certificates
- TLS certificates are valid
- Orderer is accessible

### Issue: Commit fails
**Solution**: Check that:
- All organizations have approved
- Commit readiness check passes
- Network connectivity is stable

### Issue: New functions not available
**Solution**: 
- Verify sequence was incremented
- Check chaincode container logs: `docker logs -f <chaincode-container>`
- Restart chaincode containers if needed

## What Changed in the Code

### Chaincode (`marketplaceContract.js`)
1. **ListForSale()**: Now accepts `approved-l1` status (line 141)
2. **GenerateTransferCertificate()**: New function added (line 509)

### Backend (`routes/approval.js`)
1. Purchase approval now requires L2 authority
2. Automatic transfer certificate generation after purchase

### Database Model (`models/DRC.js`)
1. Added `transferCertificate` field
2. Added `transfer-certificate-generated` transaction type

## Compatibility Notes

✅ **Backward Compatible**: 
- Existing DRCs continue to work
- All existing functions remain unchanged
- No data migration required

✅ **Non-Breaking Changes**:
- Listing validation relaxed (L1 OR L2)
- New optional function added
- No changes to existing function signatures

## Post-Upgrade Checklist

- [ ] Verify chaincode is at sequence 4
- [ ] Test listing after L1 approval
- [ ] Test purchase approval flow
- [ ] Verify transfer certificate generation
- [ ] Check blockchain explorer for new transactions
- [ ] Monitor logs for any errors
- [ ] Test existing functionality still works

## Support

If you encounter any issues:
1. Check chaincode container logs
2. Verify network connectivity
3. Check peer logs for errors
4. Review the upgrade script output

## Success Criteria

✅ Upgrade is successful when:
- Chaincode version shows 1.2, sequence 4
- All peers have the new chaincode installed
- New functions are callable
- Existing functionality still works
- No errors in logs

---

**Status**: Ready for deployment
**Risk Level**: Low (non-breaking upgrade)
**Estimated Time**: 5-10 minutes



