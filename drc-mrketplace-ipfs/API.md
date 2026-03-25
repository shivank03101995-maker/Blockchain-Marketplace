# DRC Marketplace API Documentation

## Base URL
```
http://localhost:3000
```

## Authentication

All protected endpoints require a JWT token in the Authorization header:
```
Authorization: Bearer <token>
```

---

## Authentication Endpoints

### POST /auth/signup
Register a new user.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "securepassword123",
  "role": "citizen", // "citizen" | "developer" | "authority"
  "level": "L1", // Required only if role is "authority" ("L1" | "L2")
  "name": "John Doe",
  "phone": "+1234567890" // Optional
}
```

**Response:**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": {
      "_id": "...",
      "email": "user@example.com",
      "role": "citizen",
      "name": "John Doe"
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

---

### POST /auth/login
Login and get JWT token.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "securepassword123"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "_id": "...",
      "email": "user@example.com",
      "role": "citizen"
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

---

### GET /auth/me
Get current authenticated user information.

**Headers:**
```
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "_id": "...",
      "email": "user@example.com",
      "role": "citizen",
      "name": "John Doe"
    }
  }
}
```

---

## DRC Transaction Endpoints

### POST /api/drc/list
List a DRC for sale (Citizen only).

**Headers:**
```
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "drcId": "DRC-001",
  "price": 100000
}
```

**Response:**
```json
{
  "success": true,
  "message": "DRC listed successfully",
  "data": {
    "drcId": "DRC-001",
    "txId": "tx-abc123...",
    "price": 100000
  }
}
```

**Backend Flow:**
1. JWT → Verify citizen role
2. Select citizen-pool-1 certificate
3. Submit ListForSale() to chaincode
4. Chaincode verifies ownership

---

### POST /api/drc/buy
Buy a listed DRC (Developer only).

**Headers:**
```
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "drcId": "DRC-001"
}
```

**Response:**
```json
{
  "success": true,
  "message": "DRC purchased successfully",
  "data": {
    "drcId": "DRC-001",
    "txId": "tx-xyz789..."
  }
}
```

**Backend Flow:**
1. JWT → Verify developer role
2. Select developer-pool-1 certificate
3. Submit BuyDRC() to chaincode
4. Chaincode sets new owner

---

### POST /api/drc/transfer
Transfer DRC to another developer (Developer only).

**Headers:**
```
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "drcId": "DRC-001",
  "recipientEmail": "developer@example.com"
}
```

**Response:**
```json
{
  "success": true,
  "message": "DRC transferred successfully",
  "data": {
    "drcId": "DRC-001",
    "txId": "tx-def456...",
    "recipient": "developer@example.com"
  }
}
```

---

### POST /api/drc/approve-l1
Approve DRC at Level 1 (Authority L1 only).

**Headers:**
```
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "drcId": "DRC-001"
}
```

**Response:**
```json
{
  "success": true,
  "message": "DRC approved at L1",
  "data": {
    "drcId": "DRC-001",
    "txId": "tx-ghi789..."
  }
}
```

**Backend Flow:**
1. JWT → Verify authority role and L1 level
2. Select authority-L1 certificate
3. Submit ApproveL1() to chaincode

---

### POST /api/drc/approve-l2
Approve DRC at Level 2 (Authority L2 only).

**Headers:**
```
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "drcId": "DRC-001"
}
```

**Response:**
```json
{
  "success": true,
  "message": "DRC approved at L2",
  "data": {
    "drcId": "DRC-001",
    "txId": "tx-jkl012..."
  }
}
```

**Backend Flow:**
1. JWT → Verify authority role and L2 level
2. Select authority-L2 certificate
3. Submit ApproveL2() to chaincode

---

### POST /api/drc/suspend
Suspend a DRC (Authority only).

**Headers:**
```
Authorization: Bearer <token>
```

**Request Body:**
```json
{
  "drcId": "DRC-001",
  "reason": "Violation of regulations" // Optional
}
```

**Response:**
```json
{
  "success": true,
  "message": "DRC suspended successfully",
  "data": {
    "drcId": "DRC-001",
    "txId": "tx-mno345..."
  }
}
```

---

## Query Endpoints

### GET /api/drc/listings
Get all listed DRCs (Read from indexed DB, not blockchain).

**Headers:**
```
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "listings": [
      {
        "drcId": "DRC-001",
        "zone": "Residential",
        "fsi": 2.5,
        "area": 1000,
        "location": "City Center",
        "listedPrice": 100000,
        "listedAt": "2024-01-15T10:00:00Z",
        "ipfsHash": "QmXxxx...",
        "currentOwner": {
          "name": "John Doe",
          "email": "john@example.com"
        }
      }
    ],
    "count": 1
  }
}
```

---

### GET /api/drc/my-assets
Get current user's DRCs (Read from indexed DB, not blockchain).

**Headers:**
```
Authorization: Bearer <token>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "assets": [
      {
        "drcId": "DRC-001",
        "zone": "Residential",
        "fsi": 2.5,
        "area": 1000,
        "location": "City Center",
        "status": "listed",
        "isListed": true,
        "listedPrice": 100000,
        "ipfsHash": "QmXxxx...",
        "createdAt": "2024-01-10T10:00:00Z"
      }
    ],
    "count": 1
  }
}
```

---

## Error Responses

All endpoints return errors in the following format:

```json
{
  "success": false,
  "message": "Error message",
  "errors": [ // Optional, for validation errors
    {
      "field": "email",
      "message": "Email is required"
    }
  ]
}
```

**HTTP Status Codes:**
- `200` - Success
- `201` - Created
- `400` - Bad Request (validation error)
- `401` - Unauthorized (invalid/missing token)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found
- `429` - Too Many Requests (rate limit exceeded)
- `500` - Internal Server Error

---

## Security Notes

1. **Identity Selection**: Fabric identity is selected server-side based on user role. Never pass identity from frontend.

2. **Chaincode Validation**: Chaincode independently validates:
   - User role from transaction signer
   - Ownership of DRC
   - Business rules

3. **Read Operations**: Query endpoints read from indexed database (event-driven), not directly from blockchain.

4. **Rate Limiting**:
   - General API: 100 requests per 15 minutes
   - Auth endpoints: 5 requests per 15 minutes
   - Transaction endpoints: 10 requests per minute

5. **Token Expiry**: JWT tokens expire after 24 hours (configurable).

---

## Event Listener

The event listener service runs as a separate process and listens to blockchain events, updating the database index.

**Start Event Listener:**
```bash
npm run event-listener
```

This service is mandatory for:
- UI lists
- Reports
- Audit trails
- Analytics

