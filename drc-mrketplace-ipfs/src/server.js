import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDB } from './config/database.js';
import { securityHeaders, apiLimiter, errorHandler, requestLogger } from './middleware/security.js';
import authRoutes from './routes/auth.js';
import drcRoutes from './routes/drc.js';
import authorityRoutes from './routes/authority.js';
import registrarRoutes from './routes/registrar.js';
import approvalRoutes from './routes/approval.js';
import logger from './utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables (from project root so BYPASS_OTP etc. are found regardless of cwd)
const envPath = path.join(__dirname, '..', '.env');
dotenv.config({ path: envPath });
dotenv.config(); // fallback to cwd .env

// Set environment variables for Fabric SDK
// DISCOVERY_AS_LOCALHOST tells the SDK to treat discovery service addresses as localhost
process.env.DISCOVERY_AS_LOCALHOST = 'true';

// Create logs directory if it doesn't exist
const logsDir = path.join(__dirname, '../../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware (must be first)
app.use(securityHeaders);
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true,
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging
app.use(requestLogger);

// Rate limiting
app.use('/api', apiLimiter);

// Root endpoint - API information
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'DRC Marketplace API',
    version: '1.0.0',
    endpoints: {
      health: 'GET /health',
      auth: {
        signup: 'POST /auth/signup',
        login: 'POST /auth/login',
        me: 'GET /auth/me',
      },
      drc: {
        list: 'POST /api/drc/list (Citizen) - Supports listingType: sell, rent, lease',
        unlist: 'POST /api/drc/unlist (Citizen) - Remove listing from marketplace',
        buy: 'POST /api/drc/buy (Developer)',
        transfer: 'POST /api/drc/transfer (Developer)',
        approveL1: 'POST /api/drc/approve-l1 (Authority L1)',
        approveL2: 'POST /api/drc/approve-l2 (Authority L2)',
        suspend: 'POST /api/drc/suspend (Authority)',
        listings: 'GET /api/drc/listings?listingType=sell|rent|lease (optional filter)',
        myAssets: 'GET /api/drc/my-assets',
        createTest: 'POST /api/drc/create-test (Any authenticated user)',
      },
      approval: {
        issueDRC: 'POST /api/approval/issue-drc (Authority/DTCP) - Issue DRC on approval-channel',
        approveDRC: 'POST /api/approval/approve-drc (Authority/ULBs) - Approve DRC on approval-channel',
        rejectDRC: 'POST /api/approval/reject-drc (Authority/ULBs) - Reject DRC on approval-channel',
        pendingDRCs: 'GET /api/approval/pending-drcs (Authority) - Get pending DRCs from approval-chaincode',
        allDRCs: 'GET /api/approval/all-drcs (Authority) - Get all DRCs from approval-chaincode',
        getDRC: 'GET /api/approval/drc/:drcId (Authority) - Get specific DRC from approval-chaincode',
      },
      explorer: {
        channels: 'GET /api/explorer/channels - Get all channels',
        channelStatus: 'GET /api/explorer/status/:channelName - Get channel status (drc-marketplace or approval-channel)',
        peers: 'GET /api/explorer/peers/:channelName - Get peer status for channel',
        blocks: 'GET /api/explorer/blocks/:channelName?page=0&size=10 - Get blocks for channel',
        block: 'GET /api/explorer/block/:channelName/:blockNumber - Get specific block',
        transaction: 'GET /api/explorer/transaction/:channelName/:txId - Get transaction by ID',
        chaincodes: 'GET /api/explorer/chaincodes/:channelName - Get chaincodes for channel',
        txByOrg: 'GET /api/explorer/tx-by-org/:channelName - Get transactions by organization',
      },
      ipfs: {
        status: 'GET /api/ipfs/status - Check IPFS status',
        document: 'GET /api/ipfs/document/:hash - Get IPFS document by hash',
        url: 'GET /api/ipfs/url/:hash - Get IPFS URL for hash',
        gateway: 'GET /api/ipfs/gateway/* - Proxy IPFS gateway requests',
      },
    },
    documentation: 'See API.md for detailed documentation',
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'DRC Marketplace API is running',
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/auth', authRoutes);
app.use('/api/drc', drcRoutes);
app.use('/api/approval', approvalRoutes);
app.use('/api/authority', authorityRoutes);
app.use('/api/registrar', registrarRoutes);

// Blockchain Explorer Proxy Routes (connects to explorer on port 8080)
// Channel hashes for drc-marketplace and approval-channel
const EXPLORER_URL = 'http://localhost:8080';
const CHANNEL_HASHES = {
  'drc-marketplace': '7df10696ca0b6570fddd91312e4eae7598154c4ba231a72a908be166be820f98',
  'approval-channel': 'bac6c77c9ab5f4f52068112bfee6e826e76033542a29aaf60a64574f0bc44572',
};

// Explorer authentication token cache
let explorerToken = null;
let explorerTokenExpiry = null;

// Get explorer auth token
async function getExplorerToken() {
  if (explorerToken && explorerTokenExpiry && Date.now() < explorerTokenExpiry) {
    return explorerToken;
  }

  try {
    const response = await fetch(`${EXPLORER_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user: 'exploreradmin',
        password: 'exploreradminpw',
      }),
    });

    if (!response.ok) {
      throw new Error('Explorer login failed');
    }

    const data = await response.json();
    explorerToken = data.token;
    // Token expires in 2 hours, refresh after 1.5 hours
    explorerTokenExpiry = Date.now() + 90 * 60 * 1000;
    return explorerToken;
  } catch (error) {
    logger.error('Failed to get explorer token:', error);
    throw error;
  }
}

// Proxy middleware for explorer API
async function explorerProxy(req, res, next) {
  try {
    const token = await getExplorerToken();
    const explorerPath = req.path.replace('/api/explorer', '');
    const url = `${EXPLORER_URL}${explorerPath}`;

    const options = {
      method: req.method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    };

    if (req.method !== 'GET' && req.body) {
      options.body = JSON.stringify(req.body);
    }

    const response = await fetch(url, options);
    const data = await response.json();

    if (response.status === 401) {
      // Token expired, clear cache and retry
      explorerToken = null;
      explorerTokenExpiry = null;
      return explorerProxy(req, res, next);
    }

    res.status(response.status).json(data);
  } catch (error) {
    logger.error('Explorer proxy error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to connect to blockchain explorer',
      message: error.message,
    });
  }
}

// Explorer API routes
app.get('/api/explorer/channels', explorerProxy);
app.get('/api/explorer/channels/info', explorerProxy);
app.get('/api/explorer/status/:channelName', async (req, res) => {
  const { channelName } = req.params;
  const channelHash = CHANNEL_HASHES[channelName];
  if (!channelHash) {
    return res.status(400).json({ 
      success: false,
      error: `Channel ${channelName} not found. Available: ${Object.keys(CHANNEL_HASHES).join(', ')}`,
    }); 
  }
  req.path = `/api/status/${channelHash}`;
  explorerProxy(req, res);
});

app.get('/api/explorer/peers/:channelName', async (req, res) => {
  req.path = `/api/peersStatus/${req.params.channelName}`;
  explorerProxy(req, res);
});

app.get('/api/explorer/blocks/:channelName', async (req, res) => {
  const { channelName } = req.params;
  const channelHash = CHANNEL_HASHES[channelName];
  if (!channelHash) {
    return res.status(400).json({
      success: false,
      error: `Channel ${channelName} not found`,
    });
  }
  const { page = 0, size = 10 } = req.query;
  req.path = `/api/blockAndTxList/${channelHash}/0?page=${page}&size=${size}`;
  explorerProxy(req, res);
});

app.get('/api/explorer/block/:channelName/:blockNumber', async (req, res) => {
  const { channelName, blockNumber } = req.params;
  const channelHash = CHANNEL_HASHES[channelName];
  if (!channelHash) {
    return res.status(400).json({
      success: false,
      error: `Channel ${channelName} not found`,
    });
  }
  req.path = `/api/block/${channelHash}/${blockNumber}`;
  explorerProxy(req, res);
});

app.get('/api/explorer/transaction/:channelName/:txId', async (req, res) => {
  const { channelName, txId } = req.params;
  const channelHash = CHANNEL_HASHES[channelName];
  if (!channelHash) {
    return res.status(400).json({
      success: false,
      error: `Channel ${channelName} not found`,
    });
  }
  req.path = `/api/transaction/${channelHash}/${txId}`;
  explorerProxy(req, res);
});

app.get('/api/explorer/chaincodes/:channelName', async (req, res) => {
  const { channelName } = req.params;
  const channelHash = CHANNEL_HASHES[channelName];
  if (!channelHash) {
    return res.status(400).json({
      success: false,
      error: `Channel ${channelName} not found`,
    });
  }
  req.path = `/api/chaincode/${channelHash}`;
  explorerProxy(req, res);
});

app.get('/api/explorer/tx-by-org/:channelName', async (req, res) => {
  const { channelName } = req.params;
  const channelHash = CHANNEL_HASHES[channelName];
  if (!channelHash) {
    return res.status(400).json({
      success: false,
      error: `Channel ${channelName} not found`,
    });
  }
  req.path = `/api/txByOrg/${channelHash}`;
  explorerProxy(req, res);
});

// IPFS Integration Routes
const IPFS_GATEWAY_URL = process.env.IPFS_GATEWAY_URL || 'http://localhost:8081';
const IPFS_API_URL = process.env.IPFS_API_URL || 'http://localhost:5001';

// Check IPFS status
app.get('/api/ipfs/status', async (req, res) => {
  try {
    const response = await fetch(`${IPFS_API_URL}/api/v0/version`);
    if (response.ok) {
      const data = await response.json();
      res.json({
        success: true,
        running: true,
        version: data.Version,
        gateway: IPFS_GATEWAY_URL,
        api: IPFS_API_URL,
      });
    } else {
      res.status(503).json({
        success: false,
        running: false,
        message: 'IPFS API not responding',
      });
    }
  } catch (error) {
    res.status(503).json({
      success: false,
      running: false,
      error: error.message,
      message: 'IPFS is not running or not accessible',
    });
  }
});

// Get IPFS document by hash/CID
app.get('/api/ipfs/document/:hash', async (req, res) => {
  try {
    const { hash } = req.params;
    if (!hash || hash === 'QmNoHash') {
      return res.status(400).json({
        success: false,
        error: 'Invalid IPFS hash',
      });
    }

    const url = `${IPFS_GATEWAY_URL}/ipfs/${hash}`;
    const response = await fetch(url);

    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        error: 'Document not found on IPFS',
        hash,
      });
    }

    const contentType = response.headers.get('content-type');
    let data;

    if (contentType?.includes('application/json')) {
      data = await response.json();
    } else {
      data = await response.text();
    }

    res.json({
      success: true,
      hash,
      contentType,
      data,
      url,
    });
  } catch (error) {
    logger.error('IPFS document fetch error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch IPFS document',
      message: error.message,
    });
  }
});

// Get IPFS URL for a hash
app.get('/api/ipfs/url/:hash', (req, res) => {
  const { hash } = req.params;
  if (!hash || hash === 'QmNoHash') {
    return res.status(400).json({
      success: false,
      error: 'Invalid IPFS hash',
    });
  }

  res.json({
    success: true,
    hash,
    url: `${IPFS_GATEWAY_URL}/ipfs/${hash}`,
    gateway: IPFS_GATEWAY_URL,
  });
});

// Proxy IPFS gateway requests
app.get('/api/ipfs/gateway/*', async (req, res) => {
  try {
    const ipfsPath = req.path.replace('/api/ipfs/gateway', '');
    const url = `${IPFS_GATEWAY_URL}${ipfsPath}`;
    
    const response = await fetch(url);
    
    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        error: 'IPFS gateway request failed',
      });
    }

    // Forward content type and data
    const contentType = response.headers.get('content-type');
    res.set('Content-Type', contentType || 'application/octet-stream');
    
    const buffer = await response.arrayBuffer();
    res.send(Buffer.from(buffer));
  } catch (error) {
    logger.error('IPFS gateway proxy error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to proxy IPFS gateway request',
      message: error.message,
    });
  }
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Start server
const startServer = async () => {
  try {
    // Connect to database
    await connectDB();

    // Start HTTP server
    app.listen(PORT, () => {
      logger.info(`🚀 DRC Marketplace API server running on port ${PORT}`);
      logger.info(`📝 Environment: ${process.env.NODE_ENV || 'development'}`);
      logger.info(`🔒 Security: Rate limiting, JWT auth, Fabric identity selection enabled`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Graceful shutdown
process.on('SIGINT', async () => {
  logger.info('Shutting down server...');
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('Shutting down server...');
  process.exit(0);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  logger.error('Unhandled Promise Rejection:', err);
  process.exit(1);
});

function listRoutes(app) {
  console.log('\n📌 Registered API Routes:\n');
  app._router.stack.forEach((middleware) => {
    if (middleware.route) {
      const methods = Object.keys(middleware.route.methods)
        .map(m => m.toUpperCase())
        .join(', ');
      console.log(`${methods.padEnd(10)} ${middleware.route.path}`);
    } else if (middleware.name === 'router') {
      middleware.handle.stack.forEach((handler) => {
        if (handler.route) {
          const methods = Object.keys(handler.route.methods)
            .map(m => m.toUpperCase())
            .join(', ');
          console.log(`${methods.padEnd(10)} ${handler.route.path}`);
        }
      });
    }
  });
}


// Start the server
startServer();

export default app;

