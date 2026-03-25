# Security Architecture

## Overview

This API implements a secure, multi-layered security architecture for the DRC Marketplace system.

## Security Layers

### 1. API Gateway Layer
- **Rate Limiting**: Prevents abuse and DDoS attacks
  - General API: 100 requests per 15 minutes
  - Auth endpoints: 5 requests per 15 minutes
  - Transaction endpoints: 10 requests per minute
- **Security Headers**: Helmet.js for HTTP security headers
- **CORS**: Configurable CORS policy

### 2. Authentication Layer
- **JWT Tokens**: Secure token-based authentication
- **Token Expiry**: Configurable expiry (default 24h)
- **Password Hashing**: bcrypt with 12 rounds
- **Role-Based Access Control**: Enforced at middleware level

### 3. Fabric Identity Selection (CRITICAL)

**NEVER pass identity from frontend** - This is the most important security rule.

The `selectFabricIdentity()` function in `src/utils/fabricIdentity.js` is the central authority for identity selection:

```javascript
function selectFabricIdentity(user) {
  switch (user.role) {
    case "citizen": return "citizen-pool-1"
    case "developer": return "developer-pool-1"
    case "authority": return `authority-${user.level}`
  }
}
```

**Security Checks:**
- Identity is selected server-side based on JWT-verified user role
- Frontend cannot influence which Fabric identity is used
- Chaincode validates role and ownership independently

### 4. Blockchain Transaction Security

**What NOT to pass to chaincode:**
- ❌ buyerId
- ❌ sellerId
- ❌ role
- ❌ MSP
- ❌ price (public)

**What TO pass:**
- ✅ drcId
- ✅ business fields (zone, fsi, etc.)
- ✅ appUserId (for audit only)

**Chaincode Responsibilities:**
- Validates role from transaction signer
- Verifies ownership
- Prevents double-spending (Fabric MVCC)
- Enforces business rules

### 5. Certificate Security

**Storage:**
- Certificates stored in `./fabric-identities/` directory
- File permissions: 600 (read/write owner only)
- Consider using Vault or similar for production

**Access Control:**
- Certificates loaded server-side only
- Never exposed to frontend
- Each role has dedicated certificate pool

### 6. Database Security

**Indexing Strategy:**
- Event-driven indexing (not direct blockchain queries)
- Read APIs query indexed DB, not blockchain
- Ensures performance and auditability

**Data Validation:**
- Joi schema validation on all inputs
- MongoDB schema validation
- Input sanitization

## Security Checklist

| Check | Where | Status |
|-------|-------|--------|
| Rate limiting | API Gateway | ✅ Implemented |
| JWT expiry | Auth middleware | ✅ Implemented |
| Cert access | File perms / Vault | ⚠️ File perms (use Vault in prod) |
| Role mismatch | Chaincode | ✅ Validated server-side |
| Double spend | Fabric MVCC | ✅ Handled by Fabric |
| Identity selection | Server-side only | ✅ Central function |
| Input validation | All endpoints | ✅ Joi schemas |
| Error handling | Global middleware | ✅ Implemented |

## Best Practices

1. **Never trust frontend** - All identity selection happens server-side
2. **Chaincode is authority** - API selects identity, chaincode validates
3. **Event-driven reads** - Query APIs use indexed DB, not blockchain
4. **Audit everything** - All transactions logged with appUserId
5. **Separate concerns** - App layer (auth) separate from blockchain layer

## Production Recommendations

1. Use HashiCorp Vault for certificate storage
2. Enable TLS/SSL for all connections
3. Implement API key rotation
4. Set up monitoring and alerting
5. Regular security audits
6. Use secrets management for JWT_SECRET
7. Implement request signing for critical operations
8. Set up WAF (Web Application Firewall)


