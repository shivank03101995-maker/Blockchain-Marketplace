# 🚀 Complete Setup Guide: Frontend ↔ Backend ↔ Blockchain/IPFS

## ✅ Connection Status

All core services are connected and working:
- ✅ **IPFS**: Running on `http://localhost:5001`
- ✅ **MongoDB**: Connected to `drc-marketplace` database
- ✅ **Blockchain**: Connection profile configured for `drc-marketplace` channel
- ✅ **Backend API**: Running on `http://localhost:3000`
- ✅ **Frontend**: Configured to connect to backend

## 📋 Quick Start

### 1. Start All Services

#### Terminal 1: Backend API Server
```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/drc-mrketplace-ipfs
npm start
```

#### Terminal 2: Event Listener (Optional but Recommended)
```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/drc-mrketplace-ipfs
npm run event-listener
```

#### Terminal 3: Frontend Development Server
```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/drc-mrketplace-ipfs/drc-marketplace-frontened
npm run dev
```

### 2. Verify Connections

Run the connection test script:
```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/drc-mrketplace-ipfs
node test-connections.js
```

## 🔧 Configuration Files

### Backend Configuration (`.env`)
Located at: `/home/ssingh1/Desktop/DRC-MarKEt/drc-mrketplace-ipfs/.env`

Key settings:
- `MONGODB_URI=mongodb://localhost:27017/drc-marketplace`
- `IPFS_API_URL=http://localhost:5001`
- `FABRIC_CHANNEL_NAME=drc-marketplace`
- `FABRIC_CHAINCODE_NAME=drc-marketplace-chaincode`
- `FABRIC_MSP_ID=MarketplaceMSP`
- `PORT=3000`

### Frontend Configuration (`.env`)
Located at: `/home/ssingh1/Desktop/DRC-MarKEt/drc-mrketplace-ipfs/drc-marketplace-frontened/.env`

Key settings:
- `VITE_API_URL=http://localhost:3000`

## 🌐 API Endpoints

### Backend API Base URL
- **Development**: `http://localhost:3000`
- **Health Check**: `GET http://localhost:3000/health`

### Frontend API Service
- **Base URL**: Configured via `VITE_API_URL` environment variable
- **Default**: `http://localhost:3000`

## 🔗 Communication Flow

### 1. Frontend → Backend
```
Frontend (React/Vite) 
  → API Service (api.js)
  → HTTP Request to Backend
  → Express.js Server (server.js)
```

### 2. Backend → Blockchain
```
Express.js Route (drc.js)
  → Fabric Identity Selection (fabricIdentity.js)
  → Hyperledger Fabric Gateway
  → Chaincode Execution (marketplaceContract.js)
```

### 3. Backend → IPFS
```
Express.js Route (drc.js)
  → IPFS Service (ipfsService.js)
  → IPFS Client (ipfs.js)
  → IPFS Daemon (localhost:5001)
```

### 4. Backend → MongoDB
```
Express.js Route (drc.js)
  → Mongoose Models (DRC.js, User.js)
  → MongoDB Connection (database.js)
  → MongoDB Database (localhost:27017)
```

## 🧪 Testing Connections

### Test IPFS
```bash
curl -X POST http://localhost:5001/api/v0/version
```

### Test Backend API
```bash
curl http://localhost:3000/health
```

### Test MongoDB
```bash
mongosh mongodb://localhost:27017/drc-marketplace
```

### Test Blockchain
```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network
export FABRIC_CFG_PATH=$PWD/../config
export PATH=${PWD}/../bin:$PATH
. scripts/envVar.sh
setGlobals marketplace
peer lifecycle chaincode querycommitted --channelID drc-marketplace --name drc-marketplace-chaincode
```

## 🐛 Troubleshooting

### Frontend Cannot Connect to Backend

1. **Check Backend is Running**:
   ```bash
   curl http://localhost:3000/health
   ```

2. **Check CORS Configuration**:
   - Backend `server.js` has CORS enabled
   - Verify `CORS_ORIGIN` in `.env` (default: `*`)

3. **Check Frontend API URL**:
   - Verify `VITE_API_URL` in frontend `.env`
   - Should be `http://localhost:3000`

4. **Check Browser Console**:
   - Open browser DevTools (F12)
   - Check Network tab for failed requests
   - Check Console for CORS errors

### Backend Cannot Connect to Blockchain

1. **Check Fabric Network is Running**:
   ```bash
   docker ps | grep peer
   ```

2. **Check Connection Profile**:
   - Verify `connection-profile.json` exists
   - Check `FABRIC_CONNECTION_PROFILE` in `.env`

3. **Check Fabric Identities**:
   - Verify identity certificates exist in `fabric-identities/`
   - Check file permissions (should be 600)

### Backend Cannot Connect to IPFS

1. **Check IPFS is Running**:
   ```bash
   curl -X POST http://localhost:5001/api/v0/version
   ```

2. **Start IPFS if Not Running**:
   ```bash
   cd /home/ssingh1/Desktop/DRC-MarKEt/drc-mrketplace-ipfs
   ./start-ipfs.sh
   ```

### Backend Cannot Connect to MongoDB

1. **Check MongoDB is Running**:
   ```bash
   sudo systemctl status mongod
   ```

2. **Start MongoDB if Not Running**:
   ```bash
   sudo systemctl start mongod
   ```

## 📝 Next Steps

1. **Start All Services** (see Quick Start above)
2. **Open Frontend**: Navigate to `http://localhost:5173` (or the port Vite assigns)
3. **Login/Register**: Create a user account
4. **Create Test DRC**: Use the "Create Test DRC" button
5. **List DRC**: List a DRC for sale
6. **Verify on Blockchain**: Check that transactions are recorded

## 🎯 Key Files

### Backend
- `src/server.js` - Express server setup
- `src/routes/drc.js` - DRC API routes
- `src/utils/fabricIdentity.js` - Blockchain connection
- `src/services/ipfsService.js` - IPFS integration
- `src/config/database.js` - MongoDB connection

### Frontend
- `src/services/api.js` - API service for backend communication
- `src/App.jsx` - Main application component
- `src/context/AuthContext.jsx` - Authentication context

### Configuration
- `.env` - Backend environment variables
- `drc-marketplace-frontened/.env` - Frontend environment variables
- `connection-profile.json` - Fabric network configuration

## ✅ Verification Checklist

- [ ] IPFS daemon is running
- [ ] MongoDB is running
- [ ] Fabric network is running (Docker containers)
- [ ] Backend API server is running
- [ ] Event listener is running (optional)
- [ ] Frontend dev server is running
- [ ] All connections test successfully (`node test-connections.js`)
- [ ] Frontend can access backend API
- [ ] Backend can connect to blockchain
- [ ] Backend can connect to IPFS
- [ ] Backend can connect to MongoDB

