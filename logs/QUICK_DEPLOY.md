# Quick Chaincode Deployment Guide

## One-Command Deployment

To deploy the updated chaincode, simply run:

```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network
./scripts/upgradeDRCMarketplaceChaincode.sh
```

## What This Does

1. ✅ Packages the chaincode with new functions
2. ✅ Installs on all peers (DTCP, ULBs, Marketplace)
3. ✅ Approves for all organizations
4. ✅ Commits the upgrade (sequence 4, version 1.2)
5. ✅ Verifies the deployment

## Before Running

Make sure:
- ✅ Fabric network is running (`docker ps` shows all containers)
- ✅ Backend server is stopped (to avoid conflicts)
- ✅ You have admin access to all organizations

## After Running

Verify success:
```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network
. scripts/envVar.sh
setGlobals dtcp
peer lifecycle chaincode querycommitted --channelID drc-marketplace --name drc-marketplace-chaincode
```

Should show: `Version: 1.2, Sequence: 4`

## New Features Available After Upgrade

1. **Listing After L1**: DRCs can be listed after L1 approval
2. **Transfer Certificate**: Automatic generation after purchase approval
3. **L2 Purchase Approval**: Only L2 authority can approve purchases

## Troubleshooting

If the script fails:
1. Check network is running: `docker ps`
2. Check logs: `docker logs peer0.dtcp.example.com`
3. Verify chaincode compiles: `cd chaincode/drc-marketplace-chaincode && node -e "require('./lib/marketplaceContract.js')"`

## Rollback (If Needed)

The upgrade is non-breaking, but if you need to rollback:
- Stop the network
- Restore from backup
- Redeploy previous sequence

---

**Ready to deploy!** 🚀



