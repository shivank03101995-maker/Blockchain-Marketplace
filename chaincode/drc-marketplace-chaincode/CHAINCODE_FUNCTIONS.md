# DRC Marketplace Chaincode - Complete Function Reference

## Overview
This chaincode implements all DRC marketplace operations with dynamic data fields support.

## DRC Management Functions

### 1. CreateDRC
Create a new DRC record with dynamic fields.

**Parameters:**
- `drcId` (string) - Unique DRC identifier
- `drcDataJson` (string) - JSON string containing DRC data:
  ```json
  {
    "status": "pending",
    "currentOwner": "user123",
    "appUserId": "user123",
    "zone": "Residential",
    "fsi": 2.5,
    "area": 1000,
    "location": "Address",
    "ipfsHash": "QmHash...",
    "metadata": {}
  }
  ```

**Returns:** DRC record JSON

**Event:** `DRCCreated`

---

### 2. ReadDRC
Read a DRC record by ID.

**Parameters:**
- `drcId` (string) - DRC identifier

**Returns:** DRC record JSON

---

### 3. ListForSale
List a DRC for sale/rent/lease on the marketplace.

**Parameters:**
- `drcId` (string) - DRC identifier
- `price` (string) - Listing price
- `ipfsHash` (string) - IPFS hash of listing metadata
- `appUserId` (string) - Application user ID for audit

**Returns:** Updated DRC record JSON

**Event:** `DRCListed`

**Validations:**
- DRC must exist
- Status must be `approved-l2`
- DRC must not already be listed

---

### 4. UnlistDRC
Remove a DRC from the marketplace.

**Parameters:**
- `drcId` (string) - DRC identifier
- `appUserId` (string) - Application user ID

**Returns:** Updated DRC record JSON

**Validations:**
- DRC must exist
- DRC must be currently listed

---

### 5. BuyDRC
Purchase a listed DRC (transfer ownership to buyer).

**Parameters:**
- `drcId` (string) - DRC identifier
- `buyerAppUserId` (string) - Buyer's application user ID

**Returns:** Updated DRC record JSON

**Event:** `DRCBought`

**Validations:**
- DRC must exist
- DRC must be listed
- Buyer must not already own the DRC

---

### 6. TransferDRC
Transfer DRC ownership to another user.

**Parameters:**
- `drcId` (string) - DRC identifier
- `newOwnerAppUserId` (string) - New owner's application user ID
- `appUserId` (string) - Current owner's application user ID

**Returns:** Updated DRC record JSON

**Event:** `DRCTransferred`

**Validations:**
- DRC must exist
- Caller must be current owner
- New owner must be different from current owner

---

### 7. ApproveL1
Approve DRC at Level 1 (Authority L1).

**Parameters:**
- `drcId` (string) - DRC identifier
- `appUserId` (string) - Approver's application user ID

**Returns:** Updated DRC record JSON

**Event:** `DRCApprovedL1`

**Validations:**
- DRC must exist
- Status must be `pending`

---

### 8. ApproveL2
Approve DRC at Level 2 (Authority L2).

**Parameters:**
- `drcId` (string) - DRC identifier
- `appUserId` (string) - Approver's application user ID

**Returns:** Updated DRC record JSON

**Event:** `DRCApprovedL2`

**Validations:**
- DRC must exist
- Status must be `approved-l1`

---

### 9. SuspendDRC
Suspend a DRC (Authority action).

**Parameters:**
- `drcId` (string) - DRC identifier
- `appUserId` (string) - Suspender's application user ID
- `reason` (string) - Suspension reason (optional)

**Returns:** Updated DRC record JSON

**Event:** `DRCSuspended`

**Validations:**
- DRC must exist

---

### 10. UpdateDRC
Update DRC with dynamic fields.

**Parameters:**
- `drcId` (string) - DRC identifier
- `updateDataJson` (string) - JSON string with fields to update:
  ```json
  {
    "zone": "Commercial",
    "fsi": 3.0,
    "area": 1500,
    "location": "New Address",
    "ipfsHash": "QmNewHash...",
    "status": "approved-l2",
    "metadata": {
      "customField": "value"
    }
  }
  ```

**Returns:** Updated DRC record JSON

---

## Query Functions

### 11. DRCExists
Check if a DRC exists.

**Parameters:**
- `drcId` (string) - DRC identifier

**Returns:** `true` or `false`

---

### 12. GetAllDRCs
Get all DRC records.

**Parameters:** None

**Returns:** JSON array of all DRC records

---

### 13. GetDRCsByStatus
Get DRCs filtered by status.

**Parameters:**
- `status` (string) - Status to filter by (`pending`, `approved-l1`, `approved-l2`, `listed`, `sold`, `suspended`)

**Returns:** JSON array of matching DRC records

---

### 14. GetDRCsByOwner
Get DRCs owned by a specific user.

**Parameters:**
- `ownerAppUserId` (string) - Owner's application user ID

**Returns:** JSON array of DRC records

---

### 15. GetListedDRCs
Get all listed DRCs, optionally filtered by listing type.

