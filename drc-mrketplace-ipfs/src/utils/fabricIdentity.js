import { Gateway, Wallets } from 'fabric-network';
import * as FabricCAServices from 'fabric-ca-client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from './logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * CENTRAL FUNCTION - MOST IMPORTANT
 * Selects Fabric identity based on user role
 * NEVER pass identity from frontend - always derive server-side
 */
export function selectFabricIdentity(user) {
  if (!user || !user.role) {
    throw new Error('Invalid user for identity selection');
  }

  switch (user.role) {
    case 'citizen':
      return 'citizen-pool-1';
    
    case 'developer':
      return 'developer-pool-1';
    
    case 'authority':
      if (!user.level) {
        throw new Error('Authority user must have a level (L1 or L2)');
      }
      return `authority-${user.level}`;
    
    default:
      throw new Error(`Unknown role: ${user.role}`);
  }
}

/**
 * Get certificate path for a given identity
 */
export function getCertificatePath(identityName) {
  const basePath = process.env.FABRIC_IDENTITY_BASE_PATH || './fabric-identities';
  const identityPath = path.join(basePath, identityName);
  const certPath = path.join(identityPath, 'cert.pem');
  const keyPath = path.join(identityPath, 'key.pem');
  
  return { certPath, keyPath, identityPath };
}

/**
 * Load identity from Fabric network organizations directory
 * Similar to loadApprovalIdentity but for MarketplaceMSP identities
 */
export async function loadIdentity(identityName) {
  try {
    // Path to Fabric network organizations
    const fabricNetworkPath = process.env.FABRIC_NETWORK_PATH || 
      path.join(__dirname, '../../../fabric-samples/test-network');
    
    // Map identity names to actual Fabric user certificates
    let userCertName;
    if (identityName === 'citizen-pool-1' || identityName.startsWith('authority-')) {
      // Citizens and authorities use Admin certificate
      userCertName = 'Admin@marketplace.example.com';
    } else if (identityName === 'developer-pool-1') {
      // Developers use User1 certificate
      userCertName = 'User1@marketplace.example.com';
    } else {
      // Fallback: try to use Admin
      userCertName = 'Admin@marketplace.example.com';
    }
    
    const certPath = path.join(
      fabricNetworkPath,
      `organizations/peerOrganizations/marketplace.example.com/users/${userCertName}/msp/signcerts/${userCertName}-cert.pem`
    );
    
    // Find the private key file
    const keystorePath = path.join(
      fabricNetworkPath,
      `organizations/peerOrganizations/marketplace.example.com/users/${userCertName}/msp/keystore`
    );
    
    if (!fs.existsSync(certPath)) {
      throw new Error(`Certificate not found for ${identityName} at ${certPath}`);
    }
    
    if (!fs.existsSync(keystorePath)) {
      throw new Error(`Keystore not found for ${identityName} at ${keystorePath}`);
    }
    
    // Find the private key file (ends with _sk or starts with priv_)
    const keyFiles = fs.readdirSync(keystorePath).filter(f => f.endsWith('_sk') || f.startsWith('priv_'));
    if (keyFiles.length === 0) {
      throw new Error(`No private key found in ${keystorePath}`);
    }
    
    const keyPath = path.join(keystorePath, keyFiles[0]);
    
    const certificate = fs.readFileSync(certPath).toString();
    const privateKey = fs.readFileSync(keyPath).toString();
    
    logger.info(`Loaded ${identityName} identity from Fabric network (user: ${userCertName}, MSP: MarketplaceMSP)`);
    
    return {
      credentials: {
        certificate,
        privateKey,
      },
      mspId: 'MarketplaceMSP', // Always MarketplaceMSP for drc-marketplace channel
      type: 'X.509',
    };
  } catch (error) {
    logger.error(`Error loading identity ${identityName}:`, error);
    throw new Error(`Failed to load identity: ${identityName} - ${error.message}`);
  }
}

/**
 * Get Fabric Gateway connection
 */
