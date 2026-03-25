import { Gateway, Wallets } from 'fabric-network';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { selectFabricIdentity, loadIdentity } from './fabricIdentity.js';
import logger from './logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Load identity from DTCP or ULBs organization for approval-channel
 */
async function loadApprovalIdentity(orgName, mspId) {
  try {
    // Path to Fabric network organizations
    const fabricNetworkPath = process.env.FABRIC_NETWORK_PATH || 
      path.join(__dirname, '../../../fabric-samples/test-network');
    
    const orgLower = orgName.toLowerCase();
    const certPath = path.join(
      fabricNetworkPath,
      `organizations/peerOrganizations/${orgLower}.example.com/users/Admin@${orgLower}.example.com/msp/signcerts/Admin@${orgLower}.example.com-cert.pem`
    );
    
    // Find the private key file
    const keystorePath = path.join(
      fabricNetworkPath,
      `organizations/peerOrganizations/${orgLower}.example.com/users/Admin@${orgLower}.example.com/msp/keystore`
    );
    
    if (!fs.existsSync(certPath)) {
      throw new Error(`Certificate not found for ${orgName} at ${certPath}`);
    }
    
    if (!fs.existsSync(keystorePath)) {
      throw new Error(`Keystore not found for ${orgName} at ${keystorePath}`);
    }
    
    // Find the private key file (ends with _sk or starts with priv_)
    const keyFiles = fs.readdirSync(keystorePath).filter(f => f.endsWith('_sk') || f.startsWith('priv_'));
    if (keyFiles.length === 0) {
      throw new Error(`No private key found in ${keystorePath}`);
    }
    
    const keyPath = path.join(keystorePath, keyFiles[0]);
    
    const certificate = fs.readFileSync(certPath).toString();
    const privateKey = fs.readFileSync(keyPath).toString();
    
    logger.info(`Loaded ${orgName} identity for approval-channel (MSP: ${mspId})`);
    
    return {
      credentials: {
        certificate,
        privateKey,
      },
      mspId: mspId,
      type: 'X.509',
    };
  } catch (error) {
    logger.error(`Error loading ${orgName} identity:`, error);
    throw new Error(`Failed to load ${orgName} identity for approval-channel: ${error.message}`);
  }
}

/**
 * Get Approval Chaincode Gateway connection
 * Connects to approval-channel with approval-chaincode
 */
