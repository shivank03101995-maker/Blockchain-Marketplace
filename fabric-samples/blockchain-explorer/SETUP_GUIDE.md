# Blockchain Explorer Setup Guide (NPM Installation)

This guide will help you set up and run the Hyperledger Blockchain Explorer using npm (without Docker).

## Prerequisites

✅ Node.js v16.20.2 (installed)
✅ npm 8.19.4 (installed)
✅ PostgreSQL 18.1 (installed)
✅ Hyperledger Fabric network running

## Setup Steps

### 1. Database Setup

Run the database setup script to create the database and schema:

```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/blockchain-explorer
bash setup-database.sh
```

This will:
- Create PostgreSQL user `hppoc` with password `password`
- Create database `fabricexplorer`
- Initialize all required tables

**Note**: You may need to enter your sudo password when running this script.

### 2. Configuration

The explorer is already configured with:
- **Database**: PostgreSQL on localhost:5432
- **Database Name**: fabricexplorer
- **Database User**: hppoc
- **Database Password**: password
- **Port**: 8080
- **Connection Profile**: Already configured for your test-network

### 3. Build the Project

The project has been built. If you need to rebuild:

```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/blockchain-explorer
npm run build
```

### 4. Start the Explorer

Start the explorer using npm:

```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/blockchain-explorer
npm start
```

Or use the start script directly:

```bash
cd /home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/blockchain-explorer
./start.sh
```

### 5. Access the Explorer

Once started, access the explorer at:
- **URL**: http://localhost:8080
- **Default Username**: exploreradmin
- **Default Password**: exploreradminpw

## Configuration Files

- **Database Config**: `app/explorerconfig.json`
- **App Config**: `app/appconfig.json`
- **Network Config**: `app/platform/fabric/config.json`
- **Connection Profile**: `app/platform/fabric/connection-profile/test-network.json`

## Troubleshooting

### Database Connection Issues

If you encounter database connection errors:
1. Verify PostgreSQL is running: `sudo systemctl status postgresql`
2. Check database exists: `sudo -u postgres psql -c "\l" | grep fabricexplorer`
3. Verify user permissions: `sudo -u postgres psql -c "\du" | grep hppoc`

### Port Conflicts

If port 8080 is already in use, you can change it:
1. Edit `app/appconfig.json` and change the port
2. Or set environment variable: `export PORT=8081`

### Certificate Path Issues

If you see certificate errors, verify the paths in:
`app/platform/fabric/connection-profile/test-network.json`

All paths should point to:
`/home/ssingh1/Desktop/DRC-MarKEt/fabric-samples/test-network/organizations/...`

## Logs

Logs are located in:
- Application logs: `logs/app/app.log`
- Database logs: `logs/db/db.log`
- Console logs: `logs/console/console.log`

## Stop the Explorer

Press `Ctrl+C` in the terminal where the explorer is running, or:

```bash
pkill -f "node.*main.js"
```

## Network Configuration

The explorer is configured to connect to:
- **Orderer**: localhost:7050
- **Peers**:
  - peer0.dtcp.example.com:7051
  - peer0.ulbs.example.com:8051
  - peer0.marketplace.example.com:10051
  - peer0.registrar.example.com:9051

**Channels**:
- drc-marketplace
- approval-channel
- audit-channel

## Next Steps

1. Run the database setup script
2. Start the explorer
3. Access http://localhost:8080
4. Login with exploreradmin/exploreradminpw
5. The explorer will automatically sync blocks from your Fabric network












