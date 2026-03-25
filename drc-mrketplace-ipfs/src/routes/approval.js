import express from 'express';
import { authenticate, authorize, requireLevel } from '../middleware/auth.js';
import { transactionLimiter, validateRequest } from '../middleware/security.js';
import { getApprovalContract } from '../utils/approvalChaincode.js';
import { getContract } from '../utils/fabricIdentity.js';
import { uploadJSON } from '../services/ipfsService.js';
import DRC from '../models/DRC.js';
import User from '../models/User.js';
import Joi from 'joi';
import logger from '../utils/logger.js';

const router = express.Router();

function normalizeDrcId(value) {
  if (!value) return '';
  const s = String(value).trim().toUpperCase();
  const m = s.match(/^DRC-(\d+)$/);
  if (m) return `DRC-${String(parseInt(m[1], 10))}`; // drop leading zeros
  return s;
}

async function rollbackOrphanedPurchaseRequest(drc, reason) {
  try {
    if (!drc) return;

    const prevStatus = drc.status;
    const prevPurchaseRequestId = drc.purchaseRequestId;
    const nextStatus = drc.isListed ? 'listed' : 'approved-l2';

    // Roll back DB state so authority UI stops showing a broken request
    drc.status = nextStatus;
    drc.purchaseRequestId = undefined;

    drc.transactions.push({
      type: 'purchase-rejected',
      from: drc.currentOwner,
      price: drc.listedPrice,
      timestamp: new Date(),
      txId: `ORPHAN-CLEANUP-${Date.now()}`,
    });

    await drc.save();

    logger.warn(
      `Rolled back orphaned purchase request for ${drc.drcId}. ` +
      `status ${prevStatus} -> ${nextStatus}, purchaseRequestId ${prevPurchaseRequestId} cleared. Reason: ${reason}`
    );
  } catch (e) {
    logger.error(`Failed to rollback orphaned purchase request for ${drc?.drcId}: ${e.message}`);
  }
}

// Validation schemas
const issueDRCSchema = Joi.object({
  drcId: Joi.string().required(),
  projectId: Joi.string().optional(),
  amount: Joi.number().positive().optional(),
  description: Joi.string().optional(),
});

const approveDRCSchema = Joi.object({
  drcId: Joi.string().required(),
});

const rejectDRCSchema = Joi.object({
  drcId: Joi.string().required(),
  rejectionReason: Joi.string().required(),
});

const approvePurchaseSchema = Joi.object({
  drcId: Joi.string().required(),
});

const rejectPurchaseSchema = Joi.object({
  drcId: Joi.string().required(),
  rejectionReason: Joi.string().optional(),
});

const generateTransferCertificateSchema = Joi.object({
  drcId: Joi.string().required(),
  certificateId: Joi.string().optional(),
});

/**
 * POST /api/approval/issue-drc
 * Issue a new DRC on approval-channel (DTCP function)
 * This creates a DRC in the approval workflow
 */
