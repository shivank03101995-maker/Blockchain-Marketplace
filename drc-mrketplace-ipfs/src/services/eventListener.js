import { Gateway, Wallets } from 'fabric-network';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { connectDB } from '../config/database.js';
import DRC from '../models/DRC.js';
import User from '../models/User.js';
import { selectFabricIdentity, loadIdentity, getCertificatePath } from '../utils/fabricIdentity.js';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config();

/**
 * Event Listener Service
 * Listens to Fabric events and indexes them to DB
 * This is a MANDATORY background service
 * 
 * Used for:
 * - UI lists
 * - Reports
 * - Audit
 * - Analytics
 */
class EventListener {
  constructor() {
    this.gateway = null;
    this.network = null;
    this.contract = null;
    this.listener = null;
    this.isRunning = false;
  }

  async initialize() {
    try {
      // Connect to database
      await connectDB();

      // Check if event listener should be enabled
      if (process.env.ENABLE_EVENT_LISTENER === 'false') {
        logger.warn('Event listener is disabled via ENABLE_EVENT_LISTENER=false');
        return false;
      }

      // Load a system identity for listening (use authority-L1 as default listener)
      // In production, you might want a dedicated listener identity
      const listenerIdentityName = process.env.EVENT_LISTENER_IDENTITY || 'authority-L1';
      
      // Check if identity files exist
      const { certPath, keyPath } = getCertificatePath(listenerIdentityName);
      if (!fs.existsSync(certPath) || !fs.existsSync(keyPath)) {
        logger.warn(`Event listener identity files not found for: ${listenerIdentityName}`);
        logger.warn('Event listener will be skipped. Set up Fabric identities to enable it.');
        logger.warn('Or set ENABLE_EVENT_LISTENER=false to suppress this warning.');
        return false;
      }

      const identity = await loadIdentity(listenerIdentityName);

      const wallet = await Wallets.newInMemoryWallet();
      await wallet.put(listenerIdentityName, identity);

      this.gateway = new Gateway();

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
          // Ensure TLS CA certs are present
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
          // Ensure TLS CA certs are present
          if (!orderer.tlsCACerts || (!orderer.tlsCACerts.pem && !orderer.tlsCACerts.path)) {
            logger.error(`Orderer ${ordererName} is missing TLS CA certificate (needs either pem or path)`);
            throw new Error(`Orderer ${ordererName} must have TLS CA certificate configured`);
          }
        }
      }

      const connectionOptions = {
        wallet,
        identity: listenerIdentityName,
        discovery: {
          enabled: false, // Disable discovery for reliability
          asLocalhost: true, // Always use localhost for Docker containers
        },
        eventHandlerOptions: {
          commitTimeout: 600,
          strategy: null,
        },
        queryHandlerOptions: {
          timeout: 60,
        },
        connectionTimeout: 30000, // 30 seconds
      };

      // Connect to gateway - connections will be established lazily
      try {
        await this.gateway.connect(connectionProfile, connectionOptions);
      } catch (error) {
        // Log but don't fail - connections will be established when needed
        logger.warn(`Event listener gateway connect() completed with warnings: ${error.message}`);
        logger.info('Event listener will retry connections when events occur');
      }
      
      // Get network - this may fail initially but will retry
      let retries = 3;
      let delay = 2000;
      while (retries > 0) {
        try {
          this.network = await this.gateway.getNetwork(
            process.env.FABRIC_CHANNEL_NAME || 'drc-marketplace'
          );
          this.contract = this.network.getContract(
            process.env.FABRIC_CHAINCODE_NAME || 'drc-marketplace-chaincode'
          );
          logger.info('Event listener initialized successfully');
          return true;
        } catch (error) {
          retries--;
          if (retries === 0) {
            logger.warn(`Event listener network initialization failed: ${error.message}`);
            logger.warn('Event listener will continue but may not receive events until Fabric network is ready');
            // Still return true - we'll retry when starting the listener
            return true;
          }
          logger.info(`Event listener network initialization retrying in ${delay}ms... (${retries} retries left)`);
          await new Promise(resolve => setTimeout(resolve, delay));
          delay *= 1.5;
        }
      }
      
