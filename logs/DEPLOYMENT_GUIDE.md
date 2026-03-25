# Chaincode Deployment Guide

## Overview

The `drc-marketplace-chaincode` has been updated with all backend API operations. This guide explains how to deploy the updated chaincode.

## Prerequisites

- Fabric network running
- Chaincode already deployed (we're upgrading, not installing new)
- Access to peer nodes
- Chaincode package tools available

## Current Chaincode Status

- **Name**: `drc-marketplace-chaincode`
- **Version**: Currently v1.1 (needs upgrade to v1.2 or v2.0)
- **Channel**: `drc-marketplace`
- **Path**: `/home/ssingh1/Desktop/DRC-MarKEt/chaincode/drc-marketplace-chaincode`

## Deployment Steps

### Step 1: Package the Chaincode

```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/chaincode/drc-marketplace-chaincode

# Install dependencies (if not done)
npm install

# Verify the chaincode compiles
node -e "require('./lib/marketplaceContract.js')"
```

### Step 2: Upgrade Chaincode

**Option A: Using Fabric CLI (if you have deployment scripts)**

```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network

# Set environment variables
export CHANNEL_NAME=drc-marketplace
export CC_NAME=drc-marketplace-chaincode
export CC_VERSION=1.2
export CC_SRC_PATH=../../chaincode/drc-marketplace-chaincode

# Package chaincode
peer lifecycle chaincode package ${CC_NAME}.tar.gz \
  --path ${CC_SRC_PATH} \
  --lang node \
  --label ${CC_NAME}_${CC_VERSION}

# Install on all peers
# (Repeat for each organization's peer)
peer lifecycle chaincode install ${CC_NAME}.tar.gz

# Approve for your organization
peer lifecycle chaincode approveformyorg \
  -o orderer.mpsedc.example.com:7050 \
  --channelID ${CHANNEL_NAME} \
  --name ${CC_NAME} \
  --version ${CC_VERSION} \
  --package-id <PACKAGE_ID> \
  --sequence 2 \
  --tls \
  --cafile <ORDERER_CA>

# Commit (after all orgs approve)
peer lifecycle chaincode commit \
  -o orderer.mpsedc.example.com:7050 \
  --channelID ${CHANNEL_NAME} \
  --name ${CC_NAME} \
  --version ${CC_VERSION} \
  --sequence 2 \
  --tls \
  --cafile <ORDERER_CA> \
  --peerAddresses peer0.marketplace.example.com:10051 \
  --tlsRootCertFiles <TLS_CERT>
```

**Option B: Using Your Existing Deployment Script**

If you have a deployment script, use it with the updated chaincode path.

### Step 3: Verify Deployment

```bash
# Query chaincode version
peer lifecycle chaincode querycommitted \
  --channelID drc-marketplace \
  --name drc-marketplace-chaincode

# Test a function
peer chaincode query -C drc-marketplace \
  -n drc-marketplace-chaincode \
  -c '{"function":"GetAllDRCs","Args":[]}'
```

## Testing the New Functions

### 1. Test CreateDRC
```bash
peer chaincode invoke -C drc-marketplace \
  -n drc-marketplace-chaincode \
  -c '{
    "function":"CreateDRC",
    "Args":[
      "DRC-TEST-001",
      "{\"status\":\"approved-l2\",\"currentOwner\":\"user1\",\"appUserId\":\"user1\",\"zone\":\"Residential\",\"fsi\":2.5,\"area\":1000,\"location\":\"Test\",\"ipfsHash\":\"QmTest\"}"
    ]
  }'
```

### 2. Test ListForSale
```bash
peer chaincode invoke -C drc-marketplace \
  -n drc-marketplace-chaincode \
  -c '{
    "function":"ListForSale",
    "Args":["DRC-TEST-001","100000","QmListingHash","user1"]
  }'
```

### 3. Test Query Functions
```bash
# Get listed DRCs
peer chaincode query -C drc-marketplace \
  -n drc-marketplace-chaincode \
  -c '{"function":"GetListedDRCs","Args":["sell"]}'

# Get DRC by owner
peer chaincode query -C drc-marketplace \
  -n drc-marketplace-chaincode \
  -c '{"function":"GetDRCsByOwner","Args":["user1"]}'
```

## Backend API Testing

After deployment, test via API:

### 1. Create Test DRC
```bash
curl -X POST http://localhost:3000/api/drc/create-test \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "drcId": "DRC-API-001",
    "zone": "Residential",
    "fsi": 2.5,
    "area": 1000,
    "location": "Test Address"
  }'
```

### 2. List DRC
```bash
curl -X POST http://localhost:3000/api/drc/list \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "drcId": "DRC-API-001",
    "price": 100000,
    "listingType": "sell"
  }'
```

### 3. Verify IPFS Upload
Check response for `ipfsHash` field - should contain IPFS hash of listing metadata.

### 4. Verify Blockchain Transaction
Check response for `blockchain: true` and `txId` field.

## Rollback Plan

If issues occur:

1. **Keep old version**: Don't delete old chaincode package
2. **Revert**: Use `peer lifecycle chaincode approveformyorg` with old version
3. **Check logs**: Review peer and chaincode container logs
4. **Test incrementally**: Test one function at a time

## Troubleshooting

### Chaincode Installation Fails
- Check Node.js version (should be compatible)
- Verify all dependencies installed
- Check file permissions

### Functions Not Found
- Verify chaincode version upgraded
- Check function names match exactly
- Verify channel name is correct

### Transaction Failures
- Check DRC exists before operations
- Verify status transitions are valid
- Check ownership before transfers

### Event Listener Not Receiving Events
- Verify events are emitted in chaincode
- Check event listener identity has channel access
- Verify event listener is running

## Post-Deployment Checklist

- [ ] Chaincode upgraded successfully
- [ ] All functions tested via CLI
- [ ] API endpoints tested
- [ ] IPFS uploads working
- [ ] Blockchain transactions successful
- [ ] Event listener receiving events
- [ ] Database indexing working
- [ ] No errors in logs

## Support

For issues:
1. Check chaincode logs: `docker logs <chaincode-container>`
2. Check peer logs: `docker logs peer0.marketplace.example.com`
3. Check API logs: `tail -f logs/combined.log`
4. Review function documentation: `CHAINCODE_FUNCTIONS.md`

---

**Status**: Ready for deployment  
**Chaincode**: Updated with all API operations  
**Version**: Upgrade to v1.2 or v2.0 recommended

