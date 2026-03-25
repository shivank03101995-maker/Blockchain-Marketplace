# Complete Postman API Guide - DRC Marketplace

## Base URL
```
http://localhost:3000
```

## Authentication
All protected endpoints require a JWT token in the Authorization header:
```
Authorization: Bearer YOUR_TOKEN_HERE
```

---

## 🔐 Authentication Endpoints

### 1. POST /auth/signup
**Register a new user**

**Headers:**
```
Content-Type: application/json
```

**Body (JSON):**
```json
{
  "email": "user@example.com",
  "password": "password123",
  "role": "citizen",
  "name": "John Doe",
  "phone": "1234567890"
}
```

**Role Options:**
- `citizen` - Can list, unlist DRCs
- `developer` - Can buy, transfer DRCs
- `authority` - Can approve/suspend DRCs (requires `level`)

**For Authority Users:**
```json
{
  "email": "authority@example.com",
  "password": "password123",
  "role": "authority",
  "level": "L1",
  "name": "Authority User"
}
```

**Response:**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": { ... },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

---

### 2. POST /auth/login
**Login user**

**Headers:**
```
Content-Type: application/json
```

**Body (JSON):**
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": { ... },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

---

### 3. GET /auth/me
**Get current authenticated user**

**Headers:**
```
Authorization: Bearer YOUR_TOKEN_HERE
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

## 📋 DRC Endpoints

### 4. POST /api/drc/create-test
**Create a test DRC (for testing purposes)**

**Headers:**
```
Content-Type: application/json
Authorization: Bearer YOUR_TOKEN_HERE
```

**Body (JSON):**
```json
{
  "drcId": "DRC-001",
  "zone": "Residential",
  "fsi": 2.5,
  "area": 1000,
  "location": "City Center"
}
```

**All fields are optional** - defaults will be used if not provided.

**Response:**
```json
{
  "success": true,
  "message": "Test DRC created successfully",
  "data": {
    "drc": {
      "drcId": "DRC-001",
      "zone": "Residential",
      "fsi": 2.5,
      "area": 1000,
      "location": "City Center",
      "status": "approved-l2",
      "ipfsHash": "QmHash...",
      "blockchainTxId": "txId..."
    },
    "blockchain": {
      "success": true,
      "txId": "txId..."
    },
    "ipfs": {
      "success": true,
      "hash": "QmHash..."
    }
  }
}
```

---

### 5. POST /api/drc/list
**List DRC for sale/rent/lease (Citizen only)**

**Headers:**
```
Content-Type: application/json
Authorization: Bearer YOUR_TOKEN_HERE
```

**Body (JSON) - For Sale:**
```json
{
  "drcId": "DRC-001",
  "price": 100000,
  "listingType": "sell"
}
```

**Body (JSON) - For Rent:**
```json
{
  "drcId": "DRC-001",
  "price": 5000,
  "listingType": "rent",
  "duration": 12
}
```

**Body (JSON) - For Lease:**
```json
{
  "drcId": "DRC-001",
  "price": 3000,
  "listingType": "lease",
  "duration": 24
}
```

**Requirements:**
- User must be a `citizen`
- DRC must exist and be owned by user
- DRC must have status `approved-l2`
- DRC must not already be listed

**Response:**
```json
{
  "success": true,
  "message": "DRC listed successfully",
  "data": {
    "drcId": "DRC-001",
    "txId": "txId...",
    "listingType": "sell",
    "price": 100000
  }
}
```

---

### 6. POST /api/drc/unlist
**Remove DRC from marketplace (Citizen only)**

**Headers:**
```
Content-Type: application/json
Authorization: Bearer YOUR_TOKEN_HERE
```

**Body (JSON):**
```json
{
  "drcId": "DRC-001"
}
```

**Requirements:**
- User must be a `citizen`
- DRC must exist and be owned by user
- DRC must be currently listed

**Response:**
```json
{
  "success": true,
  "message": "DRC unlisted successfully",
  "data": {
    "drcId": "DRC-001",
    "txId": "txId..."
  }
}
```

---

### 7. POST /api/drc/buy
**Buy a listed DRC (Developer only)**

**Headers:**
```
Content-Type: application/json
Authorization: Bearer YOUR_TOKEN_HERE
```

**Body (JSON):**
```json
{
  "drcId": "DRC-001"
}
```

**Requirements:**
- User must be a `developer`
- DRC must exist and be listed
- User must not already own the DRC

**Response:**
```json
{
  "success": true,
  "message": "DRC purchased successfully",
  "data": {
    "drcId": "DRC-001",
    "txId": "txId...",
    "previousOwner": "previousOwnerId",
    "newOwner": "buyerId"
  }
}
```

---

### 8. POST /api/drc/transfer
**Transfer DRC to another developer (Developer only)**

**Headers:**
```
Content-Type: application/json
Authorization: Bearer YOUR_TOKEN_HERE
```

**Body (JSON):**
```json
{
  "drcId": "DRC-001",
  "recipientEmail": "recipient@example.com"
}
```

**Requirements:**
- User must be a `developer`
- DRC must exist and be owned by user
- Recipient must be a `developer` and exist

**Response:**
```json
{
  "success": true,
  "message": "DRC transferred successfully",
  "data": {
    "drcId": "DRC-001",
    "txId": "txId...",
    "recipient": "recipient@example.com"
  }
}
```

---

### 9. POST /api/drc/approve-l1
**Approve DRC at Level 1 (Authority L1 only)**

**Headers:**
```
Content-Type: application/json
Authorization: Bearer YOUR_TOKEN_HERE
```

**Body (JSON):**
```json
{
  "drcId": "DRC-001"
}
```

**Requirements:**
- User must be an `authority` with `level: "L1"`
- DRC must exist
- DRC must have status `pending`

**Response:**
```json
{
  "success": true,
  "message": "DRC approved at L1",
  "data": {
    "drcId": "DRC-001",
    "txId": "txId..."
  }
}
```

---

### 10. POST /api/drc/approve-l2
**Approve DRC at Level 2 (Authority L2 only)**

**Headers:**
```
Content-Type: application/json
Authorization: Bearer YOUR_TOKEN_HERE
```

**Body (JSON):**
```json
{
  "drcId": "DRC-001"
}
```

**Requirements:**
- User must be an `authority` with `level: "L2"`
- DRC must exist
- DRC must have status `approved-l1`

**Response:**
```json
{
  "success": true,
  "message": "DRC approved at L2",
  "data": {
    "drcId": "DRC-001",
    "txId": "txId..."
  }
}
```

---

### 11. POST /api/drc/suspend
**Suspend a DRC (Authority only)**

**Headers:**
```
Content-Type: application/json
Authorization: Bearer YOUR_TOKEN_HERE
```

**Body (JSON):**
```json
{
  "drcId": "DRC-001",
  "reason": "Violation of regulations"
}
```

**Note:** `reason` is optional.

**Requirements:**
- User must be an `authority` (L1 or L2)
- DRC must exist

**Response:**
```json
{
  "success": true,
  "message": "DRC suspended successfully",
  "data": {
    "drcId": "DRC-001",
    "txId": "txId..."
  }
}
```

---

### 12. GET /api/drc/listings
**Get all listed DRCs**

**Headers:**
```
Authorization: Bearer YOUR_TOKEN_HERE
```

**Query Parameters (Optional):**
- `listingType` - Filter by `sell`, `rent`, or `lease`

**Examples:**
- `GET /api/drc/listings` - Get all listings
- `GET /api/drc/listings?listingType=sell` - Get only sell listings
- `GET /api/drc/listings?listingType=rent` - Get only rent listings
- `GET /api/drc/listings?listingType=lease` - Get only lease listings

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
        "listingType": "sell",
        "listedAt": "2026-01-06T05:22:13.000Z",
        "ipfsHash": "QmHash..."
      }
    ],
    "count": 1
  }
}
```