**Parameters:**
- `listingType` (string, optional) - Filter by listing type (`sell`, `rent`, `lease`). Empty string for all.

**Returns:** JSON array of listed DRC records

---

### 16. GetDRCHistory
Get transaction history for a DRC.

**Parameters:**
- `drcId` (string) - DRC identifier

**Returns:** JSON array of transactions

---

## Trade Management Functions (Existing)

### 17. CreateTrade
Create a new trade record.

**Parameters:**
- `tradeId` (string) - Trade identifier
- `drcTokenId` (string) - DRC token ID
- `seller` (string) - Seller identifier
- `buyer` (string) - Buyer identifier
- `price` (string) - Trade price
- `quantity` (string) - Quantity

**Returns:** Trade record JSON

---

### 18. ReadTrade
Read a trade record.

**Parameters:**
- `tradeId` (string) - Trade identifier

**Returns:** Trade record JSON

---

### 19. UpdateTradeStatus
Update trade status.

**Parameters:**
- `tradeId` (string) - Trade identifier
- `status` (string) - New status (`PENDING`, `EXECUTING`, `COMPLETED`, `CANCELLED`, `FAILED`)

**Returns:** Updated trade record JSON

---

### 20. ExecuteTrade
Execute a trade (transfer DRC tokens).

**Parameters:**
- `tradeId` (string) - Trade identifier

**Returns:** Updated trade record JSON

---

### 21. GetAllTrades
Get all trade records.

**Parameters:** None

**Returns:** JSON array of all trades

---

### 22. GetTradesByStatus
Get trades filtered by status.

**Parameters:**
- `status` (string) - Trade status

**Returns:** JSON array of matching trades

---

### 23. GetTradesBySeller
Get trades by seller.

**Parameters:**
- `seller` (string) - Seller identifier

**Returns:** JSON array of trades

---

### 24. GetTradesByBuyer
Get trades by buyer.

**Parameters:**
- `buyer` (string) - Buyer identifier

**Returns:** JSON array of trades

---

### 25. TradeExists
Check if a trade exists.

**Parameters:**
- `tradeId` (string) - Trade identifier

**Returns:** `true` or `false`

---

### 26. DeleteTrade
Delete a trade record.

**Parameters:**
- `tradeId` (string) - Trade identifier

**Returns:** None

---

## DRC Data Structure

```json
{
  "DRCID": "DRC-001",
  "Status": "listed",
  "CurrentOwner": "user123",
  "AppUserId": "user123",
  "Zone": "Residential",
  "FSI": 2.5,
  "Area": 1000,
  "Location": "Address",
  "IPFSHash": "QmHash...",
  "IsListed": true,
  "ListingType": "sell",
  "ListedPrice": 100000,
  "ListedAt": "2026-01-05T...",
  "ListingDuration": 0,
  "CreatedAt": "2026-01-05T...",
  "UpdatedAt": "2026-01-05T...",
  "Transactions": [
    {
      "Type": "created",
      "Timestamp": "2026-01-05T...",
      "From": "user123",
      "To": "",
      "Price": 0,
      "TxId": "tx123"
    }
  ],
  "BlockchainTxId": "tx123",
  "Metadata": {
    "customField": "value"
  },
  "docType": "drc"
}
```

## Events Emitted

- `DRCCreated` - When a DRC is created
- `DRCListed` - When a DRC is listed for sale
- `DRCBought` - When a DRC is purchased
- `DRCTransferred` - When a DRC is transferred
- `DRCApprovedL1` - When a DRC is approved at L1
- `DRCApprovedL2` - When a DRC is approved at L2
- `DRCSuspended` - When a DRC is suspended

## Status Flow

```
pending → approved-l1 → approved-l2 → listed → sold
                ↓                        ↓
            suspended                suspended
```

## Usage Examples

### Create DRC
```bash
peer chaincode invoke -C drc-marketplace -n drc-marketplace-chaincode \
  -c '{"function":"CreateDRC","Args":["DRC001","{\"status\":\"pending\",\"currentOwner\":\"user1\",\"zone\":\"Residential\",\"fsi\":2.5,\"area\":1000,\"location\":\"Address\",\"ipfsHash\":\"QmHash\"}"]}'
```

### List DRC
```bash
peer chaincode invoke -C drc-marketplace -n drc-marketplace-chaincode \
  -c '{"function":"ListForSale","Args":["DRC001","100000","QmListingHash","user1"]}'
```

### Buy DRC
```bash
peer chaincode invoke -C drc-marketplace -n drc-marketplace-chaincode \
  -c '{"function":"BuyDRC","Args":["DRC001","user2"]}'
```

### Query Listed DRCs
```bash
peer chaincode query -C drc-marketplace -n drc-marketplace-chaincode \
  -c '{"function":"GetListedDRCs","Args":["sell"]}'
```

---

**Version:** 2.0.0  
**Last Updated:** 2026-01-05  
**Supports:** Dynamic data fields, IPFS integration, complete DRC lifecycle

