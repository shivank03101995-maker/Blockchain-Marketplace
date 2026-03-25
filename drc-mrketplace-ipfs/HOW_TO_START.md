# How to Start the DRC Marketplace API

## Quick Start (Recommended)

Start both API server and event listener together:

```bash
npm run start:all
```

This will start:
- ✅ API Server on port 3000 (default)
- ✅ Event Listener (background service)

## Alternative: Start Separately

### Option 1: Start API Server Only
```bash
npm start
```

### Option 2: Start with Auto-Reload (Development)
```bash
npm run dev
```

### Option 3: Start Event Listener Only
```bash
npm run event-listener
```

## First Time Setup

1. **Install dependencies** (if not done):
```bash
npm install
```

2. **Configure environment**:
```bash
# .env file should already be created from .env.example
# Edit .env with your MongoDB and Fabric configuration
nano .env
```

3. **Required Configuration in .env**:
   - `MONGODB_URI` - MongoDB connection string
   - `JWT_SECRET` - Strong random secret (min 32 characters)
   - `FABRIC_IDENTITY_BASE_PATH` - Path to Fabric certificates
   - `FABRIC_CHANNEL_NAME` - Fabric channel name
   - `FABRIC_CHAINCODE_NAME` - Chaincode name

4. **Set up Fabric Connection Profile**:
```bash
cp connection-profile.example.json connection-profile.json
# Edit connection-profile.json with your Fabric network details
```

5. **Set up Fabric Identities**:
   - Create `fabric-identities/` directory
   - Add certificates for each identity:
     - `citizen-pool-1/` (cert.pem, key.pem)
     - `developer-pool-1/` (cert.pem, key.pem)
     - `authority-L1/` (cert.pem, key.pem)
     - `authority-L2/` (cert.pem, key.pem)

## Verify It's Running

1. **Check API Health**:
```bash
curl http://localhost:3000/health
```

Expected response:
```json
{
  "success": true,
  "message": "DRC Marketplace API is running",
  "timestamp": "2024-12-24T..."
}
```

2. **Check Logs**:
```bash
# API logs
tail -f logs/combined.log

# Error logs
tail -f logs/error.log
```

## Troubleshooting

### MongoDB Connection Error
- Ensure MongoDB is running: `sudo systemctl status mongod`
- Check `MONGODB_URI` in `.env`

### Fabric Connection Error
- Verify Fabric network is running
- Check `connection-profile.json` exists and is configured
- Verify certificate paths in `fabric-identities/`

### Port Already in Use
- Change `PORT` in `.env` file
- Or stop the process using port 3000

### Event Listener Not Starting
- Check Fabric network is accessible
- Verify `EVENT_LISTENER_IDENTITY` in `.env` matches an existing identity

## Production Deployment

For production, use a process manager:

```bash
# Using PM2
npm install -g pm2
pm2 start src/server.js --name drc-api
pm2 start src/services/eventListener.js --name drc-event-listener
pm2 save
```

Or use the combined startup:
```bash
pm2 start src/startup.js --name drc-marketplace
pm2 save
```

