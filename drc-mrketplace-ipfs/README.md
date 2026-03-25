# DRC Marketplace API

Secure Blockchain-Based Transferable Development Rights (TDR/DRC) Marketplace API built with Node.js, Express, and Hyperledger Fabric.

## Architecture

- **App Layer**: User authentication and role management (JWT-based)
- **Fabric Identity Selection**: Centralized identity mapping based on user roles
- **Blockchain Layer**: Hyperledger Fabric for DRC transactions
- **Event Listener**: Background service for indexing blockchain events to DB

## Security Features

- JWT-based authentication with role enforcement
- Rate limiting on all endpoints
- Fabric identity selection (never from frontend)
- Certificate-based transaction signing
- Chaincode-level role validation
- Event-driven indexing (no direct blockchain queries for reads)

## Setup

1. Install dependencies:
```bash
npm install
```

2. Copy environment file:
```bash
cp .env.example .env
```

3. Configure your `.env` file with proper values

4. Set up Fabric identities in `./fabric-identities/` directory

5. Start the server:
```bash
npm start
```

6. Start event listener (separate process):
```bash
npm run event-listener
```

## API Endpoints

### Authentication
- `POST /auth/signup` - User registration
- `POST /auth/login` - User login
- `GET /auth/me` - Get current user

### DRC Transactions
- `POST /api/drc/list` - List DRC for sale (Citizen)
- `POST /api/drc/buy` - Buy DRC (Developer)
- `POST /api/drc/transfer` - Transfer DRC (Developer)
- `POST /api/drc/approve-l1` - Approve DRC (Authority L1)
- `POST /api/drc/approve-l2` - Approve DRC (Authority L2)
- `POST /api/drc/suspend` - Suspend DRC (Authority)

### Query APIs
- `GET /api/drc/listings` - Get all listings
- `GET /api/drc/my-assets` - Get user's DRCs

## Important Security Notes

1. **Never pass identity from frontend** - Identity selection happens server-side
2. **Chaincode validates roles** - API only selects identity, chaincode enforces rules
3. **Read from indexed DB** - Query APIs use event-driven DB, not direct blockchain queries
4. **Certificate security** - Store certificates securely (file perms/vault)