---

### 13. GET /api/drc/my-assets
**Get user's DRCs**

**Headers:**
```
Authorization: Bearer YOUR_TOKEN_HERE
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
        "listingType": "sell",
        "ipfsHash": "QmHash...",
        "createdAt": "2026-01-06T05:22:03.000Z"
      }
    ],
    "count": 1
  }
}
```

---

## 🔍 Utility Endpoints

### 14. GET /health
**Health check**

**No authentication required**

**Response:**
```json
{
  "success": true,
  "message": "DRC Marketplace API is running",
  "timestamp": "2026-01-06T10:00:00.000Z"
}
```

---

### 15. GET /
**API information**

**No authentication required**

**Response:**
```json
{
  "success": true,
  "message": "DRC Marketplace API",
  "version": "1.0.0",
  "endpoints": { ... }
}
```

---

## 📝 Complete Postman Collection JSON

```json
{
  "info": {
    "name": "DRC Marketplace API - Complete",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "variable": [
    {
      "key": "baseUrl",
      "value": "http://localhost:3000"
    },
    {
      "key": "token",
      "value": ""
    }
  ],
  "item": [
    {
      "name": "Authentication",
      "item": [
        {
          "name": "Signup",
          "request": {
            "method": "POST",
            "header": [
              {
                "key": "Content-Type",
                "value": "application/json"
              }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"email\": \"citizen@example.com\",\n  \"password\": \"password123\",\n  \"role\": \"citizen\",\n  \"name\": \"John Citizen\"\n}"
            },
            "url": {
              "raw": "{{baseUrl}}/auth/signup",
              "host": ["{{baseUrl}}"],
              "path": ["auth", "signup"]
            }
          }
        },
        {
          "name": "Login",
          "request": {
            "method": "POST",
            "header": [
              {
                "key": "Content-Type",
                "value": "application/json"
              }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"email\": \"citizen@example.com\",\n  \"password\": \"password123\"\n}"
            },
            "url": {
              "raw": "{{baseUrl}}/auth/login",
              "host": ["{{baseUrl}}"],
              "path": ["auth", "login"]
            }
          },
          "event": [
            {
              "listen": "test",
              "script": {
                "exec": [
                  "if (pm.response.code === 200) {",
                  "    var jsonData = pm.response.json();",
                  "    pm.collectionVariables.set('token', jsonData.data.token);",
                  "}"
                ]
              }
            }
          ]
        },
        {
          "name": "Get Me",
          "request": {
            "method": "GET",
            "header": [
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "url": {
              "raw": "{{baseUrl}}/auth/me",
              "host": ["{{baseUrl}}"],
              "path": ["auth", "me"]
            }
          }
        }
      ]
    },
    {
      "name": "DRC Operations",
      "item": [
        {
          "name": "Create Test DRC",
          "request": {
            "method": "POST",
            "header": [
              {
                "key": "Content-Type",
                "value": "application/json"
              },
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"drcId\": \"DRC-001\",\n  \"zone\": \"Residential\",\n  \"fsi\": 2.5,\n  \"area\": 1000,\n  \"location\": \"City Center\"\n}"
            },
            "url": {
              "raw": "{{baseUrl}}/api/drc/create-test",
              "host": ["{{baseUrl}}"],
              "path": ["api", "drc", "create-test"]
            }
          }
        },
        {
          "name": "List DRC (Sell)",
          "request": {
            "method": "POST",
            "header": [
              {
                "key": "Content-Type",
                "value": "application/json"
              },
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"drcId\": \"DRC-001\",\n  \"price\": 100000,\n  \"listingType\": \"sell\"\n}"
            },
            "url": {
              "raw": "{{baseUrl}}/api/drc/list",
              "host": ["{{baseUrl}}"],
              "path": ["api", "drc", "list"]
            }
          }
        },
        {
          "name": "List DRC (Rent)",
          "request": {
            "method": "POST",
            "header": [
              {
                "key": "Content-Type",
                "value": "application/json"
              },
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"drcId\": \"DRC-001\",\n  \"price\": 5000,\n  \"listingType\": \"rent\",\n  \"duration\": 12\n}"
            },
            "url": {
              "raw": "{{baseUrl}}/api/drc/list",
              "host": ["{{baseUrl}}"],
              "path": ["api", "drc", "list"]
            }
          }
        },
        {
          "name": "Unlist DRC",
          "request": {
            "method": "POST",
            "header": [
              {
                "key": "Content-Type",
                "value": "application/json"
              },
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"drcId\": \"DRC-001\"\n}"
            },
            "url": {
              "raw": "{{baseUrl}}/api/drc/unlist",
              "host": ["{{baseUrl}}"],
              "path": ["api", "drc", "unlist"]
            }
          }
        },
        {
          "name": "Buy DRC",
          "request": {
            "method": "POST",
            "header": [
              {
                "key": "Content-Type",
                "value": "application/json"
              },
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"drcId\": \"DRC-001\"\n}"
            },
            "url": {
              "raw": "{{baseUrl}}/api/drc/buy",
              "host": ["{{baseUrl}}"],
              "path": ["api", "drc", "buy"]
            }
          }
        },
        {
          "name": "Transfer DRC",
          "request": {
            "method": "POST",
            "header": [
              {
                "key": "Content-Type",
                "value": "application/json"
              },
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"drcId\": \"DRC-001\",\n  \"recipientEmail\": \"recipient@example.com\"\n}"
            },
            "url": {
              "raw": "{{baseUrl}}/api/drc/transfer",
              "host": ["{{baseUrl}}"],
              "path": ["api", "drc", "transfer"]
            }
          }
        },
        {
          "name": "Approve L1",
          "request": {
            "method": "POST",
            "header": [
              {
                "key": "Content-Type",
                "value": "application/json"
              },
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"drcId\": \"DRC-001\"\n}"
            },
            "url": {
              "raw": "{{baseUrl}}/api/drc/approve-l1",
              "host": ["{{baseUrl}}"],
              "path": ["api", "drc", "approve-l1"]
            }
          }
        },
        {
          "name": "Approve L2",
          "request": {
            "method": "POST",
            "header": [
              {
                "key": "Content-Type",
                "value": "application/json"
              },
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"drcId\": \"DRC-001\"\n}"
            },
            "url": {
              "raw": "{{baseUrl}}/api/drc/approve-l2",
              "host": ["{{baseUrl}}"],
              "path": ["api", "drc", "approve-l2"]
            }
          }
        },
        {
          "name": "Suspend DRC",
          "request": {
            "method": "POST",
            "header": [
              {
                "key": "Content-Type",
                "value": "application/json"
              },
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "body": {
              "mode": "raw",
              "raw": "{\n  \"drcId\": \"DRC-001\",\n  \"reason\": \"Violation of regulations\"\n}"
            },
            "url": {
              "raw": "{{baseUrl}}/api/drc/suspend",
              "host": ["{{baseUrl}}"],
              "path": ["api", "drc", "suspend"]
            }
          }
        },
        {
          "name": "Get Listings",
          "request": {
            "method": "GET",
            "header": [
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "url": {
              "raw": "{{baseUrl}}/api/drc/listings",
              "host": ["{{baseUrl}}"],
              "path": ["api", "drc", "listings"]
            }
          }
        },
        {
          "name": "Get Listings (Filtered)",
          "request": {
            "method": "GET",
            "header": [
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "url": {
              "raw": "{{baseUrl}}/api/drc/listings?listingType=sell",
              "host": ["{{baseUrl}}"],
              "path": ["api", "drc", "listings"],
              "query": [
                {
                  "key": "listingType",
                  "value": "sell"
                }
              ]
            }
          }
        },
        {
          "name": "Get My Assets",
          "request": {
            "method": "GET",
            "header": [
              {
                "key": "Authorization",
                "value": "Bearer {{token}}"
              }
            ],
            "url": {
              "raw": "{{baseUrl}}/api/drc/my-assets",
              "host": ["{{baseUrl}}"],
              "path": ["api", "drc", "my-assets"]
            }
          }
        }
      ]
    },
    {
      "name": "Utility",
      "item": [
        {
          "name": "Health Check",
          "request": {
            "method": "GET",
            "url": {
              "raw": "{{baseUrl}}/health",
              "host": ["{{baseUrl}}"],
              "path": ["health"]
            }
          }
        },
        {
          "name": "API Info",
          "request": {
            "method": "GET",
            "url": {
              "raw": "{{baseUrl}}/",
              "host": ["{{baseUrl}}"]
            }
          }
        }
      ]
    }
  ]
}
```

