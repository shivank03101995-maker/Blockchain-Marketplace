# Quick Reference Guide

## 🧠 ONE-PAGE SUMMARY

```
Frontend → JWT → API
API → selects Fabric cert
Fabric cert → signs tx
Chaincode → validates role & owner
Ledger → stores truth
Events → build UI views
```

## ✅ Security Rules (NON-NEGOTIABLE)

### 1. Identity Selection (MOST IMPORTANT)
- ✅ **NEVER** pass identity from frontend
- ✅ Identity selected server-side in `selectFabricIdentity(user)`
- ✅ Based on JWT-verified user role only

### 2. What to Pass to Chaincode
- ✅ DO pass: `drcId`, business fields (zone, fsi), `appUserId` (audit only)
- ❌ DO NOT pass: `buyerId`, `sellerId`, `role`, `MSP`, `price` (public)

### 3. Chaincode Responsibilities
- ✅ Validates role from transaction signer
- ✅ Verifies ownership
- ✅ Prevents double-spending (Fabric MVCC)
- ✅ Enforces business rules

### 4. Read Operations
- ✅ Query APIs read from indexed DB (event-driven)
- ❌ Do NOT query blockchain directly for reads

## 🔐 Security Checks

| Check | Where | Implementation |
|-------|-------|----------------|
| Rate limiting | API Gateway | ✅ express-rate-limit |
| JWT expiry | Auth middleware | ✅ jsonwebtoken |
| Cert access | File perms / Vault | ⚠️ File perms (use Vault in prod) |
| Role mismatch | Chaincode | ✅ Server-side + Chaincode |
| Double spend | Fabric MVCC | ✅ Handled by Fabric |

## 📋 API Endpoints

### Authentication (App Layer - No Blockchain)
- `POST /auth/signup` - Register user
- `POST /auth/login` - Login
- `GET /auth/me` - Get current user

### DRC Transactions (Blockchain)
- `POST /api/drc/list` - List for sale (Citizen)
- `POST /api/drc/buy` - Buy DRC (Developer)
- `POST /api/drc/transfer` - Transfer DRC (Developer)
- `POST /api/drc/approve-l1` - Approve L1 (Authority L1)
- `POST /api/drc/approve-l2` - Approve L2 (Authority L2)
- `POST /api/drc/suspend` - Suspend DRC (Authority)

### Query APIs (Indexed DB)
- `GET /api/drc/listings` - Get all listings
- `GET /api/drc/my-assets` - Get user's DRCs

## 🔄 Backend Flow Examples

### SELL (Citizen)
```
JWT → citizen
↓
Select citizen-pool cert
↓
Submit ListForSale()
↓
Chaincode verifies owner
```

### BUY (Developer)
```
JWT → developer
↓
Select developer-pool cert
↓
Submit BuyDRC()
↓
Chaincode sets owner
```

### AUTHORITY APIs
```
JWT → authority
↓
Select authority-{level} cert
↓
Submit ApproveL1/ApproveL2/Suspend()
↓
Chaincode validates authority level
```

## 🎯 Central Function

```javascript
function selectFabricIdentity(user) {
  switch (user.role) {
    case "citizen": return "citizen-pool-1"
    case "developer": return "developer-pool-1"
    case "authority": return `authority-${user.level}`
  }
}
```

**Location:** `src/utils/fabricIdentity.js`

## 🚀 Running the System

1. **Start API Server:**
```bash
npm start
```

2. **Start Event Listener (Separate Process):**
```bash
npm run event-listener
```

## 📁 Project Structure

```
src/
├── config/
│   └── database.js          # MongoDB connection
├── middleware/
│   ├── auth.js              # JWT auth & role enforcement
│   └── security.js           # Rate limiting, validation
├── models/
│   ├── User.js              # User model
│   └── DRC.js               # DRC model
├── routes/
│   ├── auth.js              # Auth endpoints
│   └── drc.js               # DRC transaction endpoints
├── services/
│   └── eventListener.js     # Fabric event → DB index
├── utils/
│   ├── fabricIdentity.js    # Identity selection (CRITICAL)
│   └── logger.js            # Logging
└── server.js                # Main server
```

## ⚠️ Critical Reminders

1. **Identity Selection**: Server-side only, never from frontend
2. **Chaincode Authority**: API selects identity, chaincode validates
3. **Event-Driven Reads**: Query APIs use DB index, not blockchain
4. **Certificate Security**: Use Vault in production
5. **Audit Trail**: All transactions include `appUserId` for audit

## 🔍 Event Listener

**Mandatory Background Service:**
- Listens to Fabric events
- Updates database index
- Used for: UI lists, Reports, Audit, Analytics

**Must run continuously** alongside API server.