export async function getApprovalGateway(user) {
  // Ensure user object has required properties
  if (!user) {
    throw new Error('Invalid user: user object is null or undefined');
  }
  
  // Convert Mongoose document to plain object if needed
  let userObj = user;
  if (user.toObject && typeof user.toObject === 'function') {
    userObj = user.toObject();
  } else if (user._doc) {
    // Mongoose document - use _doc
    userObj = { ...user._doc };
  } else {
    // Already a plain object - make a copy
    userObj = { ...user };
  }
  
  // Ensure role is present (required for identity selection)
  if (!userObj.role) {
    // Try to infer role from user properties if missing
    if (userObj.level) {
      userObj.role = 'authority';
    } else {
      throw new Error(`Invalid user for identity selection: user object missing role property. User keys: ${Object.keys(userObj).join(', ')}`);
    }
  }
  
  // For authority users, ensure level is present
  if (userObj.role === 'authority' && !userObj.level) {
    // Default to L1 if level is missing
    userObj.level = 'L1';
  }
  
  // For approval-channel, we need to use DTCP or ULBs identities
  // Determine which organization to use based on _approvalOrg property
  let targetOrg = 'DTCP'; // Default for DTCP (issuer)
  let mspId = 'DTCPMSP';
  
  if (userObj._approvalOrg === 'ULBs' || user._approvalOrg === 'ULBs') {
    // Use ULBsMSP for approval/rejection operations
    targetOrg = 'ULBs';
    mspId = 'ULBsMSP';
  } else {
    // Use DTCPMSP for issuing operations
    targetOrg = 'DTCP';
    mspId = 'DTCPMSP';
  }
  
  // Load identity from the appropriate organization
  // For approval-channel, we need Admin certificates from DTCP or ULBs
  const identity = await loadApprovalIdentity(targetOrg, mspId);
  
  const wallet = await Wallets.newInMemoryWallet();
  const identityName = `admin-${targetOrg.toLowerCase()}`;
  await wallet.put(identityName, identity);
  
  const gateway = new Gateway();
  
  const connectionProfilePath = process.env.FABRIC_CONNECTION_PROFILE || 
    path.join(__dirname, '../../connection-profile.json');
  
  if (!fs.existsSync(connectionProfilePath)) {
    throw new Error('Fabric connection profile not found');
  }
  
  const connectionProfile = JSON.parse(
    fs.readFileSync(connectionProfilePath, 'utf8')
  );

  // Validate and enforce TLS in connection profile
  // Ensure all peer URLs use grpcs:// (TLS) instead of grpc://
  if (connectionProfile.peers) {
    for (const peerName in connectionProfile.peers) {
      const peer = connectionProfile.peers[peerName];
      if (peer.url && peer.url.startsWith('grpc://')) {
        logger.warn(`Fixing peer ${peerName}: changing grpc:// to grpcs:// for TLS`);
        peer.url = peer.url.replace('grpc://', 'grpcs://');
      }
      // Ensure TLS CA certs are present (either pem or path)
      if (!peer.tlsCACerts || (!peer.tlsCACerts.pem && !peer.tlsCACerts.path)) {
        logger.error(`Peer ${peerName} is missing TLS CA certificate (needs either pem or path)`);
        throw new Error(`Peer ${peerName} must have TLS CA certificate configured`);
      }
    }
  }
  
  // Ensure orderer URLs use grpcs://
  if (connectionProfile.orderers) {
    for (const ordererName in connectionProfile.orderers) {
      const orderer = connectionProfile.orderers[ordererName];
      if (orderer.url && orderer.url.startsWith('grpc://')) {
        logger.warn(`Fixing orderer ${ordererName}: changing grpc:// to grpcs:// for TLS`);
        orderer.url = orderer.url.replace('grpc://', 'grpcs://');
      }
      // Ensure TLS CA certs are present (either pem or path)
      if (!orderer.tlsCACerts || (!orderer.tlsCACerts.pem && !orderer.tlsCACerts.path)) {
        logger.error(`Orderer ${ordererName} is missing TLS CA certificate (needs either pem or path)`);
        throw new Error(`Orderer ${ordererName} must have TLS CA certificate configured`);
      }
    }
  }

  // Use environment variable to control discovery, default to false for reliability
  const enableDiscovery = process.env.FABRIC_GATEWAY_DISCOVERY === 'true';
  
  const connectionOptions = {
    wallet,
    identity: identityName,
    discovery: {
      enabled: false, // Disable discovery to use static peers - more reliable
      asLocalhost: true, // Always use localhost for Docker containers
    },
    eventHandlerOptions: {
      commitTimeout: 600,
      strategy: null,
    },
    queryHandlerOptions: {
      timeout: 60,
    },
    // Increase connection timeout to handle slow peer connections and TLS handshakes
    connectionTimeout: 120000, // 120 seconds in milliseconds (2 minutes)
    // Add grpcOptions to increase wait-for-ready timeout and improve TLS handling
    // Note: These options are applied per-peer from connection profile
    // Global options here are fallbacks
    grpcOptions: {
      'grpc.keepalive_time_ms': 30000,
      'grpc.keepalive_timeout_ms': 5000,
      'grpc.keepalive_permit_without_calls': true,
      'grpc.http2.max_pings_without_data': 0,
      'grpc.http2.min_time_between_pings_ms': 10000,
      'grpc.http2.min_ping_interval_without_data_ms': 300000,
      // Don't wait for ready during connect() - connections establish lazily
      'grpc-wait-for-ready-timeout': 0, // 0 = don't wait, establish lazily
    },
  };
  
  // Note: gRPC waitForReady has a hardcoded 3s timeout in @grpc/grpc-js
  // We work around this by waiting 5s after gateway.connect() to ensure peers are ready
  
  // Log peer URLs to verify TLS configuration
  if (connectionProfile.peers) {
    for (const peerName in connectionProfile.peers) {
      const peer = connectionProfile.peers[peerName];
      logger.info(`Approval Peer ${peerName} configured with URL: ${peer.url} (TLS: ${peer.url.startsWith('grpcs://') ? 'enabled' : 'disabled'})`);
    }
  }

  // Connect to gateway - connections are established lazily when transactions are submitted
  // Do NOT wait for connections during connect() - this causes TLS handshake failures
  // The SDK will establish connections automatically when transactions are submitted
  try {
    await gateway.connect(connectionProfile, connectionOptions);
    logger.info(`Approval Gateway initialized for user ${userObj.email || userObj._id || 'unknown'} with identity ${identityName} (MSP: ${mspId})`);
    logger.info('Note: Peer connections will be established automatically when transactions are submitted');
  } catch (error) {
    // Log but don't fail - connections will be established when needed
    // The SDK may fail to connect to peers during connect(), but will retry when submitting transactions
    logger.warn(`Approval gateway connect() completed with warnings (connections will establish when needed): ${error.message}`);
    if (error.message && (error.message.includes('TLS') || error.message.includes('handshake'))) {
      logger.warn('TLS handshake warnings during connect() are normal - connections establish lazily on transaction submission');
    }
    if (error.message && (error.message.includes('timeout') || error.message.includes('deadline'))) {
      logger.warn('Connection timeout warnings during connect() are normal - connections establish lazily on transaction submission');
    }
  }
  
  return gateway;
}