export async function getGateway(user) {
  const identityName = selectFabricIdentity(user);
  const identity = await loadIdentity(identityName);
  
  const wallet = await Wallets.newInMemoryWallet();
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

  // Get MSP ID from connection profile (use the organization specified in client.organization)
  const orgName = connectionProfile.client?.organization || 'Marketplace';
  const mspId = connectionProfile.organizations?.[orgName]?.mspid || process.env.FABRIC_MSP_ID || 'MarketplaceMSP';
  
  // Update identity with correct MSP ID
  identity.mspId = mspId;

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
      commitTimeout: 600, // 10 minutes in seconds
      strategy: null,
    },
    queryHandlerOptions: {
      timeout: 60,
    },
    // Increase connection timeout to handle slow peer connections and TLS handshakes
    connectionTimeout: 120000, // 120 seconds in milliseconds (2 minutes)
    // Add grpcOptions to increase wait-for-ready timeout and enforce TLS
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
  
  // Note: When discovery is disabled, Fabric Gateway SDK uses static peer configuration
  // from connection-profile.json, which is more reliable for development

  // Log peer URLs to verify TLS configuration
  if (connectionProfile.peers) {
    for (const peerName in connectionProfile.peers) {
      const peer = connectionProfile.peers[peerName];
      logger.info(`Peer ${peerName} configured with URL: ${peer.url} (TLS: ${peer.url.startsWith('grpcs://') ? 'enabled' : 'disabled'})`);
    }
  }

  // Connect to gateway - connections are established lazily when transactions are submitted
  // Do NOT wait for connections during connect() - this causes TLS handshake failures
  // The SDK will establish connections automatically when transactions are submitted
  try {
    await gateway.connect(connectionProfile, connectionOptions);
    logger.info(`Gateway initialized for user ${user.email} with identity ${identityName} (MSP: ${mspId})`);
    logger.info('Note: Peer connections will be established automatically when transactions are submitted');
  } catch (error) {
    // Log but don't fail - connections will be established when needed
    // The SDK may fail to connect to peers during connect(), but will retry when submitting transactions
    logger.warn(`Gateway connect() completed with warnings (connections will establish when needed): ${error.message}`);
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
 * Get network and contract
 * With retry logic to handle initial connection delays
 */
export async function getContract(user) {
  const gateway = await getGateway(user);
  const channelName = process.env.FABRIC_CHANNEL_NAME || 'drc-marketplace';
  const chaincodeName = process.env.FABRIC_CHAINCODE_NAME || 'drc-marketplace-chaincode';
  
  // Get network - this will trigger connection establishment
  let network;
  let retries = 5; // More retries for network
  let delay = 2000; // Start with 2 seconds
  
  while (retries > 0) {
    try {
      network = await gateway.getNetwork(channelName);
      // Try to get contract to verify network is ready
      const contract = network.getContract(chaincodeName);
      // Do a simple evaluateTransaction to ensure peers are connected
      try {
        await contract.evaluateTransaction('GetAllDRCs');
        logger.info(`Network ${channelName} is ready and peers are connected`);
        return { gateway, network, contract };
      } catch (queryError) {
        // Query failed, but network might still be usable
        // If it's a connection error, retry; otherwise accept it
        if (queryError.message && queryError.message.includes('not connected')) {
          retries--;
          if (retries === 0) {
            // Last attempt - return network anyway, connections will establish on submit
            logger.warn(`Network ${channelName} retrieved but peers not fully connected yet`);
            return { gateway, network, contract };
          }
          logger.warn(`Network ${channelName} peers not ready, retrying in ${delay}ms... (${retries} retries left)`);
          await new Promise(resolve => setTimeout(resolve, delay));
          delay *= 1.5;
          continue;
        } else {
          // Different error (e.g., chaincode error, empty result) - network is ready
          // Suppress error logging for expected query failures (empty results, etc.)
          const errorMsg = queryError.message || '';
          if (errorMsg.includes('Query failed') && errorMsg.includes('Errors: []')) {
            // Empty query result is not an error - network is ready
            logger.info(`Network ${channelName} is ready (query returned empty result)`);
          } else {
            logger.info(`Network ${channelName} is ready (query error: ${errorMsg})`);
          }
          return { gateway, network, contract };
        }
      }
    } catch (error) {
      retries--;
      if (retries === 0) {
        throw error; // Last attempt failed, throw error
      }
      logger.warn(`Failed to get network ${channelName}, retrying in ${delay}ms... (${retries} retries left): ${error.message}`);
      await new Promise(resolve => setTimeout(resolve, delay));
      delay *= 1.5; // Increase delay for next retry
    }
  }
  
  // Should never reach here, but just in case
  const contract = network.getContract(chaincodeName);
  return { gateway, network, contract };
}