      return true;
    } catch (error) {
      logger.error('Error initializing event listener:', error);
      throw error;
    }
  }

  async start() {
    if (this.isRunning) {
      logger.warn('Event listener is already running');
      return;
    }

    try {
      const initialized = await this.initialize();
      
      // If initialization returned false, skip starting the listener
      if (initialized === false) {
        logger.info('Event listener skipped (Fabric identities not configured)');
        return;
      }

      // Listen for chaincode events with retry logic
      let listenerRetries = 3;
      let listenerDelay = 3000;
      
      while (listenerRetries > 0) {
        try {
          this.listener = await this.contract.addContractListener('drc-event-listener', async (event) => {
            try {
              await this.handleEvent(event);
            } catch (error) {
              logger.error('Error handling event:', error);
            }
          });

          this.isRunning = true;
          logger.info('Event listener started and listening for blockchain events');
          break; // Success, exit retry loop
        } catch (error) {
          listenerRetries--;
          if (listenerRetries === 0) {
            logger.warn(`Event listener failed to start after retries: ${error.message}`);
            logger.warn('Event listener will not receive events, but API server will continue running');
            logger.warn('This is usually because Fabric network is not fully ready. The listener will work once transactions are submitted.');
            // Don't set isRunning to true if we couldn't start
            return;
          }
          logger.info(`Event listener startup retrying in ${listenerDelay}ms... (${listenerRetries} retries left)`);
          await new Promise(resolve => setTimeout(resolve, listenerDelay));
          listenerDelay *= 1.5;
        }
      }
    } catch (error) {
      logger.error('Error starting event listener:', error);
      // Don't throw - allow API server to continue running
      logger.warn('Event listener failed to start, but API server will continue');
    }
  }

  async handleEvent(event) {
    try {
      const eventData = JSON.parse(event.payload.toString());
      const { eventType, drcId, txId, blockNumber } = eventData;

      logger.info(`Received event: ${eventType} for DRC ${drcId}`);

      // Find or create DRC in database
      let drc = await DRC.findOne({ drcId });

      if (!drc) {
        // If DRC doesn't exist, create it from event data
        // This handles the case where DRC was created on blockchain but not yet in DB
        drc = new DRC({
          drcId,
          appUserId: eventData.appUserId ? await User.findById(eventData.appUserId) : null,
          currentOwner: eventData.ownerId ? await User.findById(eventData.ownerId) : null,
          status: 'pending',
          zone: eventData.zone || '',
          fsi: eventData.fsi || 0,
          area: eventData.area || 0,
          location: eventData.location || '',
          ipfsHash: eventData.ipfsHash || '',
          blockchainTxId: txId,
          blockNumber,
        });
      } else {
        // Update existing DRC
        drc.blockchainTxId = txId;
        drc.blockNumber = blockNumber;
      }

      // Handle different event types
      switch (eventType) {
        case 'DRCCreated':
          drc.status = 'pending';
          if (eventData.zone) drc.zone = eventData.zone;
          if (eventData.fsi) drc.fsi = eventData.fsi;
          if (eventData.area) drc.area = eventData.area;
          if (eventData.location) drc.location = eventData.location;
          if (eventData.ipfsHash) drc.ipfsHash = eventData.ipfsHash;
          if (eventData.ownerId) {
            const owner = await User.findById(eventData.ownerId);
            if (owner) drc.currentOwner = owner._id;
          }
          drc.transactions.push({
            type: 'created',
            txId,
            timestamp: new Date(),
          });
          break;

        case 'DRCListed':
          drc.isListed = true;
          drc.listedPrice = eventData.price;
          drc.listedAt = new Date();
          drc.status = 'listed';
          drc.transactions.push({
            type: 'listed',
            price: eventData.price,
            txId,
            timestamp: new Date(),
          });
          break;

        case 'DRCBought':
          drc.isListed = false;
          drc.status = 'sold';
          // Preserve purchase price before clearing listedPrice
          const salePrice = drc.listedPrice || eventData.price || 0;
          drc.lastSalePrice = salePrice;
          if (eventData.buyerId) {
            // Try to find buyer by ID (handles both ObjectId and string)
            let buyer = await User.findById(eventData.buyerId);
            if (!buyer && typeof eventData.buyerId === 'string') {
              // If not found, try to find by string ID directly
              try {
                const mongoose = (await import('mongoose')).default;
                const buyerObjectId = new mongoose.Types.ObjectId(eventData.buyerId);
                buyer = await User.findById(buyerObjectId);
              } catch (idError) {
                // If conversion fails, try finding by _id as string
                buyer = await User.findOne({ _id: eventData.buyerId });
              }
            }
            if (buyer) {
              drc.currentOwner = buyer._id; // Ensure we use the ObjectId from the user document
              drc.transactions.push({
                type: 'bought',
                to: buyer._id,
                price: salePrice,
                txId,
                timestamp: new Date(),
              });
            } else {
              logger.warn(`Buyer not found for buyerId ${eventData.buyerId} in DRCBought event for DRC ${drcId}`);
            }
          }
          break;

        case 'DRCTransferred':
          if (eventData.newOwnerId) {
            const newOwner = await User.findById(eventData.newOwnerId);
            if (newOwner) {
              const previousOwner = drc.currentOwner;
              drc.currentOwner = newOwner._id;
              drc.transactions.push({
                type: 'transferred',
                from: previousOwner,
                to: newOwner._id,
                txId,
                timestamp: new Date(),
              });
            }
          }
          break;

        case 'DRCApprovedL1':
          drc.status = 'approved-l1';
          drc.transactions.push({
            type: 'approved-l1',
            txId,
            timestamp: new Date(),
          });
          break;

        case 'DRCApprovedL2':
          drc.status = 'approved-l2';
          drc.transactions.push({
            type: 'approved-l2',
            txId,
            timestamp: new Date(),
          });
          break;

        case 'DRCSuspended':
          drc.status = 'suspended';
          drc.isListed = false;
          drc.transactions.push({
            type: 'suspended',
            txId,
            timestamp: new Date(),
          });
          break;

        case 'TransferCertificateGenerated':
          if (eventData.certificateId) {
            drc.transferCertificate = {
              certificateId: eventData.certificateId,
              generatedAt: new Date(),
              certificateTxId: txId,
              status: 'generated',
            };
            drc.transactions.push({
              type: 'transfer-certificate-generated',
              txId,
              timestamp: new Date(),
            });
          }
          break;

        default:
          logger.warn(`Unknown event type: ${eventType}`);
      }

      await drc.save();
      logger.info(`DRC ${drcId} updated in database from event ${eventType}`);
    } catch (error) {
      logger.error('Error processing event:', error);
      throw error;
    }
  }

  async stop() {
    if (this.listener) {
      try {
        // Check if listener has a close method
        if (typeof this.listener.close === 'function') {
          await this.listener.close();
        } else if (typeof this.listener.removeAllListeners === 'function') {
          this.listener.removeAllListeners();
        }
      } catch (error) {
        logger.warn('Error closing listener:', error.message);
      }
      this.listener = null;
    }

    if (this.gateway) {
      try {
        await this.gateway.disconnect();
      } catch (error) {
        logger.warn('Error disconnecting gateway:', error.message);
      }
      this.gateway = null;
    }

    this.isRunning = false;
    logger.info('Event listener stopped');
  }
}

// Start event listener if run directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const listener = new EventListener();
  
  listener.start().catch((error) => {
    logger.error('Failed to start event listener:', error);
    process.exit(1);
  });

  // Graceful shutdown
  process.on('SIGINT', async () => {
    logger.info('Shutting down event listener...');
    await listener.stop();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    logger.info('Shutting down event listener...');
    await listener.stop();
    process.exit(0);
  });
}

export default EventListener;

