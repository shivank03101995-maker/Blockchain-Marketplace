# 🔄 Restart Instructions - Fix Chaincode Error

## Problem
The error `ctx.stub.getBlockHeight is not a function` is occurring because the old chaincode containers are still running with the old code.

## Solution
The old chaincode containers have been stopped. New containers will be automatically created when you invoke the next transaction.

## Steps to Verify Fix

### 1. Verify Chaincode Containers Are Stopped
```bash
docker ps | grep drc-marketplace-chaincode
```
Should show: **No containers** (or new ones will be created on next transaction)

### 2. Restart Backend API (if needed)
```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/drc-mrketplace-ipfs
# Stop current backend (Ctrl+C)
npm start
```

### 3. Create a New DRC
- Go to frontend: http://localhost:5173
- Navigate to "My DRCs" tab
- Click "Create Test DRC"
- Fill in the form and submit

### 4. Check Logs
```bash
tail -f /home/ssingh1/Desktop/DRC-MarKEt/drc-mrketplace-ipfs/logs/backend.log
```

You should see:
- ✅ `DRC metadata uploaded to IPFS: Qm...`
- ✅ `Test DRC created on blockchain by user...`
- ✅ `Test DRC created: DRC-XXX for user... (blockchain: yes, IPFS: yes)`

### 5. Verify on Blockchain Explorer
- Open: http://localhost:8080
- Check the `drc-marketplace` channel
- Look for new transactions

### 6. Verify on IPFS
- Open IPFS Desktop
- Check the Files section
- You should see the DRC metadata

## What Was Fixed

1. ✅ Removed all `getBlockHeight()` calls from chaincode
2. ✅ Stopped old chaincode containers
3. ✅ Updated chaincode to v1.2, sequence 2
4. ✅ Added IPFS upload before blockchain creation

## Expected Behavior

When you create a DRC now:
1. **IPFS**: Metadata uploaded → Hash returned
2. **Blockchain**: CreateDRC transaction succeeds → txId returned
3. **Database**: DRC saved with both IPFS hash and blockchain txId
4. **Frontend**: DRC appears immediately

## If Error Persists

If you still see `getBlockHeight` error:

1. **Check if new containers were created**:
   ```bash
   docker ps | grep drc-marketplace-chaincode
   ```

2. **Force restart all chaincode containers**:
   ```bash
   docker stop $(docker ps -q --filter "name=drc-marketplace-chaincode")
   docker rm $(docker ps -aq --filter "name=drc-marketplace-chaincode")
   ```

3. **Verify chaincode file**:
   ```bash
   cd /home/ssingh1/Desktop/DRC-MarKEt/chaincode/drc-marketplace-chaincode
   grep -n "getBlockHeight" lib/marketplaceContract.js
   ```
   Should return: **No matches found**

4. **Re-deploy chaincode** (if needed):
   ```bash
   cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network
   bash scripts/upgradeDRCMarketplaceChaincode.sh
   ```

---

**Status**: Old containers stopped. New containers will be created automatically on next transaction.

