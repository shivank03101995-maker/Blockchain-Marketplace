# Blockchain Explorer Error Fix

## Issue
The explorer fails to start with error:
```
Failed to create wallet, please check the configuration, and valid file paths: {}
```

## Root Cause
The connection profile was overwritten with a default template that had:
1. Wrong paths (`/fabric-path/` placeholder)
2. Wrong organization names (`Org1MSP` instead of `DTCPMSP`, etc.)
3. Wrong channel names (`mychannel` instead of actual channels)

## Fix Applied

### 1. Updated Connection Profile
File: `app/platform/fabric/connection-profile/test-network.json`

**Changes:**
- ✅ Fixed all certificate paths to use actual absolute paths
- ✅ Updated organization from `Org1MSP` to `DTCPMSP`
- ✅ Updated channels to match actual network:
  - `drc-marketplace`
  - `approval-channel`
  - `audit-channel`
- ✅ Added all organizations: DTCPMSP, ULBsMSP, MarketplaceMSP, RegistrarMSP, MPSEDCMSP
- ✅ Updated all peer URLs and TLS certificate paths
- ✅ Set `enableAuthentication: true` (required when using admin credentials)

### 2. Configuration Verified
- ✅ Database configuration: PostgreSQL on port 5432
- ✅ Certificate files exist and are readable
- ✅ Network is running and accessible
- ✅ Path resolution works correctly

## Current Status

The connection profile is now correctly configured. However, there's still an error during startup that needs investigation. The error object shows `{}` which suggests the actual error is being masked.

## Next Steps to Debug

1. **Check if database is set up:**
   ```bash
   cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/blockchain-explorer
   bash setup-database.sh
   ```

2. **Try starting with verbose logging:**
   ```bash
   LOG_LEVEL_APP=debug LOG_LEVEL_CONSOLE=debug npm start
   ```

3. **Check if the issue is with gateway connection:**
   - Verify Fabric network is running: `docker ps | grep peer`
   - Verify ports are accessible: `nc -zv localhost 7050`

## Files Modified
- `app/platform/fabric/connection-profile/test-network.json` - Fixed all paths and configuration

## Configuration Summary
- **Client Organization**: DTCPMSP
- **Admin User**: exploreradmin
- **Admin Password**: exploreradminpw
- **Channels**: drc-marketplace, approval-channel, audit-channel
- **Peers**: 
  - peer0.dtcp.example.com:7051
  - peer0.ulbs.example.com:8051
  - peer0.marketplace.example.com:10051
  - peer0.registrar.example.com:9051
- **Orderer**: orderer.mpsedc.example.com:7050












