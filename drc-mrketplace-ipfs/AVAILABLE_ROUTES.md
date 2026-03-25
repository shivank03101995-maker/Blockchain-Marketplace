# Available API Routes

## Base URL
```
http://localhost:3000
```

## Public Endpoints (No Authentication Required)

### GET /
Get API information and available endpoints
```bash
curl http://localhost:3000/
```

### GET /health
Health check endpoint
```bash
curl http://localhost:3000/health
```

## Authentication Endpoints

### POST /auth/signup
Register a new user
```bash
curl -X POST http://localhost:3000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "password123",
    "role": "citizen",
    "name": "John Doe"
  }'
```

### POST /auth/login
Login and get JWT token
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "password123"
  }'
```

### GET /auth/me
Get current user (requires JWT token)
```bash
curl http://localhost:3000/auth/me \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

## DRC Transaction Endpoints (Require Authentication)

### POST /api/drc/list
List DRC for sale (Citizen only)
```bash
curl -X POST http://localhost:3000/api/drc/list \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "drcId": "DRC-001",
    "price": 100000
  }'
```

### POST /api/drc/buy
Buy DRC (Developer only)
```bash
curl -X POST http://localhost:3000/api/drc/buy \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "drcId": "DRC-001"
  }'
```

### POST /api/drc/transfer
Transfer DRC (Developer only)
```bash
curl -X POST http://localhost:3000/api/drc/transfer \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "drcId": "DRC-001",
    "recipientEmail": "developer@example.com"
  }'
```

### POST /api/drc/approve-l1
Approve DRC at L1 (Authority L1 only)
```bash
curl -X POST http://localhost:3000/api/drc/approve-l1 \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "drcId": "DRC-001"
  }'
```

### POST /api/drc/approve-l2
Approve DRC at L2 (Authority L2 only)
```bash
curl -X POST http://localhost:3000/api/drc/approve-l2 \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "drcId": "DRC-001"
  }'
```

### POST /api/drc/suspend
Suspend DRC (Authority only)
```bash
curl -X POST http://localhost:3000/api/drc/suspend \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "drcId": "DRC-001",
    "reason": "Violation"
  }'
```

## Query Endpoints (Require Authentication)

### GET /api/drc/listings
Get all listed DRCs
```bash
curl http://localhost:3000/api/drc/listings \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### GET /api/drc/my-assets
Get user's DRCs
```bash
curl http://localhost:3000/api/drc/my-assets \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

## Quick Test

1. **Test health endpoint:**
```bash
curl http://localhost:3000/health
```

2. **Register a user:**
```bash
curl -X POST http://localhost:3000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "test123456",
    "role": "citizen",
    "name": "Test User"
  }'
```

3. **Login:**
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "test123456"
  }'
```

4. **Use the token from login response in subsequent requests**

## Common Issues

### "Route not found"
- Check the URL path (case-sensitive)
- Ensure you're using the correct HTTP method (GET, POST, etc.)
- Check if the server is running: `curl http://localhost:3000/health`

### "Unauthorized" or "No token provided"
- You need to login first to get a JWT token
- Include the token in the Authorization header: `Authorization: Bearer YOUR_TOKEN`

### "Access denied. Insufficient permissions"
- Check your user role matches the endpoint requirements
- Citizen: can list DRCs
- Developer: can buy and transfer DRCs
- Authority: can approve and suspend DRCs


