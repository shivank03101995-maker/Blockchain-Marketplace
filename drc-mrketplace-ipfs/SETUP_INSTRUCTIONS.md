# Setup Instructions for DRC Marketplace IPFS

## Configuration Updates Required

Since the `.env` file is protected, please manually update the following values in `/home/ssingh1/Desktop/DRC-MarKEt/drc-mrketplace-ipfs/.env`:

### Update These Values:

```bash
# Hyperledger Fabric Configuration
FABRIC_NETWORK_NAME=drc-marketplace-network
FABRIC_CHANNEL_NAME=drc-marketplace
FABRIC_CHAINCODE_NAME=drc-marketplace-chaincode

# Fabric Gateway Configuration
FABRIC_GATEWAY_PEER=peer0.marketplace.example.com:10051
FABRIC_GATEWAY_DISCOVERY=true
FABRIC_MSP_ID=MarketplaceMSP
FABRIC_CONNECTION_PROFILE=./connection-profile.json
```

## What Has Been Set Up

✅ **Connection Profile**: Created `connection-profile.json` configured for the running Fabric network
- Channel: `drc-marketplace`
- Organization: Marketplace (MarketplaceMSP)
- Peer: `peer0.marketplace.example.com:10051`
- Orderer: `orderer.mpsedc.example.com:7050`

✅ **Fabric Identities**: Set up identity directories with certificates:
- `fabric-identities/citizen-pool-1/` - For citizen users
- `fabric-identities/developer-pool-1/` - For developer users
- `fabric-identities/authority-L1/` - For L1 authority users
- `fabric-identities/authority-L2/` - For L2 authority users

✅ **IPFS**: Verified IPFS is running and accessible at `http://localhost:5001`

## Next Steps

1. **Update .env file** with the values shown above
2. **Ensure MongoDB is running**:
   ```bash
   sudo systemctl start mongod
   # or
   mongod --dbpath /path/to/data
   ```
3. **Start the API server**:
   ```bash
   cd /home/ssingh1/Desktop/DRC-MarKEt/drc-mrketplace-ipfs
   npm start
   ```
4. **Start the event listener** (in a separate terminal):
   ```bash
   npm run event-listener
   ```
   Or start both together:
   ```bash
   npm run start:all
   ```

## Testing

1. **Test IPFS connection**:
   ```bash
   node test-ipfs.js
   ```

2. **Test API health**:
   ```bash
   curl http://localhost:3000/health
   ```

3. **Test Fabric connection** (after updating .env):
   - The API will attempt to connect when you make a DRC transaction
   - Check logs for connection errors

## Network Configuration Summary

- **Channel**: `drc-marketplace`
- **Chaincode**: `drc-marketplace-chaincode`
- **Organizations**: Marketplace (primary), DTCP, ULBs, Registrar, MPSEDC (orderer)
- **IPFS**: Running on `http://localhost:5001`
- **MongoDB**: Expected on `mongodb://localhost:27017/drc-marketplace`

## Troubleshooting

### MongoDB Connection Issues
- Ensure MongoDB is running: `sudo systemctl status mongod`
- Check connection string in `.env`

### Fabric Connection Issues
- Verify network is running: `docker ps | grep peer`
- Check connection profile path in `.env`
- Verify certificates exist in `fabric-identities/` directories

### IPFS Issues
- Check IPFS is running: `ipfs id`
- Verify API address: `ipfs config Addresses.API`
- Default should be `/ip4/127.0.0.1/tcp/5001`

