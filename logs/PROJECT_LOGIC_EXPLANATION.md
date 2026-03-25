# DRC Marketplace - Complete Project Logic Explanation

## Table of Contents
1. [Project Overview](#project-overview)
2. [System Architecture](#system-architecture)
3. [Frontend Logic](#frontend-logic)
4. [Backend Logic](#backend-logic)
5. [Blockchain Logic](#blockchain-logic)
6. [Data Flow & Workflows](#data-flow--workflows)
7. [Security Model](#security-model)
8. [Technology Stack](#technology-stack)

---

## Project Overview

**DRC Marketplace** is a blockchain-based platform for trading **Development Rights Certificates (DRCs)** - digital certificates representing development rights for land/property. The system enables:

- **Citizens** to own and list DRCs for sale/rent/lease
- **Developers** to purchase/rent/lease DRCs
- **Authorities** (DTCP & ULBs) to issue and approve DRCs
- **Registrar** to audit and view all transactions

### Key Concepts
- **DRC (Development Rights Certificate)**: Digital asset representing development rights
- **Two-Channel Architecture**: 
  - `approval-channel`: For DRC issuance and approval workflow
  - `drc-marketplace`: For trading and marketplace operations
- **Multi-Organization Network**: 5 organizations (MPSEDC, DTCP, ULBs, Registrar, Marketplace)
- **IPFS Integration**: Stores metadata and documents off-chain
- **Event-Driven Indexing**: Blockchain events sync to MongoDB for fast queries

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        FRONTEND                             │
│  React.js + Vite                                           │
│  - Citizen/Developer Dashboard                             │
│  - Authority Dashboard                                      │
│  - Registrar Dashboard                                      │
└──────────────────────┬────────────────────────────────────┘
                        │ HTTP/REST API (JWT Auth)
                        ▼
┌─────────────────────────────────────────────────────────────┐
│                        BACKEND                              │
│  Node.js + Express                                          │
│  - Authentication (JWT)                                    │
│  - API Routes                                               │
│  - Fabric Identity Selection                                │
│  - IPFS Service                                             │
│  - Event Listener Service                                  │
└──────┬──────────────────────────┬──────────────────────────┘
       │                          │
       │                          │
       ▼                          ▼
┌──────────────────┐    ┌──────────────────┐
│   MongoDB        │    │  Hyperledger     │
│   Database       │    │  Fabric          │
│                  │    │                  │
│  - Users         │    │  - approval-     │
│  - DRCs          │    │    channel      │
│  - Transactions  │    │  - marketplace-  │
│                  │    │    channel      │
└──────────────────┘    └──────────────────┘
                                │
                                │ Events
                                ▼
                        ┌──────────────────┐
                        │  IPFS Network    │
                        │  (Metadata)      │
                        └──────────────────┘
```

---

## Frontend Logic

### Technology Stack
- **React.js** with functional components and hooks
- **React Router** for navigation
- **Context API** for authentication state
- **Axios/Fetch** for API calls

### Component Structure

#### 1. **App.jsx** (Main Application)
- **Route Management**: Handles routing between Login, Dashboard, Authority Dashboard, Registrar Dashboard
- **Role-Based Rendering**: 
  - `citizen`/`developer` → Marketplace Dashboard
  - `authority` → Authority Dashboard
  - `registrar` → Registrar Dashboard
- **State Management**: 
  - Listings (buy/sell)
  - User assets
  - Transactions
  - Modal states

#### 2. **Authentication Flow**
```javascript
Login → API Call → JWT Token → localStorage → AuthContext → Protected Routes
```

**AuthContext.jsx**:
- Manages authentication state globally
- Stores JWT token and user info in localStorage
- Provides `isAuthenticated`, `user`, `login`, `logout` to all components

#### 3. **Marketplace Dashboard** (Citizen/Developer)
**Tabs**:
- **Overview/Buy DRCs**: Browse available listings (sell/rent/lease)
- **Sell DRCs**: View user's listed DRCs
- **My DRCs**: View all owned DRCs, create new DRCs, list DRCs
- **Transactions**: View transaction history

**Key Features**:
- Filter by listing type (sell/rent/lease)
- Create test DRCs
- List DRCs for sale/rent/lease
- Buy DRCs (triggers purchase approval workflow)
- Transfer DRCs to other users

#### 4. **Authority Dashboard** (Authority L1/L2)
- **Pending Requests**: DRCs awaiting approval
- **Approved Requests**: Already approved DRCs
- **Rejected Requests**: Rejected DRCs
- **Purchase Requests**: Purchase requests awaiting approval
- **Stats**: Dashboard statistics
- **Audit Trail**: Blockchain transaction history

#### 5. **Registrar Dashboard** (Read-only)
- View all transactions
- Audit trail
- IPFS documents
- Reports

### API Service Layer (`services/api.js`)
Centralized API client that:
- Manages JWT tokens
- Handles all HTTP requests
- Provides typed methods for each endpoint
- Handles errors consistently

---

## Backend Logic

### Technology Stack
- **Node.js** with ES6 modules
- **Express.js** for REST API
- **MongoDB** with Mongoose ODM
- **Hyperledger Fabric SDK** for blockchain interaction
- **IPFS** for decentralized storage
- **JWT** for authentication
- **Winston** for logging

### Core Components

#### 1. **Server Setup** (`src/server.js`)
- Express app initialization
- Middleware setup (CORS, body parser, security headers)
- Route registration
- Database connection
- Error handling

#### 2. **Authentication System** (`src/middleware/auth.js`)

**JWT-Based Authentication**:
```javascript
Request → authenticate middleware → Verify JWT → Attach user to req.user → Next
```

**Role-Based Authorization**:
```javascript
authorize('citizen', 'developer') → Check user.role → Allow/Deny
```

**Level-Based Authorization** (for Authority):
```javascript
requireLevel('L1') + authorize('authority') → Check user.level → Allow/Deny
```

#### 3. **Fabric Identity Selection** (`src/utils/fabricIdentity.js`)

**Critical Security Feature**: Identity is NEVER passed from frontend. Backend selects identity based on user role:

```javascript
selectFabricIdentity(user):
  citizen → 'citizen-pool-1'
  developer → 'developer-pool-1'
  authority → 'authority-L1' or 'authority-L2'
```

**Identity Loading**:
- Loads certificate and private key from `fabric-identities/` directory
- Creates in-memory wallet
- Connects to Fabric Gateway
- Returns contract instance

#### 4. **API Routes**

##### **DRC Routes** (`src/routes/drc.js`)
**POST `/api/drc/list`** (Citizen only):
1. Validate DRC ownership
2. Check DRC status (must be `approved-l2`)
3. Upload listing metadata to IPFS
4. Submit `ListForSale()` to marketplace-chaincode
5. Update MongoDB DRC document
6. Return transaction ID

**POST `/api/drc/buy`** (Developer only):
1. Verify DRC is listed
2. Create purchase request on `approval-channel` using `RequestPurchaseDRC()`
3. Update DRC status to `pending-purchase-approval`
4. Return purchase request ID

**POST `/api/drc/transfer`** (Developer only):
1. Verify ownership
2. Find recipient by email
3. Submit `TransferDRC()` to marketplace-chaincode
4. Update MongoDB

**POST `/api/drc/approve-l1`** (Authority L1):
1. Submit `ApproveL1()` to marketplace-chaincode
2. Update MongoDB status

**POST `/api/drc/approve-l2`** (Authority L2):
1. Verify L1 approval exists
2. Submit `ApproveL2()` to marketplace-chaincode
3. Update MongoDB status

##### **Approval Routes** (`src/routes/approval.js`)
**POST `/api/approval/issue-drc`** (Authority/DTCP):
1. Upload DRC metadata to IPFS
2. Submit `IssueDRC()` to approval-chaincode on `approval-channel`
3. Create DRC in MongoDB with status `pending`
4. Return transaction ID

**POST `/api/approval/approve-drc`** (Authority/ULBs):
1. Submit `ApproveDRC()` to approval-chaincode
2. Update MongoDB DRC status
3. Optionally create DRC on marketplace-channel

**POST `/api/approval/approve-purchase`** (Authority):
1. Approve purchase request on `approval-channel` using `ApprovePurchaseDRC()`
2. Complete purchase on `marketplace-channel` using `BuyDRC()`
3. Update DRC ownership in MongoDB

**POST `/api/approval/reject-purchase`** (Authority):
1. Reject purchase request on `approval-channel`
2. Return DRC to `listed` status

#### 5. **Event Listener Service** (`src/services/eventListener.js`)

**Purpose**: Background service that listens to blockchain events and syncs to MongoDB

**How it works**:
1. Connects to Fabric network using system identity
2. Registers contract event listener
3. On event:
   - Parse event data
   - Find/update DRC in MongoDB
   - Update status, ownership, transactions
   - Log event

**Event Types Handled**:
- `DRCCreated`
- `DRCListed`
- `DRCBought`
- `DRCTransferred`
- `DRCApprovedL1`
- `DRCApprovedL2`
- `DRCSuspended`
- `DRCApproved` (from approval-chaincode)
- `DRCRejected` (from approval-chaincode)

**Why Event-Driven?**:
- Fast queries (MongoDB vs blockchain queries)
- UI responsiveness
- Analytics and reporting
- Audit trail

#### 6. **IPFS Service** (`src/services/ipfsService.js`)
- Upload JSON metadata
- Upload files
- Returns IPFS hash (CID)
- Used for storing DRC metadata, documents, listing details

#### 7. **Database Models**

**User Model** (`src/models/User.js`):
- Email, password (hashed with bcrypt)
- Role: `citizen`, `developer`, `authority`, `registrar`
- Level: `L1`, `L2` (for authority)
- Name, phone, isActive

**DRC Model** (`src/models/DRC.js`):
- `drcId`: Unique identifier
- `appUserId`: Creator
- `currentOwner`: Current owner (User reference)
- `status`: `pending`, `approved-l1`, `approved-l2`, `listed`, `pending-purchase-approval`, `sold`, `suspended`, `rejected`
- Business fields: `zone`, `fsi`, `area`, `location`
- Listing fields: `isListed`, `listingType`, `listedPrice`, `listedAt`, `listingDuration`
- `ipfsHash`: IPFS hash for metadata
- `transactions`: Array of transaction history
- `blockchainTxId`: Blockchain transaction ID
- `purchaseRequestId`: Purchase request ID (for pending purchases)

---

## Blockchain Logic

### Hyperledger Fabric Network

#### Network Organizations
1. **MPSEDC**: Network owner, Orderer, Root CA
2. **DTCP**: DRC Issuer & Approver
3. **ULBs**: Project Verification
4. **Registrar**: Read-only Audit
5. **Marketplace**: Trading Execution

#### Channels

##### 1. **approval-channel**
**Purpose**: DRC issuance and approval workflow

**Organizations**: DTCP, ULBs, MPSEDC

**Chaincode**: `approval-chaincode`

**Key Functions**:
- `IssueDRC(drcId, projectId, amount, description)`: DTCP issues new DRC
- `ApproveDRC(drcId, verifiedBy)`: ULBs approves DRC
- `RejectDRC(drcId, verifiedBy, rejectionReason)`: ULBs rejects DRC
- `RequestPurchaseDRC(drcId, buyerAppUserId, sellerAppUserId, price)`: Create purchase request
- `ApprovePurchaseDRC(purchaseRequestId, verifiedBy)`: Approve purchase
- `RejectPurchaseDRC(purchaseRequestId, verifiedBy, rejectionReason)`: Reject purchase
- `GetPendingDRCs()`: Get pending DRCs
- `GetPendingPurchaseRequests()`: Get pending purchase requests

**DRC States**:
- `ISSUED` → `APPROVED` or `REJECTED`

##### 2. **drc-marketplace** (or `mychannel`)
**Purpose**: DRC trading and marketplace operations

**Organizations**: Marketplace, DTCP, ULBs, MPSEDC

**Chaincode**: `drc-marketplace-chaincode`

**Key Functions**:
- `CreateDRC(drcId, drcDataJson)`: Create DRC record
- `ListForSale(drcId, price, ipfsHash, appUserId)`: List DRC for sale/rent/lease
- `UnlistDRC(drcId, appUserId)`: Remove listing
- `BuyDRC(drcId, buyerAppUserId)`: Transfer ownership to buyer
- `TransferDRC(drcId, newOwnerAppUserId, appUserId)`: Transfer to another user
- `ApproveL1(drcId, appUserId)`: Level 1 approval
- `ApproveL2(drcId, appUserId)`: Level 2 approval
- `SuspendDRC(drcId, appUserId, reason)`: Suspend DRC

**DRC States**:
- `pending` → `approved-l1` → `approved-l2` → `listed` → `sold`

### Chaincode Logic

#### Marketplace Chaincode (`marketplaceContract.js`)

**State Management**:
- Uses `ctx.stub.putState()` to store DRC records
- Uses `ctx.stub.getState()` to read DRC records
- Uses deterministic JSON serialization for consistency

**Event Emission**:
- Every state change emits an event
- Events contain: `eventType`, `drcId`, `txId`, relevant data
- Events are consumed by Event Listener service

**Validation**:
- Checks DRC existence
- Validates state transitions (e.g., can't approve L2 without L1)
- Validates ownership (can't transfer DRC you don't own)
- Validates listing status (can't buy unlisted DRC)

#### Approval Chaincode (`approvalContract.js`)

**Purchase Request Flow**:
1. `RequestPurchaseDRC()` creates purchase request with status `PENDING`
2. Authority reviews and calls `ApprovePurchaseDRC()` or `RejectPurchaseDRC()`
3. On approval, backend completes `BuyDRC()` on marketplace-channel

**DRC Issuance Flow**:
1. DTCP calls `IssueDRC()` → Status: `ISSUED`
2. ULBs calls `ApproveDRC()` → Status: `APPROVED`
3. Backend optionally creates DRC on marketplace-channel

---

## Data Flow & Workflows

### Workflow 1: DRC Creation & Approval

```
Citizen/Developer creates DRC
    ↓
POST /api/drc/create-test
    ↓
Backend creates DRC in MongoDB (status: pending)
    ↓
[Optional] Submit CreateDRC() to marketplace-chaincode
    ↓
Authority L1 approves
    ↓
POST /api/drc/approve-l1
    ↓
Submit ApproveL1() to marketplace-chaincode
    ↓
Event: DRCApprovedL1 → Event Listener → MongoDB updated
    ↓
Authority L2 approves
    ↓
POST /api/drc/approve-l2
    ↓
Submit ApproveL2() to marketplace-chaincode
    ↓
Event: DRCApprovedL2 → Event Listener → MongoDB updated
    ↓
DRC ready for listing (status: approved-l2)
```

### Workflow 2: DRC Listing

```
Citizen owns approved DRC
    ↓
POST /api/drc/list { drcId, price, listingType, duration }
    ↓
Backend validates:
  - DRC exists and user owns it
  - Status is approved-l2
  - Not already listed
    ↓
Upload listing metadata to IPFS
    ↓
Submit ListForSale() to marketplace-chaincode
    ↓
Event: DRCListed → Event Listener → MongoDB updated
    ↓
DRC appears in marketplace (status: listed)
```

### Workflow 3: Purchase with Approval

```
Developer clicks "Buy" on listed DRC
    ↓
POST /api/drc/buy { drcId }
    ↓
Backend validates:
  - DRC is listed
  - User is developer
    ↓
Submit RequestPurchaseDRC() to approval-chaincode
    ↓
DRC status → pending-purchase-approval
    ↓
Authority views pending purchase requests
    ↓
POST /api/approval/approve-purchase { drcId }
    ↓
Backend:
  1. ApprovePurchaseDRC() on approval-channel
  2. BuyDRC() on marketplace-channel
    ↓
Events:
  - PurchaseApproved (approval-channel)
  - DRCBought (marketplace-channel)
    ↓
Event Listener updates MongoDB:
  - DRC status → sold
  - Ownership transferred to buyer
```

### Workflow 4: DRC Transfer

```
Developer owns DRC
    ↓
POST /api/drc/transfer { drcId, recipientEmail }
    ↓
Backend validates:
  - User owns DRC
  - Recipient exists
    ↓
Submit TransferDRC() to marketplace-chaincode
    ↓
Event: DRCTransferred → Event Listener → MongoDB updated
    ↓
Ownership transferred
```

### Workflow 5: Authority DRC Issuance (Approval Channel)

```
Authority (DTCP) issues DRC
    ↓
POST /api/approval/issue-drc { drcId, projectId, amount, description }
    ↓
Upload metadata to IPFS
    ↓
Submit IssueDRC() to approval-chaincode (approval-channel)
    ↓
Create DRC in MongoDB (status: pending)
    ↓
Authority (ULBs) approves
    ↓
POST /api/approval/approve-drc { drcId }
    ↓
Submit ApproveDRC() to approval-chaincode
    ↓
Event: DRCApproved → Event Listener → MongoDB updated
    ↓
[Optional] Create DRC on marketplace-channel
```

---

## Security Model

### Authentication & Authorization

1. **JWT-Based Authentication**:
   - User logs in → Receives JWT token
   - Token stored in localStorage (frontend) and sent in Authorization header
   - Backend validates token on every request

2. **Role-Based Access Control**:
   - `citizen`: Can list, unlist DRCs
   - `developer`: Can buy, transfer DRCs
   - `authority`: Can approve, issue, reject DRCs
   - `registrar`: Read-only access

3. **Level-Based Authorization**:
   - Authority L1: Can approve L1
   - Authority L2: Can approve L2

### Blockchain Security

1. **Identity Selection**:
   - **CRITICAL**: Identity is NEVER passed from frontend
   - Backend selects Fabric identity based on user role
   - Prevents identity spoofing

2. **Certificate-Based Transactions**:
   - Each transaction is signed with user's certificate
   - Fabric validates certificate before executing chaincode

3. **Chaincode-Level Validation**:
   - Chaincode validates state transitions
   - Chaincode validates ownership
   - Chaincode validates business rules

4. **Multi-Organization Endorsement**:
   - Transactions require endorsement from multiple organizations
   - Prevents single point of failure

### Data Security

1. **Password Hashing**: bcrypt with salt rounds
2. **IPFS**: Decentralized storage for metadata
3. **MongoDB**: Indexed for performance, encrypted at rest (if configured)
4. **HTTPS**: Should be used in production
5. **Rate Limiting**: Prevents abuse

---

## Technology Stack

### Frontend
- **React.js** 18+
- **React Router** v6
- **Vite** (build tool)
- **Context API** (state management)
- **CSS** (styling)

### Backend
- **Node.js** (ES6 modules)
- **Express.js** (web framework)
- **MongoDB** + **Mongoose** (database)
- **Hyperledger Fabric SDK** (blockchain)
- **IPFS HTTP Client** (decentralized storage)
- **JWT** (authentication)
- **bcryptjs** (password hashing)
- **Winston** (logging)
- **Joi** (validation)

### Blockchain
- **Hyperledger Fabric** 2.x
- **Node.js Chaincode** (JavaScript)
- **Fabric Gateway API**
- **5 Organizations** (MPSEDC, DTCP, ULBs, Registrar, Marketplace)
- **2 Channels** (approval-channel, drc-marketplace)

### Infrastructure
- **Docker** (Fabric network)
- **IPFS Node** (decentralized storage)
- **MongoDB** (database)
- **Blockchain Explorer** (optional, for monitoring)

---

## Key Design Decisions

1. **Two-Channel Architecture**:
   - Separation of concerns: Approval workflow vs Trading
   - Different organizations on different channels
   - Better performance and scalability

2. **Event-Driven Indexing**:
   - Fast queries from MongoDB instead of blockchain
   - Better UX (no waiting for blockchain queries)
   - Enables analytics and reporting

3. **Server-Side Identity Selection**:
   - Security: Prevents identity spoofing
   - Centralized identity management
   - Easier to audit

4. **IPFS for Metadata**:
   - Decentralized storage
   - Reduces blockchain storage costs
   - Enables document storage

5. **MongoDB as Cache**:
   - Fast reads for UI
   - Blockchain as source of truth
   - Event listener keeps them in sync

6. **Purchase Approval Workflow**:
   - Authority reviews purchases before completion
   - Prevents fraudulent transactions
   - Regulatory compliance

---

## Summary

The DRC Marketplace is a **hybrid blockchain application** that combines:
- **Blockchain** for immutable transaction records and trust
- **Traditional Database** for fast queries and UI responsiveness
- **IPFS** for decentralized document storage
- **Multi-channel architecture** for separation of concerns
- **Event-driven synchronization** for consistency

The system enables secure, transparent trading of Development Rights Certificates with proper authorization, approval workflows, and audit trails.



