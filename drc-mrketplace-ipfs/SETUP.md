# Setup Guide

## Prerequisites

- Node.js (v18 or higher)
- MongoDB (v5 or higher)
- Hyperledger Fabric network running
- Fabric identities configured

## Installation

1. **Install dependencies:**
```bash
npm install
```

2. **Configure environment:**
```bash
cp .env.example .env
```

Edit `.env` with your configuration:
- MongoDB connection string
- JWT secret (use a strong random string in production)
- Fabric network configuration
- Certificate paths

3. **Set up Fabric Connection Profile:**
```bash
cp connection-profile.example.json connection-profile.json
```

Edit `connection-profile.json` with your Fabric network details.

4. **Set up Fabric Identities:**

Create the following directory structure:
```
fabric-identities/
├── citizen-pool-1/
│   ├── cert.pem
│   └── key.pem
├── developer-pool-1/
│   ├── cert.pem
│   └── key.pem
├── authority-L1/
│   ├── cert.pem
│   └── key.pem
└── authority-L2/
    ├── cert.pem
    └── key.pem
```

**Important:** 
- Set file permissions to 600 (owner read/write only)
- Never commit certificates to version control
- In production, use Vault or similar secret management

5. **Set certificate permissions:**
```bash
chmod 600 fabric-identities/**/*.pem
```

## Running the Application

### Start API Server
```bash
npm start
# or for development with auto-reload
npm run dev
```

### Start Event Listener (Separate Process)
```bash
npm run event-listener
```

The event listener must run continuously to keep the database index updated.

## Verification

1. **Health Check:**
```bash
curl http://localhost:3000/health
```

2. **Test Signup:**
```bash
curl -X POST http://localhost:3000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "testpassword123",
    "role": "citizen",
    "name": "Test User"
  }'
```

3. **Test Login:**
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "testpassword123"
  }'
```

## Production Deployment

### Security Checklist

- [ ] Change JWT_SECRET to a strong random value
- [ ] Use environment-specific MongoDB connection
- [ ] Configure proper CORS origins
- [ ] Set up SSL/TLS certificates
- [ ] Use Vault or similar for certificate storage
- [ ] Configure firewall rules
- [ ] Set up monitoring and logging
- [ ] Enable rate limiting (adjust limits as needed)
- [ ] Set up backup strategy for MongoDB
- [ ] Configure process manager (PM2, systemd, etc.)

### Process Management

**Using PM2:**
```bash
# Install PM2
npm install -g pm2

# Start API server
pm2 start src/server.js --name drc-api

# Start event listener
pm2 start src/services/eventListener.js --name drc-event-listener

# Save PM2 configuration
pm2 save

# Set up PM2 to start on boot
pm2 startup
```

**Using systemd:**
Create service files for both API server and event listener.

### Environment Variables

Ensure all required environment variables are set:
- `JWT_SECRET` - Strong random secret
- `MONGODB_URI` - MongoDB connection string
- `FABRIC_IDENTITY_BASE_PATH` - Path to Fabric identities
- `FABRIC_CHANNEL_NAME` - Fabric channel name
- `FABRIC_CHAINCODE_NAME` - Chaincode name
- `NODE_ENV` - Set to "production"

## Troubleshooting

### MongoDB Connection Issues
- Verify MongoDB is running
- Check connection string format
- Verify network connectivity

### Fabric Connection Issues
- Verify Fabric network is running
- Check connection profile configuration
- Verify certificate paths and permissions
- Check Fabric network logs

### Event Listener Not Working
- Verify event listener has proper identity
- Check Fabric network event configuration
- Verify database connection
- Check event listener logs

### Authentication Issues
- Verify JWT_SECRET is set
- Check token expiry configuration
- Verify user exists in database
- Check password hashing

## Architecture Notes

### Identity Selection Flow

1. User authenticates → Receives JWT token
2. User makes request → JWT validated
3. Server selects Fabric identity based on user role:
   - Citizen → `citizen-pool-1`
   - Developer → `developer-pool-1`
   - Authority → `authority-{level}`
4. Transaction signed with selected identity
5. Chaincode validates role and ownership

### Event-Driven Indexing

1. Blockchain event occurs
2. Event listener receives event
3. Event listener updates database index
4. Query APIs read from database (not blockchain)

This ensures:
- Fast query performance
- Audit trail
- Analytics capabilities
- UI responsiveness

