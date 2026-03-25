# Purchase Approval Workflow Integration

## Overview
This document describes the purchase approval workflow where buyer purchases go through the approval channel before completing on the marketplace channel.

## Workflow

### Step 1: Buyer Initiates Purchase
1. Developer clicks "Buy" on a listed DRC
2. Backend creates a purchase request on `approval-channel` using `RequestPurchaseDRC`
3. DRC status changes to `pending-purchase-approval`
4. Purchase request is stored on approval-chaincode with status `PENDING`

### Step 2: Authority Reviews Purchase Request
1. Authority views pending purchase requests in dashboard
2. Authority can see:
   - DRC ID
   - Seller (current owner)
   - Buyer
   - Price
   - Request type (Purchase vs Issuance)

### Step 3: Authority Approves/Rejects
1. **Approve**: 
   - Purchase request approved on `approval-channel` using `ApprovePurchaseDRC`
   - Purchase transaction completed on `marketplace-channel` using `BuyDRC`
   - DRC ownership transferred to buyer
   - DRC status changes to `sold`

2. **Reject**:
   - Purchase request rejected on `approval-channel` using `RejectPurchaseDRC`
   - DRC status returns to `listed`
   - Purchase request ID cleared

## Chaincode Functions

### Approval Chaincode (approval-channel)

#### RequestPurchaseDRC
- **Parameters**: `drcId`, `buyerAppUserId`, `sellerAppUserId`, `price`
- **Creates**: Purchase request with status `PENDING`
- **Returns**: Purchase request object with `PurchaseRequestID`

#### ApprovePurchaseDRC
- **Parameters**: `purchaseRequestId`, `verifiedBy`
- **Updates**: Purchase request status to `APPROVED`
- **Emits**: `PurchaseApproved` event

#### RejectPurchaseDRC
- **Parameters**: `purchaseRequestId`, `verifiedBy`, `rejectionReason`
- **Updates**: Purchase request status to `REJECTED`
- **Emits**: `PurchaseRejected` event

#### GetPendingPurchaseRequests
- **Returns**: All purchase requests with status `PENDING`

## Backend API Endpoints

### POST /api/drc/buy
- **Changed**: Now creates purchase request instead of directly buying
- **Returns**: Purchase request ID and status `pending-purchase-approval`

### POST /api/approval/approve-purchase
- **New**: Approves purchase request and completes transaction
- **Process**:
  1. Approves on approval-channel
  2. Completes BuyDRC on marketplace-channel
  3. Updates DRC ownership

### POST /api/approval/reject-purchase
- **New**: Rejects purchase request
- **Process**:
  1. Rejects on approval-channel
  2. Returns DRC to listed status

### GET /api/approval/pending-purchases
- **New**: Gets all pending purchase requests from approval-chaincode

## Database Changes

### DRC Model
- **New Status**: `pending-purchase-approval`
- **New Field**: `purchaseRequestId` (String, indexed)
- **New Transaction Types**: `purchase-requested`, `purchase-rejected`

## Frontend Changes

### Authority Dashboard
- Shows purchase requests alongside issuance requests
- Displays request type (Purchase/Issuance)
- Shows buyer information for purchase requests
- Approve/Reject buttons work for both types

### API Service
- `approvePurchase(drcId)` - Approve purchase request
- `rejectPurchase(drcId, reason)` - Reject purchase request
- `getPendingPurchases()` - Get pending purchase requests

## Blockchain Explorer Integration

The blockchain explorer is already configured for `approval-channel`:
- Connection profile includes `approval-channel`
- Peers: `peer0.dtcp.example.com`, `peer0.ulbs.example.com`
- Orderer: `orderer.mpsedc.example.com`

All purchase request transactions will appear in the explorer under the `approval-channel`.

## Status Flow

```
Listed DRC
    ↓
[Buyer clicks Buy]
    ↓
pending-purchase-approval (on approval-channel)
    ↓
[Authority Approves]          [Authority Rejects]
    ↓                              ↓
sold (on marketplace-channel)   listed (returned)
```

## Testing

1. **Create Purchase Request**:
   ```bash
   POST /api/drc/buy
   { "drcId": "DRC-001" }
   ```

2. **Approve Purchase**:
   ```bash
   POST /api/approval/approve-purchase
   { "drcId": "DRC-001" }
   ```

3. **Reject Purchase**:
   ```bash
   POST /api/approval/reject-purchase
   { "drcId": "DRC-001", "rejectionReason": "Invalid buyer" }
   ```

4. **View Pending Purchases**:
   ```bash
   GET /api/approval/pending-purchases
   ```

## Notes

- All purchase requests are stored on `approval-channel` for audit trail
- Purchase completion happens on `marketplace-channel` after approval
- Both channels are visible in blockchain explorer
- Database maintains synchronization with both channels
- No breaking changes to existing functionality