---

## 🚀 Quick Start Workflow

### Step 1: Register/Login
1. **POST** `/auth/signup` or `/auth/login`
2. Copy the `token` from response

### Step 2: Create Test DRC
1. **POST** `/api/drc/create-test`
2. Use the returned `drcId` for subsequent operations

### Step 3: List DRC (Citizen)
1. **POST** `/api/drc/list`
2. Must be logged in as `citizen` role

### Step 4: Buy DRC (Developer)
1. **POST** `/api/drc/buy`
2. Must be logged in as `developer` role

---

## ⚠️ Important Notes

1. **All endpoints except `/health` and `/` require authentication**
2. **Role-based access control:**
   - `citizen`: Can list, unlist
   - `developer`: Can buy, transfer
   - `authority`: Can approve (L1/L2), suspend
3. **DRC Status Flow:**
   - `pending` → `approved-l1` → `approved-l2` → `listed` → `sold`
4. **Token expires in 24 hours** (default)
5. **Base URL:** `http://localhost:3000`

---

## ✅ Endpoint Summary

| Method | Endpoint | Auth | Role Required |
|--------|----------|------|---------------|
| POST | `/auth/signup` | ❌ | - |
| POST | `/auth/login` | ❌ | - |
| GET | `/auth/me` | ✅ | Any |
| POST | `/api/drc/create-test` | ✅ | Any |
| POST | `/api/drc/list` | ✅ | Citizen |
| POST | `/api/drc/unlist` | ✅ | Citizen |
| POST | `/api/drc/buy` | ✅ | Developer |
| POST | `/api/drc/transfer` | ✅ | Developer |
| POST | `/api/drc/approve-l1` | ✅ | Authority L1 |
| POST | `/api/drc/approve-l2` | ✅ | Authority L2 |
| POST | `/api/drc/suspend` | ✅ | Authority |
| GET | `/api/drc/listings` | ✅ | Any |
| GET | `/api/drc/my-assets` | ✅ | Any |
| GET | `/health` | ❌ | - |
| GET | `/` | ❌ | - |

---

**All endpoints confirmed and tested!** ✅















