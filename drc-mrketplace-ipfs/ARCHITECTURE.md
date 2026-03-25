# DRC Marketplace API Architecture

## System Overview

This API implements a secure, blockchain-based marketplace for Transferable Development Rights (TDR/DRC) using Hyperledger Fabric.

## Architecture Layers

### 1. Application Layer (No Blockchain)
**Purpose:** User management and authentication

**Components:**
- User registration and authentication
- JWT token management
- Role-based access control (RBAC)

**APIs:**
- `POST /auth/signup` - User registration
- `POST /auth/login` - User authentication
- `GET /auth/me` - Get current user

**Storage:** MongoDB (User collection)

---

### 2. Identity Selection Layer (CRITICAL)
**Purpose:** Map application users to Fabric identities

**Key Function:**
```javascript
selectFabricIdentity(user) {
  switch (user.role) {
    case "citizen": return "citizen-pool-1"
    case "developer": return "developer-pool-1"
    case "authority": return `authority-${user.level}`
  }
}
```

**Security Rules:**
- ✅ Server-side only (never from frontend)
- ✅ Based on JWT-verified user role
- ✅ Chaincode validates independently

**Location:** `src/utils/fabricIdentity.js`

---

### 3. Blockchain Transaction Layer
**Purpose:** Submit signed transactions to Hyperledger Fabric

**Flow:**
1. User makes request with JWT
2. API validates JWT and extracts user
3. API selects Fabric identity based on role
4. API loads certificate and signs transaction
5. Transaction submitted to chaincode
6. Chaincode validates role, ownership, and business rules

**APIs:**
- `POST /api/drc/list` - List DRC (Citizen)
- `POST /api/drc/buy` - Buy DRC (Developer)
- `POST /api/drc/transfer` - Transfer DRC (Developer)
- `POST /api/drc/approve-l1` - Approve L1 (Authority L1)
- `POST /api/drc/approve-l2` - Approve L2 (Authority L2)
- `POST /api/drc/suspend` - Suspend DRC (Authority)

**What NOT to pass to chaincode:**
- ❌ buyerId, sellerId
- ❌ role, MSP
- ❌ price (public)

**What TO pass:**
- ✅ drcId
- ✅ business fields (zone, fsi, etc.)
- ✅ appUserId (for audit only)

---

### 4. Event-Driven Indexing Layer
**Purpose:** Maintain searchable database index from blockchain events

**Component:** Event Listener Service (`src/services/eventListener.js`)

**Flow:**
1. Fabric chaincode emits events
2. Event listener receives events
3. Event listener updates MongoDB index
4. Query APIs read from indexed DB

**Benefits:**
- Fast query performance
- Audit trail
- Analytics capabilities
- UI responsiveness

**Must run as separate background process**

---

### 5. Query Layer (Read-Only)
**Purpose:** Provide fast read access to DRC data

**APIs:**
- `GET /api/drc/listings` - Get all listings
- `GET /api/drc/my-assets` - Get user's DRCs

**Implementation:**
- ❌ Does NOT query blockchain directly
- ✅ Reads from indexed MongoDB database
- ✅ Updated by event listener in real-time

---

## Security Architecture

### Authentication Flow
```
1. User → POST /auth/login
2. API → Validate credentials
3. API → Generate JWT token
4. Client → Store token
5. Client → Include token in subsequent requests
```

### Authorization Flow
```
1. Client → Request with JWT
2. API → Validate JWT (authenticate middleware)
3. API → Check user role (authorize middleware)
4. API → Select Fabric identity
5. API → Sign transaction
6. Chaincode → Validate role independently
```

### Identity Selection Flow
```
User Role → selectFabricIdentity() → Certificate Path
├─ citizen → citizen-pool-1
├─ developer → developer-pool-1
└─ authority → authority-{L1|L2}
```

---

## Data Flow

### Write Flow (Transaction)
```
Frontend
  ↓ (JWT)
API Server
  ↓ (Select Identity)
Fabric Gateway
  ↓ (Sign Transaction)
Chaincode
  ↓ (Validate & Execute)
Ledger
  ↓ (Emit Event)
Event Listener
  ↓ (Index)
MongoDB
```

### Read Flow (Query)
```
Frontend
  ↓ (JWT)
API Server
  ↓ (Query)
MongoDB (Indexed)
  ↓ (Return)
Frontend
```

---

## Component Responsibilities

### API Server
- ✅ User authentication (JWT)
- ✅ Role-based authorization
- ✅ Fabric identity selection
- ✅ Transaction signing and submission
- ✅ Input validation
- ✅ Rate limiting
- ✅ Error handling

### Chaincode
- ✅ Role validation (from transaction signer)
- ✅ Ownership verification
- ✅ Business rule enforcement
- ✅ Double-spend prevention (MVCC)
- ✅ Event emission

### Event Listener
- ✅ Listen to blockchain events
- ✅ Parse event data
- ✅ Update database index
- ✅ Maintain audit trail

### Database (MongoDB)
- ✅ User data (authentication)
- ✅ DRC index (for queries)
- ✅ Transaction history
- ✅ Audit logs

---

## Security Measures

### 1. Rate Limiting
- General API: 100 req/15min
- Auth: 5 req/15min
- Transactions: 10 req/min

### 2. JWT Security
- Token expiry (24h default)
- Secret key (env variable)
- Role embedded in token

### 3. Certificate Security
- File permissions (600)
- Server-side only access
- Vault recommended for production

### 4. Input Validation
- Joi schema validation
- MongoDB schema validation
- Sanitization

### 5. Error Handling
- No sensitive data in errors (production)
- Comprehensive logging
- Graceful degradation

---

## Deployment Architecture

### Development
```
API Server (Port 3000)
Event Listener (Same process or separate)
MongoDB (Local)
Fabric Network (Local)
```

### Production
```
Load Balancer
  ├─ API Server Instance 1
  ├─ API Server Instance 2
  └─ API Server Instance N
Event Listener (Dedicated instance)
MongoDB (Replica Set)
Fabric Network (Production)
Vault (Certificate Storage)
```

---

## Monitoring & Observability

### Logging
- Winston logger
- File-based logs (`logs/`)
- Structured JSON format
- Error tracking

### Metrics (Recommended)
- Request rate
- Error rate
- Transaction latency
- Database query performance
- Event listener lag

### Alerts (Recommended)
- High error rate
- Event listener down
- Database connection issues
- Fabric network issues
- Certificate expiration

---

## Scalability Considerations

### Horizontal Scaling
- API servers are stateless (JWT-based)
- Can run multiple instances behind load balancer
- Event listener should be single instance (or use distributed locking)

### Database Scaling
- MongoDB replica set for read scaling
- Indexes on frequently queried fields
- Connection pooling

### Fabric Network
- Multiple peers for redundancy
- Orderer cluster for high availability
- Channel partitioning if needed

---

## Best Practices

1. **Never trust frontend** - All identity selection server-side
2. **Chaincode is authority** - API selects, chaincode validates
3. **Event-driven reads** - Query indexed DB, not blockchain
4. **Audit everything** - Include appUserId in all transactions
5. **Separate concerns** - App layer separate from blockchain layer
6. **Fail securely** - Default deny, explicit allow
7. **Monitor continuously** - Event listener must stay running
8. **Backup regularly** - MongoDB and certificates