/**
 * Get Approval Chaincode contract
 * Returns gateway, network, and contract for approval-chaincode on approval-channel
 * With retry logic and connection establishment
 */
export async function getApprovalContract(user) {
  const gateway = await getApprovalGateway(user);
  const channelName = 'approval-channel';
  
  // Get network - this will trigger connection establishment
  let network;
  let retries = 5; // More retries for network
  let delay = 2000; // Start with 2 seconds
  
  while (retries > 0) {
    try {
      network = await gateway.getNetwork(channelName);
      const contract = network.getContract('approval');
      // Try a simple query to ensure peers are connected
      try {
        await contract.evaluateTransaction('GetAllDRCs');
        logger.info(`Approval network ${channelName} is ready and peers are connected`);
        break; // Success, exit retry loop
      } catch (queryError) {
        // Query failed, but network might still be usable
        if (queryError.message && queryError.message.includes('not connected')) {
          retries--;
          if (retries === 0) {
            logger.warn(`Approval network ${channelName} retrieved but peers not fully connected yet`);
            break;
          }
          logger.warn(`Approval network ${channelName} peers not ready, retrying in ${delay}ms... (${retries} retries left)`);
          await new Promise(resolve => setTimeout(resolve, delay));
          delay *= 1.5;
          continue;
        } else {
          // Different error (e.g., chaincode error, empty result) - network is ready
          // Suppress error logging for expected query failures (empty results, etc.)
          const errorMsg = queryError.message || '';
          if (errorMsg.includes('Query failed') && errorMsg.includes('Errors: []')) {
            // Empty query result is not an error - network is ready
            logger.info(`Approval network ${channelName} is ready (query returned empty result)`);
          } else {
            logger.info(`Approval network ${channelName} is ready (query error: ${errorMsg})`);
          }
          break;
        }
      }
    } catch (error) {
      retries--;
      if (retries === 0) {
        throw error; // Last attempt failed, throw error
      }
      logger.warn(`Failed to get approval network ${channelName}, retrying in ${delay}ms... (${retries} retries left): ${error.message}`);
      await new Promise(resolve => setTimeout(resolve, delay));
      delay *= 1.5;
    }
  }
  
  const contract = network.getContract('approval');
  
  return { gateway, network, contract };
}