router.post(
  '/issue-drc',
  authenticate,
  authorize('authority'), // DTCP authority can issue
  transactionLimiter,
  validateRequest(issueDRCSchema),
  async (req, res) => {
    try {
      const { drcId, projectId, amount, description } = req.body;
      const user = req.user;

      // Check if DRC already exists in database
      const existingDRC = await DRC.findOne({ drcId });
      if (existingDRC) {
        return res.status(400).json({
          success: false,
          message: 'DRC with this ID already exists',
        });
      }

      // Upload DRC metadata to IPFS
      let ipfsHash = null;
      try {
        const drcMetadata = {
          drcId,
          projectId: projectId || `PROJ-${drcId}`,
          amount: amount || 0,
          description: description || `Development Rights Certificate ${drcId}`,
          issuer: 'DTCP',
          status: 'ISSUED',
          issuedAt: new Date().toISOString(),
        };

        ipfsHash = await uploadJSON(drcMetadata);
        logger.info(`DRC metadata uploaded to IPFS: ${ipfsHash} for DRC ${drcId}`);
      } catch (ipfsError) {
        logger.warn(`IPFS upload failed: ${ipfsError.message}`);
      }

      // Issue DRC on approval-chaincode
      let txId = null;
      let blockchainSuccess = false;
      try {
        // Convert Mongoose document to plain object and ensure required properties
        const userPlain = user.toObject ? user.toObject() : (user._doc ? { ...user._doc } : { ...user });
        const issueUser = {
          ...userPlain,
          role: userPlain.role || user.role || 'authority', // Ensure role is preserved
          level: userPlain.level || user.level || 'L1', // Ensure level is preserved for authority users
          _approvalOrg: 'DTCP'
        };
        const { gateway, contract } = await getApprovalContract(issueUser);
        
        try {
          // Wait a moment for peer connections to be fully established
          await new Promise(resolve => setTimeout(resolve, 3000));
          
          // IssueDRC(drcId, projectId, amount, description)
          const result = await contract.submitTransaction(
            'IssueDRC',
            drcId,
            projectId || `PROJ-${drcId}`,
            (amount || 0).toString(),
            description || `Development Rights Certificate ${drcId}`
          );

          const drcResult = result ? JSON.parse(result.toString()) : {};
          // Extract transaction ID from result or generate one
          txId = drcResult.BlockchainTxId || drcResult.txId || drcResult.TxId || `TX-${Date.now()}`;
          blockchainSuccess = true;
          logger.info(`DRC ${drcId} issued on approval-chaincode by ${user.email}, txId: ${txId}`);
        } finally {
          gateway.disconnect();
        }
      } catch (fabricError) {
        logger.error(`Blockchain transaction failed: ${fabricError.message}`);
        txId = `DB-${Date.now()}`;
      }

      // Create DRC in database
      const drc = new DRC({
        drcId,
        appUserId: user._id,
        currentOwner: user._id,
        status: 'pending', // Will be updated when approved
        zone: 'Residential', // Default values
        fsi: 2.5,
        area: 1000,
        location: description || 'TBD',
        ipfsHash: ipfsHash || 'QmNoHash',
        transactions: [{
          type: 'created',
          timestamp: new Date(),
          txId,
        }],
      });

      if (blockchainSuccess) {
        drc.blockchainTxId = txId;
      }

      await drc.save();

      res.status(201).json({
        success: true,
        message: 'DRC issued successfully',
        data: {
          drcId,
          txId,
          blockchain: {
            success: blockchainSuccess,
            txId,
          },
          ipfs: {
            success: !!ipfsHash,
            hash: ipfsHash,
          },
        },
      });
    } catch (error) {
      logger.error('Issue DRC error:', error);
      res.status(500).json({
        success: false,
        message: 'Error issuing DRC',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/approval/approve-drc
 * Approve DRC on approval-channel (ULBs function)
 * This approves a DRC that was issued by DTCP
 */
router.post(
  '/approve-drc',
  authenticate,
  authorize('authority'), // ULBs authority can approve
  transactionLimiter,
  validateRequest(approveDRCSchema),
  async (req, res) => {
    try {
      const { drcId } = req.body;
      const user = req.user;

      // Verify DRC exists in database
      const drc = await DRC.findOne({ drcId });
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found',
        });
      }

      // Approve DRC on approval-chaincode
      let txId = null;
      let blockchainSuccess = false;
      try {
        // Convert Mongoose document to plain object and ensure required properties
        const userPlain = user.toObject ? user.toObject() : (user._doc ? { ...user._doc } : { ...user });
        const approvalUser = {
          ...userPlain,
          role: userPlain.role || user.role || 'authority', // Ensure role is preserved
          level: userPlain.level || user.level || 'L1', // Ensure level is preserved for authority users
          _approvalOrg: 'ULBs'
        };
        const { gateway, contract } = await getApprovalContract(approvalUser);
        
        try {
          // Wait a moment for peer connections to be fully established
          await new Promise(resolve => setTimeout(resolve, 3000));
          
          // ApproveDRC(drcId, verifiedBy)
          const result = await contract.submitTransaction(
            'ApproveDRC',
            drcId,
            'ULBs' // Verified by ULBs organization
          );

          const drcResult = result ? JSON.parse(result.toString()) : {};
          // Extract transaction ID from result or generate one
          txId = drcResult.txId || drcResult.TxId || drcResult.BlockchainTxId || `TX-${Date.now()}`;
          blockchainSuccess = true;
          logger.info(`DRC ${drcId} approved on approval-chaincode by ${user.email}, txId: ${txId}`);
        } finally {
          gateway.disconnect();
        }
      } catch (fabricError) {
        logger.error(`Blockchain transaction failed: ${fabricError.message}`);
        txId = `DB-${Date.now()}`;
      }

      // Update DRC in database
      if (blockchainSuccess) {
        // If approved on approval-chaincode, mark as approved-l2 (ready for marketplace)
        drc.status = 'approved-l2';
        drc.transactions.push({
          type: 'approved-l2',
          from: drc.currentOwner,
          txId,
        });
        drc.blockchainTxId = txId;
        await drc.save();
      }

      res.json({
        success: true,
        message: 'DRC approved successfully',
        data: {
          drcId,
          txId,
          blockchain: {
            success: blockchainSuccess,
          },
        },
      });
    } catch (error) {
      logger.error('Approve DRC error:', error);
      res.status(500).json({
        success: false,
        message: 'Error approving DRC',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/approval/reject-drc
 * Reject DRC on approval-channel (ULBs function)
 */
router.post(
  '/reject-drc',
  authenticate,
  authorize('authority'),
  transactionLimiter,
  validateRequest(rejectDRCSchema),
  async (req, res) => {
    try {
      const { drcId, rejectionReason } = req.body;
      const user = req.user;

      // Verify DRC exists
      const drc = await DRC.findOne({ drcId });
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found',
        });
      }

      // Reject DRC on approval-chaincode
      let txId = null;
      let blockchainSuccess = false;
      try {
        // For rejection, we need ULBs MSP
        // Convert Mongoose document to plain object and ensure required properties
        const userPlain = user.toObject ? user.toObject() : (user._doc ? { ...user._doc } : { ...user });
        const approvalUser = {
          ...userPlain,
          role: userPlain.role || user.role || 'authority', // Ensure role is preserved
          level: userPlain.level || user.level || 'L1', // Ensure level is preserved for authority users
          _approvalOrg: 'ULBs'
        };
        const { gateway, contract } = await getApprovalContract(approvalUser);
        
        try {
          // Wait a moment for peer connections to be fully established
          await new Promise(resolve => setTimeout(resolve, 3000));
          
          // RejectDRC(drcId, verifiedBy, rejectionReason)
          const result = await contract.submitTransaction(
            'RejectDRC',
            drcId,
            'ULBs',
            rejectionReason
          );

          const drcResult = result ? JSON.parse(result.toString()) : {};
          // Extract transaction ID from result or generate one
          txId = drcResult.BlockchainTxId || drcResult.txId || drcResult.TxId || `TX-${Date.now()}`;
          blockchainSuccess = true;
          logger.info(`DRC ${drcId} rejected on approval-chaincode by ${user.email}, txId: ${txId}`);
        } finally {
          gateway.disconnect();
        }
      } catch (fabricError) {
        logger.error(`Blockchain transaction failed: ${fabricError.message}`);
        txId = `DB-${Date.now()}`;
      }

      // Update DRC in database
      if (blockchainSuccess) {
        drc.status = 'rejected';
        drc.transactions.push({
          type: 'rejected',
          from: drc.currentOwner,
          txId,
        });
        drc.blockchainTxId = txId;
        await drc.save();
      }

      res.json({
        success: true,
        message: 'DRC rejected successfully',
        data: {
          drcId,
          txId,
          rejectionReason,
          blockchain: {
            success: blockchainSuccess,
          },
        },
      });
    } catch (error) {
      logger.error('Reject DRC error:', error);
      res.status(500).json({
        success: false,
        message: 'Error rejecting DRC',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/approval/pending-drcs
 * Get pending DRCs awaiting approval from approval-chaincode
 */
router.get(
  '/pending-drcs',
  authenticate,
  authorize('authority'),
  async (req, res) => {
    try {
      const { gateway, contract } = await getApprovalContract(req.user);
      
      try {
        // GetPendingDRCs() - returns DRCs with VerificationStatus = PENDING
        const result = await contract.evaluateTransaction('GetPendingDRCs');
        const pendingDRCs = JSON.parse(result.toString());

        res.json({
          success: true,
          data: {
            drcs: pendingDRCs,
            count: pendingDRCs.length,
          },
        });
      } finally {
        gateway.disconnect();
      }
    } catch (error) {
      logger.error('Get pending DRCs error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching pending DRCs',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/approval/all-drcs
 * Get all DRCs from approval-chaincode
 */
router.get(
  '/all-drcs',
  authenticate,
  authorize('authority'),
  async (req, res) => {
    try {
      // Use ULBs for querying
      // Convert Mongoose document to plain object and ensure required properties
      const userPlain = req.user.toObject ? req.user.toObject() : (req.user._doc ? { ...req.user._doc } : { ...req.user });
      const queryUser = {
        ...userPlain,
        role: userPlain.role || req.user.role || 'authority', // Ensure role is preserved
        level: userPlain.level || req.user.level || 'L1', // Ensure level is preserved for authority users
        _approvalOrg: 'ULBs'
      };
      const { gateway, contract } = await getApprovalContract(queryUser);
      
      try {
        const result = await contract.evaluateTransaction('GetAllDRCs');
        const allDRCs = JSON.parse(result.toString());

        res.json({
          success: true,
          data: {
            drcs: allDRCs,
            count: allDRCs.length,
          },
        });
      } finally {
        gateway.disconnect();
      }
    } catch (error) {
      logger.error('Get all DRCs error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching DRCs',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/approval/drc/:drcId
 * Get a specific DRC from approval-chaincode
 */
router.get(
  '/drc/:drcId',
  authenticate,
  authorize('authority'),
  async (req, res) => {
    try {
      const { drcId } = req.params;
      // Use ULBs for querying
      // Convert Mongoose document to plain object and ensure required properties
      const userPlain = req.user.toObject ? req.user.toObject() : (req.user._doc ? { ...req.user._doc } : { ...req.user });
      const queryUser = {
        ...userPlain,
        role: userPlain.role || req.user.role || 'authority', // Ensure role is preserved
        level: userPlain.level || req.user.level || 'L1', // Ensure level is preserved for authority users
        _approvalOrg: 'ULBs'
      };
      const { gateway, contract } = await getApprovalContract(queryUser);
      
      try {
        const result = await contract.evaluateTransaction('ReadDRC', drcId);
        const drc = JSON.parse(result.toString());

        res.json({
          success: true,
          data: {
            drc,
          },
        });
      } finally {
        gateway.disconnect();
      }
    } catch (error) {
      logger.error('Get DRC error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching DRC',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/approval/approve-purchase
 * Approve purchase request (Authority/ULBs function)
 * This completes the purchase transaction on marketplace-channel after approval
 */
router.post(
  '/approve-purchase',
  authenticate,
  authorize('authority'),
  requireLevel('L2'), // Only L2 authority can approve purchases
  transactionLimiter,
  validateRequest(approvePurchaseSchema),
  async (req, res) => {
    try {
      const { drcId } = req.body;
      const user = req.user;

      // Find DRC - check both purchase and issuance statuses
      let drc = await DRC.findOne({ 
        drcId, 
        status: 'pending-purchase-approval' 
      });
      
      if (!drc) {
        // Check if this is actually an issuance request (status: pending) that was incorrectly routed here
        const issuanceDRC = await DRC.findOne({ drcId, status: 'pending' });
        if (issuanceDRC) {
          logger.warn(`DRC ${drcId} is an issuance request (status: pending) but was routed to purchase approval endpoint`);
          return res.status(400).json({
            success: false,
            message: 'This is a DRC issuance request, not a purchase request. Please use the DRC approval endpoint instead.',
            data: {
              drcId,
              actualStatus: issuanceDRC.status,
              expectedStatus: 'pending-purchase-approval',
              suggestion: 'Use POST /api/drc/approve-l1 or /api/drc/approve-l2 for DRC issuance approvals'
            }
          });
        }
        
        return res.status(404).json({
          success: false,
          message: 'DRC not found or no pending purchase request',
        });
      }
      
      // Additional validation: ensure this is actually a purchase request
      if (!drc.purchaseRequestId && drc.status !== 'pending-purchase-approval') {
        logger.warn(`DRC ${drcId} does not have purchaseRequestId but status is ${drc.status}`);
        return res.status(400).json({
          success: false,
          message: 'This DRC does not have a purchase request. It may be an issuance request instead.',
          data: {
            drcId,
            status: drc.status,
            purchaseRequestId: drc.purchaseRequestId,
            suggestion: 'Use POST /api/drc/approve-l1 or /api/drc/approve-l2 for DRC issuance approvals'
          }
        });
      }

      // Step 1: Find the actual purchase request ID on blockchain
      // The purchase request ID in database might not match blockchain if creation failed
      let actualPurchaseRequestId = drc.purchaseRequestId;
      let buyerId = null;
      
      try {
        // Convert Mongoose document to plain object and ensure required properties
        const userPlain = user.toObject ? user.toObject() : (user._doc ? { ...user._doc } : { ...user });
        // CRITICAL: Preserve actual user.level (should be L2 for this route - middleware already verified)
        const actualLevel = user.level || userPlain.level;
        if (!actualLevel || actualLevel !== 'L2') {
          logger.error(`User ${user.email} level is ${actualLevel}, but L2 is required for purchase approval`);
          return res.status(403).json({
            success: false,
            message: `Access denied. Requires authority level L2. Current level: ${actualLevel || 'unknown'}`,
          });
        }
        const approvalUser = {
          ...userPlain,
          role: user.role || userPlain.role || 'authority',
          level: actualLevel, // Use actual user level (must be L2)
          _approvalOrg: 'ULBs'
        };
        const { gateway: queryGateway, contract: queryContract } = await getApprovalContract(approvalUser);
        
        try {
          // First, try to read the purchase request using the stored ID
          if (drc.purchaseRequestId) {
            try {
              const requestResult = await queryContract.evaluateTransaction('ReadPurchaseRequest', drc.purchaseRequestId);
              const request = JSON.parse(requestResult.toString());
              if (request && request.DRCID === drcId && request.Status === 'PENDING') {
                actualPurchaseRequestId = request.PurchaseRequestID || drc.purchaseRequestId;
                buyerId = request.BuyerAppUserId;
                logger.info(`Found purchase request ${actualPurchaseRequestId} for DRC ${drcId}`);
              }
            } catch (readError) {
              logger.warn(`Purchase request ${drc.purchaseRequestId} not found on blockchain, searching by DRC ID...`);
              
              // If not found, search all pending purchase requests for this DRC
              try {
                let allPendingResult;
                let allPending = [];
                
                // Try GetPendingPurchaseRequests first
                try {
                  allPendingResult = await queryContract.evaluateTransaction('GetPendingPurchaseRequests');
                  logger.info(`GetPendingPurchaseRequests returned: ${allPendingResult ? allPendingResult.toString().substring(0, 200) : 'null'}`);
                  
                  if (allPendingResult && allPendingResult.length > 0) {
                    try {
                      allPending = JSON.parse(allPendingResult.toString());
                      if (!Array.isArray(allPending)) {
                        logger.warn(`GetPendingPurchaseRequests returned non-array, converting to array`);
                        allPending = [];
                      }
                    } catch (parseError) {
                      logger.error(`Failed to parse GetPendingPurchaseRequests result: ${parseError.message}`);
                      allPending = [];
                    }
                  }
                } catch (pendingError) {
                  logger.warn(`GetPendingPurchaseRequests failed: ${pendingError.message}, trying GetAllPurchaseRequests`);
                  
                  // Fallback: try GetAllPurchaseRequests and filter for PENDING
                  try {
                    const allResult = await queryContract.evaluateTransaction('GetAllPurchaseRequests');
                    if (allResult && allResult.length > 0) {
                      const all = JSON.parse(allResult.toString());
                      if (Array.isArray(all)) {
                        allPending = all.filter(req => req.Status === 'PENDING');
                        logger.info(`Found ${allPending.length} pending requests from GetAllPurchaseRequests`);
                      }
                    }
                  } catch (allError) {
                    logger.error(`GetAllPurchaseRequests also failed: ${allError.message}`);
                  }
                }
                
                if (allPending.length === 0) {
                  logger.warn(`No pending purchase requests found on blockchain for DRC ${drcId}`);
                  
                  // Check if purchase request might exist but not be pending (already processed?)
                  try {
                    const allResult = await queryContract.evaluateTransaction('GetAllPurchaseRequests');
                    if (allResult && allResult.length > 0) {
                      const all = JSON.parse(allResult.toString());
                      if (Array.isArray(all)) {
                        const drcRequests = all.filter(
                          req => req && normalizeDrcId(req.DRCID) === normalizeDrcId(drcId)
                        );
                        if (drcRequests.length > 0) {
                          const statuses = drcRequests.map(r => r.Status).join(', ');
                          logger.warn(`Found ${drcRequests.length} purchase request(s) for DRC ${drcId} but none are PENDING. Statuses: ${statuses}`);
                          throw new Error(`Purchase request for DRC ${drcId} exists but is not in PENDING status. Current status: ${statuses}`);
                        }
                      }
                    }
                  } catch (checkError) {
                    logger.warn(`Could not check all purchase requests: ${checkError.message}`);
                  }
                  
                  // If we have a purchaseRequestId in database but it doesn't exist on blockchain, it's orphaned
                  if (drc.purchaseRequestId) {
                    logger.error(`Purchase request ${drc.purchaseRequestId} exists in database but not found on blockchain - orphaned record`);
                    throw new Error(`Purchase request ${drc.purchaseRequestId} not found on blockchain. The purchase request may not have been created successfully on the blockchain, or the transaction may have failed. Please recreate the purchase request.`);
                  } else {
                    throw new Error(`No pending purchase requests found on blockchain for DRC ${drcId}. Please ensure the purchase request was created successfully.`);
                  }
                }
                
                logger.info(`Found ${allPending.length} pending purchase requests on blockchain`);
                const matchingRequest = allPending.find(req => {
                  const matches =
                    req &&
                    normalizeDrcId(req.DRCID) === normalizeDrcId(drcId) &&
                    req.Status === 'PENDING';
                  if (matches) {
                    logger.info(`Found matching purchase request: ${JSON.stringify(req)}`);
                  }
                  return matches;
                });
                
                if (matchingRequest) {
                  actualPurchaseRequestId = matchingRequest.PurchaseRequestID;
                  buyerId = matchingRequest.BuyerAppUserId;
                  logger.info(`Found purchase request ${actualPurchaseRequestId} for DRC ${drcId} by searching pending requests`);
                  
                  // Update database with correct purchase request ID if different
                  if (drc.purchaseRequestId !== actualPurchaseRequestId) {
                    logger.info(`Updating database purchase request ID from ${drc.purchaseRequestId} to ${actualPurchaseRequestId}`);
                    drc.purchaseRequestId = actualPurchaseRequestId;
                    await drc.save();
                  }
                } else {
                  logger.warn(`No matching purchase request found. Searched ${allPending.length} requests. DRC ID: ${drcId}`);
                  logger.warn(`Available DRC IDs in pending requests: ${allPending.map(r => r?.DRCID).filter(Boolean).join(', ')}`);
                  
                  // If we have a purchaseRequestId in database but it doesn't match, check if it exists
                  if (drc.purchaseRequestId) {
                    try {
                      const checkResult = await queryContract.evaluateTransaction('ReadPurchaseRequest', drc.purchaseRequestId);
                      const checkRequest = JSON.parse(checkResult.toString());
                      if (checkRequest && checkRequest.DRCID === drcId) {
                        logger.info(`Found purchase request ${drc.purchaseRequestId} by ID but status is ${checkRequest.Status}, not PENDING`);
                        throw new Error(`Purchase request ${drc.purchaseRequestId} exists but status is ${checkRequest.Status}, not PENDING`);
                      }
                    } catch (checkError) {
                      logger.warn(`Could not read purchase request ${drc.purchaseRequestId}: ${checkError.message}`);
                    }
                  }
                  
                  throw new Error(`No pending purchase request found for DRC ${drcId} on blockchain`);
                }
              } catch (searchError) {
                logger.error(`Could not find purchase request for DRC ${drcId}: ${searchError.message}`, searchError);
                throw new Error(`Purchase request not found on blockchain for DRC ${drcId}. The purchase request may not have been created successfully.`);
              }
            }
          } else {
            // No purchase request ID in database, search by DRC ID
            try {
              let allPendingResult;
              let allPending = [];
              
              // Try GetPendingPurchaseRequests first
              try {
                allPendingResult = await queryContract.evaluateTransaction('GetPendingPurchaseRequests');
                logger.info(`GetPendingPurchaseRequests returned: ${allPendingResult ? allPendingResult.toString().substring(0, 200) : 'null'}`);
                
                if (allPendingResult && allPendingResult.length > 0) {
                  try {
                    allPending = JSON.parse(allPendingResult.toString());
                    if (!Array.isArray(allPending)) {
                      logger.warn(`GetPendingPurchaseRequests returned non-array, converting to array`);
                      allPending = [];
                    }
                  } catch (parseError) {
                    logger.error(`Failed to parse GetPendingPurchaseRequests result: ${parseError.message}`);
                    allPending = [];
                  }
                }
              } catch (pendingError) {
                logger.warn(`GetPendingPurchaseRequests failed: ${pendingError.message}, trying GetAllPurchaseRequests`);
                
                // Fallback: try GetAllPurchaseRequests and filter for PENDING
                try {
                  const allResult = await queryContract.evaluateTransaction('GetAllPurchaseRequests');
                  if (allResult && allResult.length > 0) {
                    const all = JSON.parse(allResult.toString());
                    if (Array.isArray(all)) {
                      allPending = all.filter(req => req.Status === 'PENDING');
                      logger.info(`Found ${allPending.length} pending requests from GetAllPurchaseRequests`);
                    }
                  }
                } catch (allError) {
                  logger.error(`GetAllPurchaseRequests also failed: ${allError.message}`);
                }
              }
              
              if (allPending.length === 0) {
                logger.warn(`No pending purchase requests found on blockchain for DRC ${drcId}`);
                throw new Error(`No pending purchase requests found on blockchain`);
              }
              
              logger.info(`Found ${allPending.length} pending purchase requests on blockchain`);
              const matchingRequest = allPending.find(req => {
                const matches =
                  req &&
                  normalizeDrcId(req.DRCID) === normalizeDrcId(drcId) &&
                  req.Status === 'PENDING';
                if (matches) {
                  logger.info(`Found matching purchase request: ${JSON.stringify(req)}`);
                }
                return matches;
              });
              
              if (matchingRequest) {
                actualPurchaseRequestId = matchingRequest.PurchaseRequestID;
                buyerId = matchingRequest.BuyerAppUserId;
                logger.info(`Found purchase request ${actualPurchaseRequestId} for DRC ${drcId} by searching pending requests`);
                
                // Update database with correct purchase request ID
                drc.purchaseRequestId = actualPurchaseRequestId;
                await drc.save();
              } else {
                logger.warn(`No matching purchase request found. Searched ${allPending.length} requests. DRC ID: ${drcId}`);
                logger.warn(`Available DRC IDs in pending requests: ${allPending.map(r => r?.DRCID).filter(Boolean).join(', ')}`);
                throw new Error(`No pending purchase request found for DRC ${drcId} on blockchain`);
              }
            } catch (searchError) {
              logger.error(`Could not find purchase request for DRC ${drcId}: ${searchError.message}`, searchError);
              throw new Error(`Purchase request not found on blockchain for DRC ${drcId}. Please ensure the purchase request was created successfully.`);
            }
          }
        } finally {
          queryGateway.disconnect();
        }
      } catch (findError) {
        logger.error(`Error finding purchase request for DRC ${drcId}: ${findError.message}`);
        // Auto-clean orphaned DB record so it doesn't keep failing approvals/UI
        const storedPurchaseRequestId = drc?.purchaseRequestId;
        await rollbackOrphanedPurchaseRequest(drc, findError.message || 'Purchase request not found on blockchain');

        return res.status(404).json({
          success: false,
          message: findError.message || 'Purchase request not found on blockchain',
          code: 'ORPHANED_PURCHASE_REQUEST',
          data: {
            drcId,
            storedPurchaseRequestId,
            cleanedUp: true,
            suggestion: 'This purchase request does not exist on blockchain anymore. Ask the buyer to create a fresh purchase request (Buy again).',
          },
        });
      }

      // Step 2: Approve purchase request on approval-channel
      let approvalTxId = null;
      let approvalSuccess = false;
      try {
        const userPlain = user.toObject ? user.toObject() : (user._doc ? { ...user._doc } : { ...user });
        const actualLevel = user.level || userPlain.level;
        const approvalUser = {
          ...userPlain,
          role: user.role || userPlain.role || 'authority',
          level: actualLevel,
          _approvalOrg: 'ULBs'
        };
        const { gateway: approvalGateway, contract: approvalContract } = await getApprovalContract(approvalUser);
        
        try {
          // Wait a moment for peer connections to be fully established
          await new Promise(resolve => setTimeout(resolve, 3000));
          
          // ApprovePurchaseDRC(purchaseRequestId, verifiedBy)
          const result = await approvalContract.submitTransaction(
            'ApprovePurchaseDRC',
            actualPurchaseRequestId,
            'ULBs'
          );

          const requestResult = result ? JSON.parse(result.toString()) : {};
          // Extract transaction ID from result or generate one
          approvalTxId = requestResult.txId || requestResult.TxId || requestResult.BlockchainTxId || `TX-${Date.now()}`;
          approvalSuccess = true;
          logger.info(`Purchase request approved for DRC ${drcId} by ${user.email}, txId: ${approvalTxId}`);
        } finally {
          approvalGateway.disconnect();
        }
      } catch (fabricError) {
        logger.error(`Approval channel transaction failed: ${fabricError.message}`);
        approvalTxId = `DB-${Date.now()}`;
      }

      // Step 3: Complete purchase on marketplace-channel
      // buyerId should already be set from Step 1, but verify it exists
      if (!buyerId) {
        logger.error(`Buyer ID not found for purchase request ${actualPurchaseRequestId}`);
        return res.status(500).json({
          success: false,
          message: 'Buyer information not found in purchase request',
          data: {
            drcId,
            purchaseRequestId: actualPurchaseRequestId,
            approval: { success: approvalSuccess },
          },
        });
      }

      let marketplaceTxId = null;
      let marketplaceSuccess = false;
      
      if (buyerId) {
        try {
          // Find buyer user
          const buyer = await User.findById(buyerId);
          if (buyer) {
            const { gateway: marketplaceGateway, contract: marketplaceContract } = await getContract(buyer);
            
            try {
              // First, check DRC status on blockchain before attempting purchase
              let blockchainDrc = null;
              let needsListing = false;
              try {
                const drcCheck = await marketplaceContract.evaluateTransaction('ReadDRC', drcId);
                blockchainDrc = JSON.parse(drcCheck.toString());
                
                // Check if DRC is already sold
                if (blockchainDrc.Status === 'sold') {
                  logger.info(`DRC ${drcId} is already sold on blockchain, skipping BuyDRC`);
                  marketplaceSuccess = true; // Consider this success since it's already sold
                  marketplaceTxId = blockchainDrc.BlockchainTxId || `ALREADY-SOLD-${Date.now()}`;
                  // Update database to reflect sold status
                  drc.status = 'sold';
                  drc.isListed = false;
                  await drc.save();
                } else if (!blockchainDrc.IsListed) {
                  // DRC exists but is not listed - need to list it first
                  logger.warn(`DRC ${drcId} is not listed on blockchain, attempting to list before purchase`);
                  needsListing = true;
                  
                  // Get listing details from purchase request or database
                  let listingPrice = drc.listedPrice || blockchainDrc.ListedPrice || 0;
                  
                  // Try to get price from purchase request if available
                  try {
                    const { gateway: reqGateway, contract: reqContract } = await getApprovalContract({ ...user, _approvalOrg: 'ULBs' });
                    try {
                      const reqResult = await reqContract.evaluateTransaction('ReadPurchaseRequest', actualPurchaseRequestId);
                      const reqData = JSON.parse(reqResult.toString());
                      if (reqData.Price) {
                        listingPrice = reqData.Price;
                        logger.info(`Using price ${listingPrice} from purchase request for DRC ${drcId}`);
                      }
                    } catch (reqError) {
                      logger.warn(`Could not read purchase request for price: ${reqError.message}`);
                    } finally {
                      reqGateway.disconnect();
                    }
                  } catch (reqGatewayError) {
                    logger.warn(`Could not connect to approval gateway for purchase request: ${reqGatewayError.message}`);
                  }
                  
                  // Try to list the DRC first (use current owner's identity from database)
                  try {
                    const seller = await User.findById(drc.currentOwner);
                    if (seller) {
                      const { gateway: sellerGateway, contract: sellerContract } = await getContract(seller);
                      try {
                        // ListForSale(drcId, price, ipfsHash, appUserId)
                        await sellerContract.submitTransaction(
                          'ListForSale',
                          drcId,
                          listingPrice.toString(),
                          drc.ipfsHash || blockchainDrc.ipfsHash || 'QmNoHash',
                          seller._id.toString()
                        );
                        logger.info(`DRC ${drcId} re-listed on blockchain before purchase completion with price ${listingPrice}`);
                        // Wait a moment for listing to commit
                        await new Promise(resolve => setTimeout(resolve, 2000));
                      } finally {
                        sellerGateway.disconnect();
                      }
                    }
                  } catch (listError) {
                    logger.error(`Failed to re-list DRC ${drcId} before purchase: ${listError.message}`);
                    // If listing fails, check if it's because DRC is already sold or doesn't exist
                    if (listError.message && (listError.message.includes('sold') || listError.message.includes('does not exist'))) {
                      logger.warn(`DRC ${drcId} cannot be listed: ${listError.message}, purchase may not be possible`);
                      // Don't throw - let BuyDRC attempt fail and handle it below
                    } else {
                      // For other listing errors, log but continue - BuyDRC might still work
                      logger.warn(`Re-listing failed but continuing with purchase attempt: ${listError.message}`);
                    }
                  }
                }
              } catch (readError) {
                logger.warn(`Could not read DRC ${drcId} from blockchain: ${readError.message}`);
                // Continue with purchase attempt - DRC might not exist yet
              }
              
              // Only attempt BuyDRC if DRC is not already sold
              if (!marketplaceSuccess && blockchainDrc?.Status !== 'sold') {
                // BuyDRC(drcId, buyerAppUserId) - Complete the purchase
                const result = await marketplaceContract.submitTransaction(
                  'BuyDRC',
                  drcId,
                  buyerId.toString()
                );

                const drcResult = JSON.parse(result.toString());
                // Extract transaction ID from result or generate one
                marketplaceTxId = drcResult.BlockchainTxId || drcResult.txId || drcResult.TxId || `TX-${Date.now()}`;
                marketplaceSuccess = true;
                logger.info(`Purchase completed on marketplace for DRC ${drcId}, txId: ${marketplaceTxId}`);
                
                // Verify the DRC status was updated to 'sold' on blockchain
                if (drcResult.Status !== 'sold') {
                  logger.warn(`DRC ${drcId} status is ${drcResult.Status} instead of 'sold' after BuyDRC transaction`);
                }
              }
            } finally {
              marketplaceGateway.disconnect();
            }
          }
        } catch (fabricError) {
          logger.error(`Marketplace channel transaction failed: ${fabricError.message}`);
          
          // Check if error is because DRC is already sold or doesn't exist
          if (fabricError.message && (fabricError.message.includes('not available for sale') || fabricError.message.includes('does not exist'))) {
            // Try to verify if DRC is already sold
            try {
              const buyer = await User.findById(buyerId);
              if (buyer) {
                const { gateway: verifyGateway, contract: verifyContract } = await getContract(buyer);
                try {
                  const verifyResult = await verifyContract.evaluateTransaction('ReadDRC', drcId);
                  const verifyDrc = JSON.parse(verifyResult.toString());
                  if (verifyDrc.Status === 'sold' && verifyDrc.CurrentOwner === buyerId.toString()) {
                    logger.info(`DRC ${drcId} is already sold to buyer ${buyerId}, purchase already completed`);
                    marketplaceSuccess = true;
                    marketplaceTxId = verifyDrc.BlockchainTxId || `ALREADY-SOLD-${Date.now()}`;
                  }
                } catch (verifyError) {
                  // DRC doesn't exist or can't be read
                  logger.warn(`Could not verify DRC ${drcId} status: ${verifyError.message}`);
                } finally {
                  verifyGateway.disconnect();
                }
              }
            } catch (verifyGatewayError) {
              logger.warn(`Could not verify DRC status: ${verifyGatewayError.message}`);
            }
          }
          
          if (!marketplaceSuccess) {
            marketplaceTxId = `DB-${Date.now()}`;
          }
        }
      }

      // Step 3: Generate Transfer Certificate after purchase completion (L2 Authority)
      // Wait a moment for BuyDRC transaction to fully commit before generating certificate
      let transferCertTxId = null;
      let transferCertSuccess = false;
      let certificateId = null;
      let certIpfsHash = null;

      if (approvalSuccess && marketplaceSuccess && buyerId) {
        // Add a small delay to ensure BuyDRC transaction is committed
        await new Promise(resolve => setTimeout(resolve, 2000)); // 2 second delay
        
        // Verify DRC status is 'sold' before generating certificate
        try {
          const buyer = await User.findById(buyerId);
          if (buyer) {
            const { gateway: verifyGateway, contract: verifyContract } = await getContract(buyer);
            try {
              const verifyResult = await verifyContract.evaluateTransaction('ReadDRC', drcId);
              const verifyDrc = JSON.parse(verifyResult.toString());
              if (verifyDrc.Status !== 'sold') {
                logger.warn(`DRC ${drcId} status is ${verifyDrc.Status}, waiting longer before generating certificate...`);
                await new Promise(resolve => setTimeout(resolve, 3000)); // Wait 3 more seconds
              }
            } catch (verifyError) {
              logger.warn(`Could not verify DRC status before certificate generation: ${verifyError.message}`);
            } finally {
              verifyGateway.disconnect();
            }
          }
        } catch (verifyError) {
          logger.warn(`Error verifying DRC status: ${verifyError.message}`);
        }
        
        try {
          // Generate unique certificate ID
          certificateId = `TC-${drcId}-${Date.now()}`;
          
          // Upload transfer certificate metadata to IPFS
          try {
            const certMetadata = {
              certificateId,
              drcId,
              previousOwner: drc.currentOwner.toString(),
              newOwner: buyerId.toString(),
              transferDate: new Date().toISOString(),
              generatedBy: user._id.toString(),
              purchaseTxId: marketplaceTxId,
            };
            certIpfsHash = await uploadJSON(certMetadata);
            logger.info(`Transfer certificate metadata uploaded to IPFS: ${certIpfsHash}`);
          } catch (ipfsError) {
            logger.warn(`IPFS upload failed for transfer certificate: ${ipfsError.message}`);
          }

          // Generate transfer certificate on blockchain
          const { gateway: certGateway, contract: certContract } = await getContract(user);
          try {
            const result = await certContract.submitTransaction(
              'GenerateTransferCertificate',
              drcId,
              certificateId,
              user._id.toString()
            );
            const resultObj = result ? JSON.parse(result.toString()) : {};
            transferCertTxId = resultObj.BlockchainTxId || resultObj.txId || resultObj.TxId || `CERT-TX-${Date.now()}`;
            transferCertSuccess = true;
            logger.info(`Transfer certificate generated for DRC ${drcId}, certificateId: ${certificateId}, txId: ${transferCertTxId}`);
          } finally {
            certGateway.disconnect();
          }
        } catch (certError) {
          logger.error(`Transfer certificate generation failed: ${certError.message}`);
          transferCertTxId = `DB-CERT-${Date.now()}`;
        }
      }

      // Update DRC in database only if both approval and marketplace transactions succeeded
      if (!approvalSuccess) {
        logger.error(`Purchase approval failed for DRC ${drcId} - approval transaction did not succeed`);
        return res.status(500).json({
          success: false,
          message: 'Failed to approve purchase request on approval-channel. Please try again.',
          data: {
            drcId,
            approval: { success: false },
          },
        });
      }

      if (!marketplaceSuccess || !buyerId) {
        logger.error(`Purchase completion failed for DRC ${drcId} - marketplace transaction did not succeed or buyer not found`);
        return res.status(500).json({
          success: false,
          message: 'Failed to complete purchase on marketplace-channel. Approval was successful but purchase completion failed.',
          data: {
            drcId,
            approval: { success: approvalSuccess },
            marketplace: { success: false },
          },
        });
      }

      // Both transactions succeeded - update database
      const previousOwner = drc.currentOwner;
      const purchasePrice = drc.listedPrice || 0; // Save price before clearing
      
      // Ensure buyerId is converted to ObjectId if it's a string
      // buyerId comes from purchase request as string (BuyerAppUserId)
      let buyerObjectId = buyerId;
      if (typeof buyerId === 'string') {
        try {
          // Try to find user to get proper ObjectId
          const buyerUser = await User.findById(buyerId);
          if (buyerUser) {
            buyerObjectId = buyerUser._id;
            logger.info(`Converted buyerId string ${buyerId} to ObjectId ${buyerObjectId} for DRC ${drcId}`);
          } else {
            // If user not found by ID, try to create ObjectId directly
            const mongoose = (await import('mongoose')).default;
            buyerObjectId = new mongoose.Types.ObjectId(buyerId);
            logger.info(`Converted buyerId string ${buyerId} to ObjectId using mongoose for DRC ${drcId}`);
          }
        } catch (idError) {
          logger.error(`Error converting buyerId to ObjectId: ${idError.message}, using as-is`);
          // Fallback: try to use as ObjectId directly
          try {
            const mongoose = (await import('mongoose')).default;
            buyerObjectId = new mongoose.Types.ObjectId(buyerId);
          } catch (fallbackError) {
            logger.error(`Failed to convert buyerId ${buyerId} to ObjectId: ${fallbackError.message}`);
            // Last resort: use string and let mongoose handle it
            buyerObjectId = buyerId;
          }
        }
      }
      
      drc.currentOwner = buyerObjectId;
      drc.isListed = false;
      drc.listingType = undefined;
      drc.lastSalePrice = purchasePrice; // Preserve purchase price
      drc.listedPrice = undefined; // Clear listing price
      drc.listingDuration = undefined;
      drc.status = 'sold';
      drc.purchaseRequestId = undefined;
      drc.transactions.push({
        type: 'bought',
        from: previousOwner,
        to: buyerObjectId, // Use converted ObjectId
        price: purchasePrice, // Use saved price
        txId: marketplaceTxId,
        timestamp: new Date(),
      });
      
      // Add transfer certificate information if generated
      if (transferCertSuccess && certificateId) {
        drc.transferCertificate = {
          certificateId,
          generatedAt: new Date(),
          generatedBy: user._id,
          certificateTxId: transferCertTxId,
          ipfsHash: certIpfsHash || undefined,
          status: 'generated',
        };
        drc.transactions.push({
          type: 'transfer-certificate-generated',
          from: previousOwner,
          to: buyerObjectId, // Use converted ObjectId
          timestamp: new Date(),
          txId: transferCertTxId,
        });
      } else {
        logger.warn(`Transfer certificate generation failed for DRC ${drcId}, but purchase was completed`);
      }
      
      drc.blockchainTxId = marketplaceTxId;
      await drc.save();

      // Verify ownership was updated correctly
      const savedDrc = await DRC.findById(drc._id);
      if (savedDrc && savedDrc.currentOwner) {
        logger.info(`Purchase approval completed successfully for DRC ${drcId} by L2 authority ${user.email}. Ownership transferred to buyer ${buyerObjectId} (currentOwner: ${savedDrc.currentOwner})`);
      } else {
        logger.warn(`Purchase approval completed but ownership verification failed for DRC ${drcId}. Buyer: ${buyerObjectId}`);
      }

      res.json({
        success: true,
        message: 'Purchase request approved, transaction completed' + (transferCertSuccess ? ', and transfer certificate generated' : ''),
        data: {
          drcId,
          purchaseRequestId: actualPurchaseRequestId || drc.purchaseRequestId,
          approvalTxId,
          marketplaceTxId,
          transferCertificate: transferCertSuccess ? {
            certificateId,
            txId: transferCertTxId,
            ipfsHash: certIpfsHash || undefined,
          } : null,
          approval: {
            success: approvalSuccess,
          },
          marketplace: {
            success: marketplaceSuccess,
          },
          transferCertificate: {
            success: transferCertSuccess,
          },
        },
      });
    } catch (error) {
      logger.error('Approve purchase error:', error);
      res.status(500).json({
        success: false,
        message: 'Error approving purchase request',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/approval/reject-purchase
 * Reject purchase request (Authority/ULBs function)
 */
router.post(
  '/reject-purchase',
  authenticate,
  authorize('authority'),
  transactionLimiter,
  validateRequest(rejectPurchaseSchema),
  async (req, res) => {
    try {
      const { drcId, rejectionReason } = req.body;
      const user = req.user;

      // Find DRC with pending purchase approval
      const drc = await DRC.findOne({ 
        drcId, 
        status: 'pending-purchase-approval' 
      });
      
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found or no pending purchase request',
        });
      }

      // Try to reject purchase request on approval-channel
      // If purchase request doesn't exist on blockchain, still clean up database
      let rejectionTxId = null;
      let rejectionSuccess = false;
      let purchaseRequestExists = false;
      
      if (drc.purchaseRequestId) {
        try {
          // Convert Mongoose document to plain object and ensure required properties
          const userPlain = user.toObject ? user.toObject() : (user._doc ? { ...user._doc } : { ...user });

          try {
            // Wait a moment for peer connections to be fully established
            await new Promise(resolve => setTimeout(resolve, 3000));
            
            // First check if purchase request exists
            try {
              const checkResult = await approvalContract.evaluateTransaction('ReadPurchaseRequest', drc.purchaseRequestId);
              const checkRequest = JSON.parse(checkResult.toString());
              if (checkRequest && checkRequest.Status === 'PENDING') {
                purchaseRequestExists = true;
                
                // RejectPurchaseDRC(purchaseRequestId, verifiedBy, rejectionReason)
                const result = await approvalContract.submitTransaction(
                  'RejectPurchaseDRC',
                  drc.purchaseRequestId,
                  'ULBs',
                  rejectionReason || 'Purchase request rejected by authority'
                );

                const requestResult = result ? JSON.parse(result.toString()) : {};
                rejectionTxId = requestResult.txId || requestResult.TxId || requestResult.BlockchainTxId || `TX-${Date.now()}`;
                rejectionSuccess = true;
                logger.info(`Purchase request rejected for DRC ${drcId} by ${user.email}, txId: ${rejectionTxId}`);
              } else {
                logger.warn(`Purchase request ${drc.purchaseRequestId} exists but status is ${checkRequest?.Status || 'unknown'}, cleaning up database only`);
              }
            } catch (readError) {
              logger.warn(`Purchase request ${drc.purchaseRequestId} not found on blockchain: ${readError.message}. Cleaning up database only.`);
              // Purchase request doesn't exist on blockchain - this is an orphaned record
              // We'll still clean up the database
            } finally {
              approvalGateway.disconnect();
            }
          } catch (fabricError) {
            logger.error(`Approval channel transaction failed: ${fabricError.message}`);
            // If it's a "does not exist" error, we'll still clean up the database
            if (fabricError.message && fabricError.message.includes('does not exist')) {
              logger.info(`Purchase request ${drc.purchaseRequestId} does not exist on blockchain, cleaning up orphaned database record`);
            } else {
              rejectionTxId = `DB-${Date.now()}`;
            }
          }
        } catch (gatewayError) {
          logger.error(`Failed to connect to approval gateway: ${gatewayError.message}`);
        }
      }

      // Update DRC in database - return to listed status
      // Always clean up database even if blockchain rejection failed (for orphaned records)
      drc.status = 'listed'; // Return to listed status
      drc.purchaseRequestId = undefined;
      drc.transactions.push({
        type: 'purchase-rejected',
        from: drc.currentOwner,
        price: drc.listedPrice,
        txId: rejectionTxId || `CLEANUP-${Date.now()}`,
        timestamp: new Date(),
        note: purchaseRequestExists ? undefined : 'Orphaned purchase request cleaned up (not found on blockchain)',
      });
      await drc.save();

      const blockchainStatus = rejectionSuccess ? 'yes' : 'no - orphaned record';
      logger.info(`Purchase request cleaned up for DRC ${drcId} by ${user.email} (blockchain: ${blockchainStatus})`);

      res.json({
        success: true,
        message: purchaseRequestExists 
          ? 'Purchase request rejected' 
          : 'Orphaned purchase request cleaned up (purchase request was not found on blockchain)',
        data: {
          drcId,
          purchaseRequestId: drc.purchaseRequestId || 'N/A',
          rejectionTxId: rejectionTxId || `CLEANUP-${Date.now()}`,
          rejectionReason: rejectionReason || 'Purchase request cleaned up',
          blockchain: {
            success: rejectionSuccess,
            exists: purchaseRequestExists,
          },
        },
      });
    } catch (error) {
      logger.error('Reject purchase error:', error);
      res.status(500).json({
        success: false,
        message: 'Error rejecting purchase request',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/approval/pending-purchases
 * Get pending purchase requests
 */
router.get(
  '/pending-purchases',
  authenticate,
  authorize('authority'),
  async (req, res) => {
    try {
      // Convert Mongoose document to plain object and ensure required properties
      const userPlain = req.user.toObject ? req.user.toObject() : (req.user._doc ? { ...req.user._doc } : { ...req.user });
      const queryUser = {
        ...userPlain,
        role: userPlain.role || req.user.role || 'authority', // Ensure role is preserved
        level: userPlain.level || req.user.level || 'L1', // Ensure level is preserved for authority users
        _approvalOrg: 'ULBs'
      };
      const { gateway, contract } = await getApprovalContract(queryUser);
      
      try {
        const result = await contract.evaluateTransaction('GetPendingPurchaseRequests');
        const pendingRequests = JSON.parse(result.toString());

        res.json({
          success: true,
          data: {
            requests: pendingRequests,
            count: pendingRequests.length,
          },
        });
      } finally {
        gateway.disconnect();
      }
    } catch (error) {
      logger.error('Get pending purchases error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching pending purchase requests',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/approval/generate-transfer-certificate
 * Generate transfer certificate for a sold DRC (L2 Authority only)
 * This can be used to manually generate a transfer certificate if it wasn't generated automatically
 */
router.post(
  '/generate-transfer-certificate',
  authenticate,
  authorize('authority'),
  requireLevel('L2'), // Only L2 authority can generate transfer certificates
  transactionLimiter,
  validateRequest(generateTransferCertificateSchema),
  async (req, res) => {
    try {
      const { drcId, certificateId } = req.body;
      const user = req.user;

      // Find DRC that is sold
      const drc = await DRC.findOne({ 
        drcId, 
        status: 'sold' 
      });
      
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found or not sold',
        });
      }

      // Check if certificate already exists
      if (drc.transferCertificate && drc.transferCertificate.certificateId) {
        return res.status(400).json({
          success: false,
          message: 'Transfer certificate already exists for this DRC',
          data: {
            certificateId: drc.transferCertificate.certificateId,
          },
        });
      }

      // Generate unique certificate ID if not provided
      const finalCertificateId = certificateId || `TC-${drcId}-${Date.now()}`;

      // Upload transfer certificate metadata to IPFS
      let certIpfsHash = null;
      try {
        const certMetadata = {
          certificateId: finalCertificateId,
          drcId,
          previousOwner: drc.transactions.find(tx => tx.type === 'bought')?.from?.toString() || drc.appUserId.toString(),
          newOwner: drc.currentOwner.toString(),
          transferDate: drc.transactions.find(tx => tx.type === 'bought')?.timestamp || new Date().toISOString(),
          generatedBy: user._id.toString(),
          purchaseTxId: drc.blockchainTxId,
        };
        certIpfsHash = await uploadJSON(certMetadata);
        logger.info(`Transfer certificate metadata uploaded to IPFS: ${certIpfsHash}`);
      } catch (ipfsError) {
        logger.warn(`IPFS upload failed for transfer certificate: ${ipfsError.message}`);
      }

      // Generate transfer certificate on blockchain
      let certTxId = null;
      let blockchainSuccess = false;
      try {
        const { gateway, contract } = await getContract(user);
        try {
          const result = await contract.submitTransaction(
            'GenerateTransferCertificate',
            drcId,
            finalCertificateId,
            user._id.toString()
          );
          const resultObj = result ? JSON.parse(result.toString()) : {};
          certTxId = resultObj.BlockchainTxId || resultObj.txId || resultObj.TxId || `CERT-TX-${Date.now()}`;
          blockchainSuccess = true;
          logger.info(`Transfer certificate generated for DRC ${drcId}, certificateId: ${finalCertificateId}, txId: ${certTxId}`);
        } finally {
          gateway.disconnect();
        }
      } catch (fabricError) {
        logger.error(`Transfer certificate generation failed: ${fabricError.message}`);
        certTxId = `DB-CERT-${Date.now()}`;
      }

      // Update DRC in database
      drc.transferCertificate = {
        certificateId: finalCertificateId,
        generatedAt: new Date(),
        generatedBy: user._id,
        certificateTxId: certTxId,
        ipfsHash: certIpfsHash || undefined,
        status: 'generated',
      };
      drc.transactions.push({
        type: 'transfer-certificate-generated',
        from: drc.transactions.find(tx => tx.type === 'bought')?.from || drc.appUserId,
        to: drc.currentOwner,
        timestamp: new Date(),
        txId: certTxId,
      });
      await drc.save();

      res.json({
        success: true,
        message: 'Transfer certificate generated successfully',
        data: {
          drcId,
          certificateId: finalCertificateId,
          txId: certTxId,
          ipfsHash: certIpfsHash,
          blockchain: {
            success: blockchainSuccess,
          },
        },
      });
    } catch (error) {
      logger.error('Generate transfer certificate error:', error);
      res.status(500).json({
        success: false,
        message: 'Error generating transfer certificate',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

export default router;

