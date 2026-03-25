# Nodes Discovery Fix ✅

## Issue
The explorer was only showing 1 node (peer0.dtcp.example.com) instead of all 4 peers in the network.

## Root Cause
1. **Discovery was disabled** - The explorer wasn't using Fabric discovery service
2. **Limited discovery targets** - Discovery was only querying from peers in the client's organization (DTCPMSP), missing peers from other organizations

## Fixes Applied

### 1. ✅ Re-enabled Discovery
- Changed `discovery.enabled` from `false` to `true` in `FabricGateway.ts`
- This allows the explorer to use Fabric's discovery service to find all peers

### 2. ✅ Enhanced Discovery Targets
- Modified `getDiscoveryServiceTarget()` to use peers from **ALL organizations**, not just the client's organization
- Now queries from:
  - peer0.dtcp.example.com (DTCPMSP)
  - peer0.ulbs.example.com (ULBsMSP)
  - peer0.marketplace.example.com (MarketplaceMSP)
  - peer0.registrar.example.com (RegistrarMSP)

## Expected Results

After restarting the explorer, you should see:
- ✅ **4 nodes** in the dashboard (instead of 1)
- ✅ All peers from all organizations discovered
- ✅ Peer status showing for all peers

## Files Modified
1. `app/platform/fabric/gateway/FabricGateway.ts`
   - Re-enabled discovery (`enabled: true`)
   - Enhanced `getDiscoveryServiceTarget()` to use all organizations

## Next Steps

1. **Restart the explorer:**
   ```bash
   cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/blockchain-explorer
   # Stop current process
   pkill -f "node.*main.js"
   # Start explorer
   npm start
   ```

2. **Wait for discovery to complete** (may take 30-60 seconds)

3. **Refresh the browser** at http://localhost:8080

4. **Check the dashboard** - You should now see 4 nodes instead of 1

## Network Peers
- peer0.dtcp.example.com:7051 (DTCPMSP)
- peer0.ulbs.example.com:8051 (ULBsMSP)
- peer0.marketplace.example.com:10051 (MarketplaceMSP)
- peer0.registrar.example.com:9051 (RegistrarMSP)












