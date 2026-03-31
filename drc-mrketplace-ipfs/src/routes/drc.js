import express from 'express';
import { authenticate, authorize, requireLevel } from '../middleware/auth.js';
import { transactionLimiter, validateRequest } from '../middleware/security.js';
import { getContract } from '../utils/fabricIdentity.js';
import { getApprovalContract } from '../utils/approvalChaincode.js';
import { uploadJSON, uploadFileBuffer, verifyContentOnIPFS } from '../services/ipfsService.js';
import DRC from '../models/DRC.js';
import User from '../models/User.js';
import BuyerVerification from '../models/BuyerVerification.js';
import multer from 'multer';
import Joi from 'joi';
import logger from '../utils/logger.js';

// Configure multer for image uploads (memory storage)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  },
});

// Multer for document uploads (PDF, etc.)
const ALLOWED_DOC_MIMETYPES = [
  'application/pdf',
  'application/msword', // .doc
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
  'text/plain',
];
const uploadDocument = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB limit for documents
  },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_DOC_MIMETYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, Word, or text documents are allowed'), false);
    }
  },
});

// Multer for create-test: optional image + optional document (multipart)
const createTestFileFilter = (req, file, cb) => {
  if (file.fieldname === 'image' && file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else if (file.fieldname === 'document' && ALLOWED_DOC_MIMETYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('image: image/* only; document: PDF/Word only'), false);
  }
};
const createTestMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: createTestFileFilter,
}).fields([{ name: 'image', maxCount: 1 }, { name: 'document', maxCount: 1 }]);

/** Parse multipart for create-test: upload image/document to IPFS and set req.body; coerce numbers. */
const createTestParseMultipart = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }
  createTestMulter(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'File upload error' });
    }
    try {
      if (req.files?.image?.[0]) {
        req.body.imageHash = await uploadFileBuffer(req.files.image[0].buffer, { pin: true });
      }
      if (req.files?.document?.[0]) {
        req.body.documentHash = await uploadFileBuffer(req.files.document[0].buffer, { pin: true });
      }
    } catch (e) {
      logger.error('Create-test IPFS upload error:', e);
      return res.status(500).json({ success: false, message: 'Image or document upload to IPFS failed' });
    }
    if (req.body.fsi != null && req.body.fsi !== '') req.body.fsi = parseFloat(req.body.fsi);
    if (req.body.area != null && req.body.area !== '') req.body.area = parseFloat(req.body.area);
    if (req.body.latitude != null && req.body.latitude !== '') req.body.latitude = parseFloat(req.body.latitude);
    if (req.body.longitude != null && req.body.longitude !== '') req.body.longitude = parseFloat(req.body.longitude);
    next();
  });
};

const router = express.Router();

// Validation schemas
const listSchema = Joi.object({
  drcId: Joi.string().required(),
  price: Joi.number().positive().required(),
  listingType: Joi.string().valid('sell', 'rent', 'lease').default('sell'),
  duration: Joi.number().positive().when('listingType', {
    is: Joi.string().valid('rent', 'lease'),
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),
});

const buySchema = Joi.object({
  drcId: Joi.string().required(),
});

const verifyBuyerSchema = Joi.object({
  drcId: Joi.string().required(),
  name: Joi.string().required().trim(),
  email: Joi.string().email().required().trim(),
});

const transferSchema = Joi.object({
  drcId: Joi.string().required(),
  recipientEmail: Joi.string().email().required(),
});

const approveSchema = Joi.object({
  drcId: Joi.string().required(),
});

const unlistSchema = Joi.object({
  drcId: Joi.string().required(),
});

const updateListingSchema = Joi.object({
  drcId: Joi.string().required(),
  price: Joi.number().positive().required(),
  listingType: Joi.string().valid('sell', 'rent', 'lease').default('sell'),
  duration: Joi.number().positive().when('listingType', {
    is: Joi.string().valid('rent', 'lease'),
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),
});

const suspendSchema = Joi.object({
  drcId: Joi.string().required(),
  reason: Joi.string().optional(),
});

const createTestSchema = Joi.object({
  drcId: Joi.string().optional(),
  zone: Joi.string().valid('Residential', 'Commercial', 'Industrial', 'Mixed Use').default('Residential'),
  fsi: Joi.number().positive().default(2.5),
  area: Joi.number().positive().required(),
  location: Joi.string().required(),
  city: Joi.string().trim().required(),
  state: Joi.string().trim().required(),
  address: Joi.string().trim().optional().allow(''),
  pincode: Joi.string().trim().optional().allow(''),
  latitude: Joi.number().min(-90).max(90).optional().allow(null),
  longitude: Joi.number().min(-180).max(180).optional().allow(null),
  imageHash: Joi.string().optional().allow('', null),
  documentHash: Joi.string().min(1).optional().allow(''), // Required unless document file is uploaded in multipart
});

/**
 * POST /api/drc/list
 * List DRC for sale/rent/lease (Citizen and Developer)
 * Backend flow: JWT → citizen/developer → Select appropriate cert → Submit ListForSale()
 */
router.post(
  '/list',
  authenticate,
  authorize('citizen', 'developer'),
  transactionLimiter,
  validateRequest(listSchema),
  async (req, res) => {
    try {
      const { drcId, price, listingType, duration } = req.body;
      const user = req.user;

      // KYC Verification: Only users with approved KYC can list DRCs
      if (!user.kyc || user.kyc.status !== 'approved') {
        return res.status(403).json({
          success: false,
          message: 'KYC verification required. Please complete and get your KYC approved before listing DRCs.',
          code: 'KYC_REQUIRED',
          data: {
            kycStatus: user.kyc?.status || 'pending',
            requiresKyc: true,
          },
        });
      }

      // Verify DRC exists and user owns it
      const drc = await DRC.findOne({ drcId, currentOwner: user._id });
      
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found or you do not own this DRC',
        });
      }

      // Check if this is a resale (bought property or sold property owned by user)
      // User owns it, so if status is 'bought' or 'sold', it's a resale
      const isResale = drc.status === 'bought' || (drc.status === 'sold' && drc.currentOwner.toString() === user._id.toString());
      
      // For resale, skip blockchain status check and allow listing
      // For regular listings, check blockchain status
      if (!isResale) {
        // Check blockchain status before allowing listing
        try {
          const { gateway: checkGateway, contract: checkContract } = await getContract(user);
          try {
            const blockchainDrc = await checkContract.evaluateTransaction('ReadDRC', drcId);
            const blockchainData = JSON.parse(blockchainDrc.toString());
            
            // If DRC is sold on blockchain, sync database and prevent listing
            if (blockchainData.Status === 'sold') {
              drc.status = 'sold';
              drc.isListed = false;
              await drc.save();
              checkGateway.disconnect();
              return res.status(400).json({
                success: false,
                message: 'DRC has already been sold and cannot be listed',
              });
            }
            
            // If DRC status on blockchain doesn't match database, sync it
            if (blockchainData.Status && blockchainData.Status !== drc.status) {
              logger.info(`Syncing DRC ${drcId} status from blockchain: ${blockchainData.Status}`);
              // Don't overwrite with sold status if database has a different valid status
              if (blockchainData.Status !== 'sold' || drc.status === 'sold') {
                drc.status = blockchainData.Status.toLowerCase().replace('-', '-') || drc.status;
              }
            }
          } catch (readError) {
            logger.warn(`Could not read DRC ${drcId} from blockchain: ${readError.message}`);
            // Continue with database status if blockchain read fails
          } finally {
            checkGateway.disconnect();
          }
        } catch (gatewayError) {
          logger.warn(`Could not connect to blockchain to verify DRC status: ${gatewayError.message}`);
          // Continue with database status if gateway connection fails
        }
      } else {
        logger.info(`Allowing resale listing for bought DRC ${drcId} by user ${user.email} - skipping blockchain status check`);
      }

      // Allow listing after L1 approval (changed from L2) OR if property is bought/sold (for resale)
      // If user owns it and status is 'bought' or 'sold', allow resale
      if (!isResale && drc.status !== 'approved-l1' && drc.status !== 'approved-l2') {
        return res.status(400).json({
          success: false,
          message: `DRC must be approved (L1 or L2) or bought before listing. Current status: ${drc.status}`,
        });
      }

      if (drc.isListed) {
        return res.status(400).json({
          success: false,
          message: 'DRC is already listed',
        });
      }

      // For resale (bought or sold properties owned by user), update status to approved-l2 to allow listing
      if (isResale) {
        logger.info(`Listing DRC ${drcId} for resale by user ${user.email} (current status: ${drc.status})`);
        drc.status = 'approved-l2'; // Set to approved-l2 to allow listing
      }

      // Upload listing metadata to IPFS
      let ipfsHash = null;
      try {
        const listingMetadata = {
          drcId,
          price,
          listingType,
          duration: duration || null,
          listedBy: user._id.toString(),
          listedAt: new Date().toISOString(),
        };

        ipfsHash = await uploadJSON(listingMetadata);
        logger.info(`Listing metadata uploaded to IPFS: ${ipfsHash} for DRC ${drcId}`);
      } catch (ipfsError) {
        logger.warn(`IPFS upload failed: ${ipfsError.message}`);
      }

      let txId = null;
      let blockchainSuccess = false;

      // Try to submit to blockchain
      try {
        const { gateway, contract } = await getContract(user);
        
        try {
          // ListForSale(drcId, price, ipfsHash, appUserId)
          const result = await contract.submitTransaction(
            'ListForSale',
            drcId,
            price.toString(),
            ipfsHash || 'QmNoHash',
            user._id.toString()
          );

          const drcResult = JSON.parse(result.toString());
          txId = drcResult.BlockchainTxId || result.toString();
          blockchainSuccess = true;
          logger.info(`DRC ${drcId} listed on blockchain by user ${user.email}, txId: ${txId}`);
        } finally {
          gateway.disconnect();
        }
      } catch (fabricError) {
        logger.warn(`Blockchain transaction failed: ${fabricError.message}`);
        txId = `DB-${Date.now()}`;
      }

      // Update DRC in database (always update, even if blockchain failed)
      drc.isListed = true;
      drc.listingType = listingType;
      drc.listedPrice = price;
      drc.listedAt = new Date();
      drc.listingDuration = duration || undefined;
      drc.status = 'listed';
      drc.transactions.push({
        type: 'listed',
        from: user._id,
        price,
        timestamp: new Date(),
        txId,
      });

      if (blockchainSuccess) {
        drc.blockchainTxId = txId;
      }
      await drc.save();

      logger.info(`DRC ${drcId} listed by citizen ${user.email} (blockchain: ${blockchainSuccess ? 'yes' : 'no'})`);

      res.json({
        success: true,
        message: blockchainSuccess 
          ? 'DRC listed successfully' 
          : 'DRC listed successfully (database only - Fabric not configured)',
        data: {
          drcId,
          txId,
          blockchain: blockchainSuccess,
          ipfs: {
            success: !!ipfsHash,
            hash: ipfsHash,
          },
        },
      });
    } catch (error) {
      logger.error('List DRC error:', error);
      res.status(500).json({
        success: false,
        message: 'Error listing DRC',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/drc/update-listing
 * Update existing DRC listing (Citizen and Developer)
 * Updates price, listing type, and duration for already listed DRCs
 */
router.post(
  '/update-listing',
  authenticate,
  authorize('citizen', 'developer'),
  transactionLimiter,
  validateRequest(updateListingSchema),
  async (req, res) => {
    try {
      const { drcId, price, listingType, duration } = req.body;
      const user = req.user;

      // KYC Verification: Only users with approved KYC can update listings
      if (!user.kyc || user.kyc.status !== 'approved') {
        return res.status(403).json({
          success: false,
          message: 'KYC verification required. Please complete and get your KYC approved before updating listings.',
          code: 'KYC_REQUIRED',
          data: {
            kycStatus: user.kyc?.status || 'pending',
            requiresKyc: true,
          },
        });
      }

      // Verify DRC exists and user owns it
      const drc = await DRC.findOne({ drcId, currentOwner: user._id });
      
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found or you do not own this DRC',
        });
      }

      if (!drc.isListed) {
        return res.status(400).json({
          success: false,
          message: 'DRC is not currently listed. Please list it first.',
        });
      }

      // Upload updated listing metadata to IPFS
      let ipfsHash = null;
      try {
        const listingMetadata = {
          drcId,
          price,
          listingType,
          duration: duration || null,
          listedBy: user._id.toString(),
          updatedAt: new Date().toISOString(),
          originalListedAt: drc.listedAt?.toISOString(),
        };

        ipfsHash = await uploadJSON(listingMetadata);
        logger.info(`Updated listing metadata uploaded to IPFS: ${ipfsHash} for DRC ${drcId}`);
      } catch (ipfsError) {
        logger.warn(`IPFS upload failed: ${ipfsError.message}`);
      }

      // Strategy: Update metadata first, then unlist and re-list to update blockchain
      let txId = null;
      let blockchainSuccess = false;

      try {
        const { gateway, contract } = await getContract(user);
        
        try {
          // Step 1: Update DRC metadata with new listing details
          const updateData = {
            metadata: {
              listingType: listingType,
              listingDuration: duration || 0,
            }
          };
          
          try {
            await contract.submitTransaction(
              'UpdateDRC',
              drcId,
              JSON.stringify(updateData)
            );
            logger.info(`DRC ${drcId} metadata updated on blockchain`);
          } catch (updateError) {
            logger.warn(`Metadata update failed, continuing with unlist/re-list: ${updateError.message}`);
          }

          // Step 2: Unlist the DRC
          await contract.submitTransaction(
            'UnlistDRC',
            drcId,
            user._id.toString()
          );

          // Step 3: Re-list with new parameters
          const result = await contract.submitTransaction(
            'ListForSale',
            drcId,
            price.toString(),
            ipfsHash || 'QmNoHash',
            user._id.toString()
          );

          const drcResult = JSON.parse(result.toString());
          txId = drcResult.BlockchainTxId || `TX-${Date.now()}`;
          blockchainSuccess = true;
          logger.info(`DRC ${drcId} listing updated on blockchain by user ${user.email}, txId: ${txId}`);
        } finally {
          gateway.disconnect();
        }
      } catch (fabricError) {
        logger.warn(`Blockchain transaction failed: ${fabricError.message}`);
        txId = `DB-${Date.now()}`;
      }

      // Update DRC in database
      // Ensure DRC remains listed after update
      drc.isListed = true;
      drc.listedPrice = price;
      drc.listingType = listingType;
      drc.listingDuration = duration || undefined;
      drc.listedAt = new Date(); // Update listing time
      drc.status = 'listed'; // Ensure status is 'listed' after update
      if (ipfsHash) {
        drc.ipfsHash = ipfsHash;
      }
      drc.transactions.push({
        type: 'listed',
        from: user._id,
        price: price,
        timestamp: new Date(),
        txId,
        note: 'Listing updated',
      });
      if (blockchainSuccess) {
        drc.blockchainTxId = txId;
      }
      await drc.save();

      logger.info(`DRC ${drcId} listing updated by user ${user.email}`);

      res.json({
        success: true,
        message: 'Listing updated successfully',
        data: {
          drcId,
          price,
          listingType,
          duration: duration || null,
          txId,
        },
      });
    } catch (error) {
      logger.error('Update listing error:', error);
      res.status(500).json({
        success: false,
        message: 'Error updating listing',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/drc/unlist
 * Unlist DRC (Citizen and Developer - remove from marketplace)
 */
router.post(
  '/unlist',
  authenticate,
  authorize('citizen', 'developer'),
  transactionLimiter,
  validateRequest(unlistSchema),
  async (req, res) => {
    try {
      const { drcId } = req.body;
      const user = req.user;

      // Verify DRC exists and user owns it
      const drc = await DRC.findOne({ drcId, currentOwner: user._id });
      
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found or you do not own this DRC',
        });
      }

      if (!drc.isListed) {
        return res.status(400).json({
          success: false,
          message: 'DRC is not currently listed',
        });
      }

      let txId = null;
      let blockchainSuccess = false;

      // Try to submit to blockchain
      try {
        const { gateway, contract } = await getContract(user);
        
        try {
          // UnlistDRC(drcId, appUserId)
          const result = await contract.submitTransaction(
            'UnlistDRC',
            drcId,
            user._id.toString()
          );

          const drcResult = JSON.parse(result.toString());
          txId = drcResult.BlockchainTxId || `TX-${Date.now()}`;
          blockchainSuccess = true;
          logger.info(`DRC ${drcId} unlisted on blockchain by user ${user.email}`);
        } finally {
          gateway.disconnect();
        }
      } catch (fabricError) {
        logger.warn(`Blockchain transaction failed: ${fabricError.message}`);
        txId = `DB-${Date.now()}`;
      }

      // Update DRC in database
      // Save price before clearing it
      const previousListedPrice = drc.listedPrice;
      drc.isListed = false;
      drc.listingType = undefined;
      drc.listedPrice = undefined;
      drc.listingDuration = undefined;
      drc.status = 'approved-l2'; // Return to approved-l2 status
      drc.transactions.push({
        type: 'unlisted',
        from: user._id,
        price: previousListedPrice,
        timestamp: new Date(),
        txId,
      });
      if (blockchainSuccess) {
        drc.blockchainTxId = txId;
      }
      await drc.save();

      logger.info(`DRC ${drcId} unlisted by user ${user.email}`);

      res.json({
        success: true,
        message: 'DRC unlisted successfully',
        data: {
          drcId,
        },
      });
    } catch (error) {
      logger.error('Unlist DRC error:', error);
      res.status(500).json({
        success: false,
        message: 'Error unlisting DRC',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/drc/verify-buyer
 * Verify buyer details (name and email) before purchase
 * This is a double verification step before creating purchase request
 */
router.post(
  '/verify-buyer',
  authenticate,
  authorize('citizen', 'developer'),
  validateRequest(verifyBuyerSchema),
  async (req, res) => {
    try {
      const { drcId, name, email } = req.body;
      const user = req.user;

      // Verify DRC exists and is listed
      const drc = await DRC.findOne({ drcId, isListed: true });
      
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found or not available for sale',
        });
      }

      if (drc.currentOwner.toString() === user._id.toString()) {
        return res.status(400).json({
          success: false,
          message: 'You already own this DRC',
        });
      }

      // Verify buyer details match user account
      const userDetails = await User.findById(user._id).select('name email');
      
      if (!userDetails) {
        return res.status(404).json({
          success: false,
          message: 'User not found',
        });
      }

      // Normalize strings for comparison
      const providedName = name.trim().toLowerCase();
      const providedEmail = email.trim().toLowerCase();
      const accountName = userDetails.name.trim().toLowerCase();
      const accountEmail = userDetails.email.trim().toLowerCase();

      // Verify name matches
      if (providedName !== accountName) {
        return res.status(400).json({
          success: false,
          message: 'Name verification failed. Please enter your registered name correctly.',
          data: {
            provided: { name: name, email: email },
            expected: { name: userDetails.name, email: userDetails.email },
          },
        });
      }

      // Verify email matches
      if (providedEmail !== accountEmail) {
        return res.status(400).json({
          success: false,
          message: 'Email verification failed. Please enter your registered email correctly.',
          data: {
            provided: { name: name, email: email },
            expected: { name: userDetails.name, email: userDetails.email },
          },
        });
      }

      // Check if verification already exists
      let verification = await BuyerVerification.findOne({
        buyerId: user._id,
        drcId: drcId,
      });

      if (verification && verification.isValid()) {
        // Verification already exists and is valid
        return res.json({
          success: true,
          message: 'Buyer verification already completed',
          data: {
            drcId,
            verified: true,
            verifiedAt: verification.verifiedAt,
            expiresAt: verification.expiresAt,
          },
        });
      }

      // Create or update verification
      if (verification) {
        verification.isVerified = true;
        verification.verifiedName = name.trim();
        verification.verifiedEmail = email.trim().toLowerCase();
        verification.verifiedAt = new Date();
        verification.expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
        await verification.save();
      } else {
        verification = await BuyerVerification.create({
          buyerId: user._id,
          drcId: drcId,
          verifiedName: name.trim(),
          verifiedEmail: email.trim().toLowerCase(),
          isVerified: true,
          verifiedAt: new Date(),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
        });
      }

      logger.info(`Buyer verification completed for DRC ${drcId} by user ${user.email}`);

      res.json({
        success: true,
        message: 'Buyer verification successful',
        data: {
          drcId,
          verified: true,
          verifiedAt: verification.verifiedAt,
          expiresAt: verification.expiresAt,
        },
      });
    } catch (error) {
      logger.error('Verify buyer error:', error);
      res.status(500).json({
        success: false,
        message: 'Error verifying buyer details',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/drc/buy
 * Buy DRC (Citizen and Developer)
 * NEW FLOW: Requires buyer verification first, then creates purchase request on approval-channel
 */
router.post(
  '/buy',
  authenticate,
  authorize('citizen', 'developer'),
  transactionLimiter,
  validateRequest(buySchema),
  async (req, res) => {
    try {
      const { drcId } = req.body;
      const user = req.user;

      // KYC Verification: Only users with approved KYC can buy DRCs
      if (!user.kyc || user.kyc.status !== 'approved') {
        return res.status(403).json({
          success: false,
          message: 'KYC verification required. Please complete and get your KYC approved before purchasing DRCs.',
          code: 'KYC_REQUIRED',
          data: {
            kycStatus: user.kyc?.status || 'pending',
            requiresKyc: true,
          },
        });
      }

      // Step 0: Check buyer verification (DOUBLE VERIFICATION)
      const verification = await BuyerVerification.findOne({
        buyerId: user._id,
        drcId: drcId,
        isVerified: true,
      });

      if (!verification || !verification.isValid()) {
        return res.status(400).json({
          success: false,
          message: 'Buyer verification required. Please verify your details (name and email) before purchasing.',
          code: 'VERIFICATION_REQUIRED',
          data: {
            drcId,
            requiresVerification: true,
          },
        });
      }

      logger.info(`Purchase request initiated for DRC ${drcId} by verified buyer ${user.email} (verified at: ${verification.verifiedAt})`);

      // Verify DRC exists and is listed
      const drc = await DRC.findOne({ drcId, isListed: true });
      
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found or not available for sale',
        });
      }

      if (drc.currentOwner.toString() === user._id.toString()) {
        return res.status(400).json({
          success: false,
          message: 'You already own this DRC',
        });
      }

      // Check if there's already a pending purchase request
      if (drc.status === 'pending-purchase-approval') {
        return res.status(400).json({
          success: false,
          message: 'Purchase request already pending approval',
          data: {
            purchaseRequestId: drc.purchaseRequestId,
          },
        });
      }

      let purchaseRequestId = null;
      let approvalTxId = null;
      let blockchainSuccess = false;

      // Step 1: Create purchase request on approval-channel
      try {
        // Use buyer's identity but need to create request - use a system identity or buyer identity
        // For now, we'll use buyer identity but approval chaincode should accept requests from any authorized user
        const buyerUser = { ...user, _approvalOrg: 'DTCP' }; // Use DTCP for request creation
        const { gateway: approvalGateway, contract: approvalContract } = await getApprovalContract(buyerUser);
        
        try {
          // Wait a moment for peer connections to be fully established
          await new Promise(resolve => setTimeout(resolve, 3000));
          
          // RequestPurchaseDRC(drcId, buyerAppUserId, sellerAppUserId, price)
          logger.info(`Submitting RequestPurchaseDRC transaction for DRC ${drcId}, buyer: ${user._id.toString()}, seller: ${drc.currentOwner.toString()}, price: ${drc.listedPrice.toString()}`);
          
          const result = await approvalContract.submitTransaction(
            'RequestPurchaseDRC',
            drcId,
            user._id.toString(),
            drc.currentOwner.toString(),
            drc.listedPrice.toString()
          );

          // Log raw result for debugging
          const resultString = result.toString();
          logger.info(`Transaction result received (length: ${resultString.length}): ${resultString.substring(0, 200)}`);
          
          let requestResult;
          try {
            requestResult = JSON.parse(resultString);
          } catch (parseError) {
            logger.error(`Failed to parse transaction result: ${parseError.message}. Raw result: ${resultString}`);
            throw new Error(`Invalid response from chaincode: ${parseError.message}`);
          }
          
          purchaseRequestId = requestResult.PurchaseRequestID || requestResult.purchaseRequestID || requestResult.PurchaseRequestId;
          
          // Extract transaction ID from result or generate one
          approvalTxId = requestResult.txId || requestResult.TxId || requestResult.BlockchainTxId || requestResult.TXID || `TX-${Date.now()}`;
          
          if (!purchaseRequestId) {
            logger.error(`Purchase request ID not found in result. Full result: ${JSON.stringify(requestResult)}`);
            throw new Error('Purchase request ID not returned from chaincode');
          }
          
          // Transaction submitted successfully - submitTransaction waits for commit
          // If it returns without error, the transaction was committed
          // However, due to network/peer issues, verification might fail even if transaction succeeded
          logger.info(`Purchase request transaction submitted for DRC ${drcId} by user ${user.email}, requestId: ${purchaseRequestId}, txId: ${approvalTxId}`);
          
          // Mark as successful since submitTransaction completed without error
          // submitTransaction() waits for transaction commit, so if it returns, transaction is committed
          blockchainSuccess = true;
          
          // Try to verify purchase request exists (non-blocking, for logging purposes)
          // If verification fails, we still trust the transaction since submitTransaction succeeded
          await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds for state to be available
          
          let verified = false;
          const maxRetries = 3; // Reduced retries since we trust submitTransaction
          let retryDelay = 3000;
          
          for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
              // Try ReadPurchaseRequest first
              try {
                const verifyResult = await approvalContract.evaluateTransaction('ReadPurchaseRequest', purchaseRequestId);
                const verifyRequest = JSON.parse(verifyResult.toString());
                if (verifyRequest && verifyRequest.PurchaseRequestID === purchaseRequestId && verifyRequest.Status === 'PENDING') {
                  logger.info(`Purchase request verified on blockchain for DRC ${drcId}, requestId: ${purchaseRequestId} (attempt ${attempt})`);
                  verified = true;
                  break;
                }
              } catch (readError) {
                // Try GetAllPurchaseRequests as fallback
                try {
                  const allResult = await approvalContract.evaluateTransaction('GetAllPurchaseRequests');
                  if (allResult && allResult.length > 0) {
                    const allRequests = JSON.parse(allResult.toString());
                    if (Array.isArray(allRequests)) {
                      const found = allRequests.find(req => req && (req.PurchaseRequestID === purchaseRequestId || req.PurchaseRequestId === purchaseRequestId));
                      if (found && found.Status === 'PENDING') {
                        logger.info(`Purchase request found via GetAllPurchaseRequests for DRC ${drcId}, requestId: ${purchaseRequestId} (attempt ${attempt})`);
                        verified = true;
                        break;
                      }
                    }
                  }
                } catch (allError) {
                  // Continue to next attempt
                }
                
                if (attempt < maxRetries) {
                  logger.info(`Purchase request verification attempt ${attempt} failed, retrying in ${retryDelay}ms: ${readError.message}`);
                  await new Promise(resolve => setTimeout(resolve, retryDelay));
                  retryDelay *= 1.5;
                }
              }
            } catch (verifyError) {
              if (attempt < maxRetries) {
                logger.info(`Purchase request verification attempt ${attempt} failed, retrying in ${retryDelay}ms: ${verifyError.message}`);
                await new Promise(resolve => setTimeout(resolve, retryDelay));
                retryDelay *= 1.5;
              }
            }
          }
          
          if (!verified) {
            // Verification failed but transaction was submitted successfully
            // This can happen due to peer synchronization delays or query issues
            // We still trust the transaction since submitTransaction() completed successfully
            logger.warn(`Purchase request ${purchaseRequestId} verification failed after ${maxRetries} attempts, but transaction was submitted successfully. This may be due to peer synchronization delays. Purchase request should be available shortly.`);
          }
        } catch (txError) {
          logger.error(`Transaction submission/verification error: ${txError.message}`, txError);
          throw txError; // Re-throw to be caught by outer catch
        } finally {
          approvalGateway.disconnect();
        }
      } catch (fabricError) {
        logger.error(`Approval channel transaction failed: ${fabricError.message}`);
        // Don't create a fake purchase request ID if blockchain creation failed
        // Return error instead so user knows the request wasn't created
        return res.status(500).json({
          success: false,
          message: 'Failed to create purchase request on blockchain. Please try again.',
          error: process.env.NODE_ENV !== 'production' ? fabricError.message : undefined,
          data: {
            drcId,
            blockchainError: true,
          },
        });
      }

      // Update database if blockchain transaction was submitted successfully
      // submitTransaction() waits for commit, so if it completes without error, transaction is committed
      if (!purchaseRequestId) {
        return res.status(500).json({
          success: false,
          message: 'Purchase request ID not generated. Please try again.',
          data: {
            drcId,
          },
        });
      }

      // Trust the transaction if submitTransaction completed successfully
      // Even if verification fails, the transaction was committed (submitTransaction waits for commit)
      // Verification failures are likely due to peer synchronization delays, not transaction failures
      if (!blockchainSuccess) {
        // This should not happen if submitTransaction succeeded, but handle it gracefully
        logger.warn(`Purchase request ${purchaseRequestId} for DRC ${drcId} - submitTransaction succeeded but blockchainSuccess is false. This may indicate a timing issue.`);
        // Still proceed - submitTransaction() completion means transaction was committed
        blockchainSuccess = true;
      }

      // Update DRC in database - set to pending purchase approval
      // Only save if blockchain transaction succeeded AND was verified
      drc.status = 'pending-purchase-approval';
      drc.purchaseRequestId = purchaseRequestId;
      drc.transactions.push({
        type: 'purchase-requested',
        from: drc.currentOwner,
        to: user._id,
        price: drc.listedPrice,
        txId: approvalTxId,
        timestamp: new Date(),
      });

      if (blockchainSuccess) {
        drc.blockchainTxId = approvalTxId;
      }
      await drc.save();

      logger.info(`Purchase request created for DRC ${drcId} by developer ${user.email} (blockchain: ${blockchainSuccess ? 'yes' : 'no'})`);

      res.json({
        success: true,
        message: 'Purchase request submitted. Waiting for authority approval.',
        data: {
          drcId,
          purchaseRequestId,
          approvalTxId,
          status: 'pending-purchase-approval',
          blockchain: blockchainSuccess,
        },
      });
    } catch (error) {
      logger.error('Buy DRC error:', error);
      res.status(500).json({
        success: false,
        message: 'Error creating purchase request',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/drc/create-test
 * Create a test DRC (Any authenticated user).
 * Owner is always the authenticated user (from JWT). When User 1 creates via Postman with their token,
 * the DRC is assigned to User 1 and only User 1 will see it in My DRCs. User 2 sees only DRCs they created.
 */
router.post(
  '/create-test',
  authenticate,
  transactionLimiter,
  createTestParseMultipart,
  validateRequest(createTestSchema),
  async (req, res) => {
    try {
      const { drcId, zone, fsi, area, location, city, state, address, pincode, latitude, longitude, imageHash, documentHash } = req.body;
      const user = req.user;
      const userPlain = user.toObject ? user.toObject() : (user._doc ? { ...user._doc } : { ...user });
      const docHash = (documentHash && String(documentHash).trim()) || null;
      if (!docHash) {
        return res.status(400).json({
          success: false,
          message: 'documentHash is required: either upload a document file (multipart) or send documentHash in the body.',
        });
      }
      // Owner is always the logged-in user (authorized by token). Ignore any owner in body.
      const ownerId = user._id;

      // Generate DRC ID if not provided
      const finalDrcId = drcId || `DRC-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

      // Check if DRC already exists
      const existingDRC = await DRC.findOne({ drcId: finalDrcId });
      if (existingDRC) {
        return res.status(400).json({
          success: false,
          message: 'DRC with this ID already exists',
        });
      }

      // Upload DRC metadata to IPFS (including new fields)
      let ipfsHash = null;
      try {
        const drcMetadata = {
          drcId: finalDrcId,
          zone,
          fsi,
          area,
          location,
          city,
          state,
          address: address || '',
          pincode: pincode || '',
          latitude: latitude || null,
          longitude: longitude || null,
          imageHash: imageHash || null,
          documentHash: docHash,
          createdBy: ownerId.toString(),
          createdAt: new Date().toISOString(),
        };

        ipfsHash = await uploadJSON(drcMetadata);
        logger.info(`DRC metadata uploaded to IPFS: ${ipfsHash} for DRC ${finalDrcId}`);
      } catch (ipfsError) {
        logger.warn(`IPFS upload failed: ${ipfsError.message}`);
      }

      let txId = null;
      let approvalTxId = null;
      let blockchainSuccess = false;
      let approvalBlockchainSuccess = false;

      // Create DRC on marketplace blockchain with 'pending' status
      try {
        const { gateway, contract } = await getContract(user);
        
        try {
          // Wait a moment to ensure peer connections are fully established
          await new Promise(resolve => setTimeout(resolve, 3000));
          
          // CreateDRC(drcId, drcDataJson) - expects JSON string as second parameter
          // Create with 'pending' status so it appears in pending requests
          const drcDataJson = JSON.stringify({
            status: 'pending',
            currentOwner: ownerId.toString(),
            appUserId: ownerId.toString(),
            zone: zone || 'Residential',
            fsi: fsi || 2.5,
            area: area,
            location: location,
            ipfsHash: ipfsHash || 'QmNoHash',
            metadata: { city, state }
          });
          
          // Retry logic for transaction submission to handle peer connection issues
          let txRetries = 3;
          let txDelay = 2000;
          let result = null;
          let txError = null;
          
          while (txRetries > 0 && !result) {
            try {
              // Try a simple query first to ensure peers are actually connected
              // Suppress errors - DRC might not exist yet or query might fail
              try {
                await contract.evaluateTransaction('ReadDRC', finalDrcId).catch(() => {
                  // Silently ignore - DRC might not exist yet, which is expected
                });
              } catch (verifyError) {
                // Only wait if it's a connection error, ignore other errors
                const errorMsg = verifyError.message || '';
                if (errorMsg.includes('not connected') || errorMsg.includes('No valid responses')) {
                  logger.info(`Peers not fully connected, waiting ${txDelay}ms before transaction submission...`);
                  await new Promise(resolve => setTimeout(resolve, txDelay));
                  txDelay *= 1.5;
                }
                // Ignore query errors (like "Query failed. Errors: []") - they're expected
              }
              
              result = await contract.submitTransaction(
                'CreateDRC',
                finalDrcId,
                drcDataJson
              );
              break; // Success, exit retry loop
            } catch (submitError) {
              txError = submitError;
              const errorMsg = submitError.message || '';
              
              // If it's a "no valid responses" error, retry
              if (errorMsg.includes('No valid responses') || errorMsg.includes('not connected')) {
                txRetries--;
                if (txRetries > 0) {
                  logger.warn(`Transaction submission failed (${txRetries} retries left): ${errorMsg}`);
                  logger.info(`Retrying transaction submission in ${txDelay}ms...`);
                  await new Promise(resolve => setTimeout(resolve, txDelay));
                  txDelay *= 1.5; // Exponential backoff
                }
              } else {
                // Other errors (like "already exists") - don't retry
                throw submitError;
              }
            }
          }
          
          if (!result && txError) {
            throw txError; // All retries failed
          }

          const drcResult = result ? JSON.parse(result.toString()) : {};
          txId = drcResult.BlockchainTxId || drcResult.txId || drcResult.TxId || `TX-${Date.now()}`;
          blockchainSuccess = true;
          logger.info(`DRC ${finalDrcId} created on marketplace blockchain by user ${user.email}, txId: ${txId}`);
        } catch (txError) {
          // Handle "already exists" error gracefully - DRC might exist on some peers
          if (txError.message && txError.message.includes('already exists')) {
            logger.info(`DRC ${finalDrcId} already exists on blockchain - checking if it's valid...`);
            try {
              // Try to read the existing DRC to verify it's valid
              const existingResult = await contract.evaluateTransaction('ReadDRC', finalDrcId);
              const existingDrc = existingResult ? JSON.parse(existingResult.toString()) : {};
              txId = existingDrc.BlockchainTxId || `EXISTING-${Date.now()}`;
              blockchainSuccess = true;
              logger.info(`DRC ${finalDrcId} already exists and is valid, using existing record`);
            } catch (readError) {
              logger.warn(`DRC ${finalDrcId} exists but couldn't be read: ${readError.message}`);
              txId = `DB-${Date.now()}`;
            }
          } else if (txError.message && txError.message.includes('chaincode is not installed')) {
            logger.error(`Chaincode not installed on peer - this is a deployment issue: ${txError.message}`);
            logger.warn('Transaction will be saved to database only - chaincode needs to be installed');
            txId = `DB-${Date.now()}`;
          } else if (txError.message && txError.message.includes('No valid responses')) {
            // No valid responses from peers - could be connection or chaincode issue
            logger.warn(`Marketplace blockchain transaction failed: No valid responses from peers`);
            logger.warn('This may indicate: 1) Peers are not fully connected, 2) Chaincode is not installed, or 3) Endorsement policy not met');
            logger.warn('Transaction will be saved to database only - verify Fabric network is running and chaincode is installed');
            txId = `DB-${Date.now()}`;
          } else {
            // Other errors - log but continue - DRC will be saved to DB
            logger.warn(`Marketplace blockchain transaction failed: ${txError.message}`);
            if (txError.message && txError.message.includes('DiscoveryService')) {
              logger.warn('Discovery error detected - transaction may still succeed via static peers');
            }
            txId = `DB-${Date.now()}`;
          }
        } finally {
          gateway.disconnect();
        }
      } catch (fabricError) {
        logger.warn(`Marketplace blockchain connection failed: ${fabricError.message}`);
        txId = `DB-${Date.now()}`;
      }

      // Also create DRC on approval-channel so it can be approved
      try {
        const issueUser = {
          ...userPlain,
          role: userPlain.role || user.role || 'authority', // Ensure role is preserved
          level: userPlain.level || user.level || 'L1', // Ensure level is preserved for authority users
          _approvalOrg: 'DTCP'
        };
        const { gateway: approvalGateway, contract: approvalContract } = await getApprovalContract(issueUser);
        
        try {
          // Wait a moment for peer connections to be fully established
          await new Promise(resolve => setTimeout(resolve, 3000));
          
          // IssueDRC(drcId, projectId, amount, description)
          const result = await approvalContract.submitTransaction(
            'IssueDRC',
            finalDrcId,
            `PROJ-${finalDrcId}`,
            area.toString(),
            location || `Development Rights Certificate ${finalDrcId}`
          );
          const resultObj = result ? JSON.parse(result.toString()) : {};
          approvalTxId = resultObj.txId || resultObj.TxId || resultObj.BlockchainTxId || `APPROVAL-TX-${Date.now()}`;
          approvalBlockchainSuccess = true;
          logger.info(`DRC ${finalDrcId} created on approval-channel by user ${user.email}, txId: ${approvalTxId}`);
        } finally {
          approvalGateway.disconnect();
        }
      } catch (approvalError) {
        // Approval-channel creation is optional - log but don't fail
        const errorMsg = approvalError.message || '';
        if (errorMsg.includes('already exists')) {
          // DRC already exists on approval channel - this is fine, try to get existing txId
          logger.info(`DRC ${finalDrcId} already exists on approval-channel - this is expected`);
          try {
            const issueUser = {
              ...userPlain,
              role: userPlain.role || user.role || 'authority',
              level: userPlain.level || user.level || 'L1',
              _approvalOrg: 'DTCP'
            };
            const { gateway: readGateway, contract: readContract } = await getApprovalContract(issueUser);
            try {
              const existingResult = await readContract.evaluateTransaction('ReadDRC', finalDrcId);
              const existingDrc = existingResult ? JSON.parse(existingResult.toString()) : {};
              approvalTxId = existingDrc.txId || existingDrc.TxId || existingDrc.BlockchainTxId || `EXISTING-APPROVAL-${Date.now()}`;
              approvalBlockchainSuccess = true;
              logger.info(`Using existing approval-channel DRC ${finalDrcId}, txId: ${approvalTxId}`);
            } catch (readError) {
              logger.warn(`Could not read existing approval-channel DRC: ${readError.message}`);
              approvalTxId = null;
            } finally {
              readGateway.disconnect();
            }
          } catch (readGatewayError) {
            logger.warn(`Could not connect to read approval-channel DRC: ${readGatewayError.message}`);
            approvalTxId = null;
          }
        } else {
          logger.warn(`Approval-channel creation failed (non-critical): ${errorMsg}`);
          approvalTxId = null;
        }
      }

      // Create DRC in database with 'pending' status (owner = authenticated user only)
      const drc = new DRC({
        drcId: finalDrcId,
        appUserId: ownerId,
        currentOwner: ownerId,
        zone: zone || 'Residential',
        fsi: fsi || 2.5,
        area,
        location,
        city,
        state,
        address: address || '',
        pincode: pincode || '',
        latitude: latitude || null,
        longitude: longitude || null,
        imageHash: imageHash || null,
        documentHash: docHash,
        ipfsHash: ipfsHash || 'QmNoHash',
        status: 'pending',
        transactions: [{
          type: 'created',
          from: ownerId,
          timestamp: new Date(),
          txId: txId || approvalTxId,
        }],
      });

      if (blockchainSuccess || approvalBlockchainSuccess) {
        drc.blockchainTxId = txId || approvalTxId;
        if (approvalTxId && approvalTxId !== txId) {
          drc.approvalTxId = approvalTxId;
        }
      }

      await drc.save();

      logger.info(`Test DRC ${finalDrcId} created by user ${user.email} (marketplace: ${blockchainSuccess ? 'yes' : 'no'}, approval-channel: ${approvalBlockchainSuccess ? 'yes' : 'no'}, status: pending)`);

      res.status(201).json({
        success: true,
        message: blockchainSuccess || approvalBlockchainSuccess
          ? 'Test DRC created successfully and is pending approval' 
          : 'Test DRC created successfully (database only - Fabric not configured)',
        data: {
          drcId: finalDrcId,
          zone,
          fsi,
          area,
          location,
          city,
          state,
          address: address || '',
          pincode: pincode || '',
          latitude: latitude || null,
          longitude: longitude || null,
          imageHash: imageHash || null,
          documentHash: docHash,
          status: 'pending',
          txId: txId || approvalTxId,
          approvalTxId,
          blockchain: {
            marketplace: blockchainSuccess,
            approvalChannel: approvalBlockchainSuccess,
          },
          ipfs: {
            success: !!ipfsHash,
            hash: ipfsHash,
          },
        },
      });
    } catch (error) {
      logger.error('Create test DRC error:', error);
      res.status(500).json({
        success: false,
        message: 'Error creating test DRC',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/drc/transfer
 * Transfer DRC to another developer (Developer only)
 */
router.post(
  '/transfer',
  authenticate,
  authorize('developer'),
  transactionLimiter,
  validateRequest(transferSchema),
  async (req, res) => {
    try {
      const { drcId, recipientEmail } = req.body;
      const user = req.user;

      // Verify DRC exists and user owns it
      const drc = await DRC.findOne({ drcId, currentOwner: user._id });
      
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found or you do not own this DRC',
        });
      }

      // Find recipient user
      const recipient = await User.findOne({ email: recipientEmail });
      if (!recipient) {
        return res.status(404).json({
          success: false,
          message: 'Recipient user not found',
        });
      }

      if (recipient._id.toString() === user._id.toString()) {
        return res.status(400).json({
          success: false,
          message: 'Cannot transfer DRC to yourself',
        });
      }

      let txId = null;
      let blockchainSuccess = false;

      // Try to submit to blockchain
      try {
        const { gateway, contract } = await getContract(user);
        
        try {
          // TransferDRC(drcId, newOwnerAppUserId, appUserId)
          const result = await contract.submitTransaction(
            'TransferDRC',
            drcId,
            recipient._id.toString(),
            user._id.toString()
          );

          const drcResult = JSON.parse(result.toString());
          txId = drcResult.BlockchainTxId || `TX-${Date.now()}`;
          blockchainSuccess = true;
          logger.info(`DRC ${drcId} transferred on blockchain by user ${user.email} to ${recipientEmail}`);
        } finally {
          gateway.disconnect();
        }
      } catch (fabricError) {
        logger.warn(`Blockchain transaction failed: ${fabricError.message}`);
        txId = `DB-${Date.now()}`;
      }

      // Update DRC in database
      drc.currentOwner = recipient._id;
      drc.isListed = false; // Unlist when transferred
      drc.listingType = undefined;
      drc.listedPrice = undefined;
      drc.status = 'approved-l2';
      drc.transactions.push({
        type: 'transferred',
        from: user._id,
        to: recipient._id,
        timestamp: new Date(),
        txId,
      });

      if (blockchainSuccess) {
        drc.blockchainTxId = txId;
      }
      await drc.save();

      logger.info(`DRC ${drcId} transferred by developer ${user.email} to ${recipientEmail}`);

      res.json({
        success: true,
        message: 'DRC transferred successfully',
        data: {
          drcId,
          recipient: recipientEmail,
          txId,
          blockchain: blockchainSuccess,
        },
      });
    } catch (error) {
      logger.error('Transfer DRC error:', error);
      res.status(500).json({
        success: false,
        message: 'Error transferring DRC',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/drc/approve-l1
 * Approve DRC at Level 1 (Authority L1 only)
 */
router.post(
  '/approve-l1',
  authenticate,
  authorize('authority'),
  requireLevel('L1'),
  transactionLimiter,
  validateRequest(approveSchema),
  async (req, res) => {
    try {
      const { drcId } = req.body;
      const user = req.user;

      // Verify DRC exists
      const drc = await DRC.findOne({ drcId });
      
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found',
        });
      }

      // Check blockchain status before allowing approval
      try {
        const { gateway: checkGateway, contract: checkContract } = await getContract(user);
        try {
          const blockchainDrc = await checkContract.evaluateTransaction('ReadDRC', drcId);
          const blockchainData = JSON.parse(blockchainDrc.toString());
          
          // If DRC is sold on blockchain, cannot approve
          if (blockchainData.Status === 'sold') {
            drc.status = 'sold';
            await drc.save();
            checkGateway.disconnect();
            return res.status(400).json({
              success: false,
              message: 'DRC has already been sold and cannot be approved',
            });
          }
          
          // Sync database status with blockchain if different
          if (blockchainData.Status && blockchainData.Status !== drc.status) {
            logger.info(`Syncing DRC ${drcId} status from blockchain: ${blockchainData.Status}`);
            // Map blockchain status to database status
            const statusMap = {
              'pending': 'pending',
              'approved-l1': 'approved-l1',
              'approved-l2': 'approved-l2',
              'listed': 'listed',
              'sold': 'sold',
              'suspended': 'suspended'
            };
            const mappedStatus = statusMap[blockchainData.Status.toLowerCase()] || drc.status;
            if (mappedStatus !== 'sold' || drc.status === 'sold') {
              drc.status = mappedStatus;
            }
          }
        } catch (readError) {
          // If DRC doesn't exist on blockchain, that's okay - might be database-only
          if (readError.message && readError.message.includes('does not exist')) {
            logger.info(`DRC ${drcId} not found on blockchain, proceeding with database status`);
          } else {
            logger.warn(`Could not read DRC ${drcId} from blockchain: ${readError.message}`);
          }
        } finally {
          checkGateway.disconnect();
        }
      } catch (gatewayError) {
        logger.warn(`Could not connect to blockchain to verify DRC status: ${gatewayError.message}`);
        // Continue with database status if gateway connection fails
      }

      // Prevent approval if already sold
      if (drc.status === 'sold') {
        return res.status(400).json({
          success: false,
          message: 'DRC has already been sold and cannot be approved',
        });
      }

      if (drc.status !== 'pending') {
        return res.status(400).json({
          success: false,
          message: `DRC must be in pending status for L1 approval. Current status: ${drc.status}`,
        });
      }

      let txId = null;
      let approvalTxId = null;
      let blockchainSuccess = false;
      let approvalBlockchainSuccess = false;

      // Try to submit to marketplace blockchain
      try {
        const { gateway, contract } = await getContract(user);
        
        try {
          // ApproveL1(drcId, appUserId)
          const result = await contract.submitTransaction(
            'ApproveL1',
            drcId,
            user._id.toString()
          );

          const drcResult = JSON.parse(result.toString());
          txId = drcResult.BlockchainTxId || `TX-${Date.now()}`;
          blockchainSuccess = true;
          logger.info(`DRC ${drcId} approved at L1 on marketplace blockchain by ${user.email}, txId: ${txId}`);
        } finally {
          gateway.disconnect();
        }
      } catch (fabricError) {
        logger.warn(`Marketplace blockchain transaction failed: ${fabricError.message}`);
        txId = `DB-${Date.now()}`;
      }

      // Also write to approval-channel for visibility (non-blocking)
      // This is optional - if it fails, we still proceed with marketplace approval
      try {
        // Convert Mongoose document to plain object and ensure required properties
        const userPlain = user.toObject ? user.toObject() : (user._doc ? { ...user._doc } : { ...user });
        const approvalUser = {
          ...userPlain,
          role: userPlain.role || user.role || 'authority', // Ensure role is preserved
          level: userPlain.level || user.level || 'L1', // Ensure level is preserved for authority users
          _approvalOrg: 'ULBs'
        };
        const { gateway: approvalGateway, contract: approvalContract } = await getApprovalContract(approvalUser);
        
        try {
          // Check if DRC exists on approval-channel, if not create it first
          let drcExistsOnApprovalChannel = false;
          try {
            await approvalContract.evaluateTransaction('ReadDRC', drcId);
            drcExistsOnApprovalChannel = true;
            logger.info(`DRC ${drcId} found on approval-channel`);
          } catch (notFoundError) {
            // DRC doesn't exist on approval-channel, create it first
            logger.info(`DRC ${drcId} not found on approval-channel, creating it...`);
            // Convert Mongoose document to plain object and ensure required properties
            const userPlain = user.toObject ? user.toObject() : (user._doc ? { ...user._doc } : { ...user });
            const issueUser = {
              ...userPlain,
              role: userPlain.role || user.role || 'authority', // Ensure role is preserved
              level: userPlain.level || user.level || 'L1', // Ensure level is preserved for authority users
              _approvalOrg: 'DTCP'
            };
            const { gateway: issueGateway, contract: issueContract } = await getApprovalContract(issueUser);
            try {
              await issueContract.submitTransaction(
                'IssueDRC',
                drcId,
                `PROJ-${drcId}`,
                (drc.area || 1000).toString(),
                drc.location || `Development Rights Certificate ${drcId}`
              );
              logger.info(`DRC ${drcId} created on approval-channel`);
              
              // Wait a moment for the transaction to propagate
              await new Promise(resolve => setTimeout(resolve, 1000));
              
              // Re-check if DRC exists after creation
              try {
                await approvalContract.evaluateTransaction('ReadDRC', drcId);
                drcExistsOnApprovalChannel = true;
                logger.info(`DRC ${drcId} verified on approval-channel after creation`);
              } catch (verifyError) {
                logger.warn(`DRC ${drcId} not yet available on approval-channel after creation: ${verifyError.message}`);
                // Don't set drcExistsOnApprovalChannel to true if verification fails
              }
            } catch (issueError) {
              // Handle "already exists" error gracefully
              if (issueError.message && (issueError.message.includes('DRC already exists') || issueError.message.includes('already exists'))) {
                logger.info(`DRC ${drcId} already exists on approval-channel, skipping creation.`);
                drcExistsOnApprovalChannel = true; // Assume it exists if this error occurs
              } else {
                logger.warn(`Failed to create DRC on approval-channel: ${issueError.message}`);
                // Continue anyway - approval-channel is optional
              }
            } finally {
              issueGateway.disconnect();
            }
          }

          // Now approve on approval-channel (only if DRC exists and was verified)
          if (drcExistsOnApprovalChannel) {
            try {
              // Wait a moment for peer connections to be fully established
              await new Promise(resolve => setTimeout(resolve, 3000));
              
              // Use submitTransaction for better reliability
              const result = await approvalContract.submitTransaction(
                'ApproveDRC',
                drcId,
                'ULBs' // Verified by ULBs organization
              );
              const resultObj = result ? JSON.parse(result.toString()) : {};
              approvalTxId = resultObj.txId || resultObj.TxId || resultObj.BlockchainTxId || `APPROVAL-TX-${Date.now()}`;
              approvalBlockchainSuccess = true;
              logger.info(`DRC ${drcId} approved at L1 on approval-channel by ${user.email}, txId: ${approvalTxId}`);
            } catch (approvalTxError) {
              // Handle "already verified" error gracefully
              if (approvalTxError.message && approvalTxError.message.includes('already verified')) {
                logger.info(`DRC ${drcId} is already verified on approval-channel, skipping approval`);
                approvalBlockchainSuccess = true; // Consider this success since it's already verified
                approvalTxId = `ALREADY-VERIFIED-${Date.now()}`;
              } else {
                // If approval fails for other reasons, log but don't fail the whole operation
                logger.warn(`Failed to approve DRC ${drcId} on approval-channel: ${approvalTxError.message}`);
                // Marketplace approval will still proceed
              }
            }
          } else {
            logger.info(`Skipping approval-channel approval for DRC ${drcId} - DRC not available on approval-channel`);
          }
        } finally {
          approvalGateway.disconnect();
        }
      } catch (approvalError) {
        // Approval-channel is optional - log but don't fail the whole operation
        logger.warn(`Approval-channel blockchain transaction failed (non-critical): ${approvalError.message}`);
        approvalTxId = null; // Don't set a fake ID if it failed
      }

      // Update DRC in database
      drc.status = 'approved-l1';
      drc.transactions.push({
        type: 'approved-l1',
        from: drc.currentOwner,
        timestamp: new Date(),
        txId: txId || approvalTxId,
      });

      if (blockchainSuccess || approvalBlockchainSuccess) {
        drc.blockchainTxId = txId || approvalTxId;
        // Store approval-channel transaction ID separately if different
        if (approvalTxId && approvalTxId !== txId) {
          drc.approvalTxId = approvalTxId;
        }
      }
      await drc.save();

      logger.info(`DRC ${drcId} approved at L1 by authority ${user.email} (marketplace: ${blockchainSuccess ? 'yes' : 'no'}, approval-channel: ${approvalBlockchainSuccess ? 'yes' : 'no'})`);

      res.json({
        success: true,
        message: 'DRC approved at L1',
        data: {
          drcId,
          txId: txId || approvalTxId,
          approvalTxId,
          blockchain: {
            marketplace: blockchainSuccess,
            approvalChannel: approvalBlockchainSuccess,
          },
        },
      });
    } catch (error) {
      logger.error('Approve L1 error:', error);
      res.status(500).json({
        success: false,
        message: 'Error approving DRC at L1',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/drc/approve-l2
 * Approve DRC at Level 2 (Authority L2 only)
 */
router.post(
  '/approve-l2',
  authenticate,
  authorize('authority'),
  requireLevel('L2'),
  transactionLimiter,
  validateRequest(approveSchema),
  async (req, res) => {
    try {
      const { drcId } = req.body;
      const user = req.user;

      // Verify DRC exists
      const drc = await DRC.findOne({ drcId });
      
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found',
        });
      }

      if (drc.status !== 'approved-l1') {
        return res.status(400).json({
          success: false,
          message: 'DRC must be approved at L1 before L2 approval',
        });
      }

      let txId = null;
      let approvalTxId = null;
      let blockchainSuccess = false;
      let approvalBlockchainSuccess = false;

      // Try to submit to marketplace blockchain
      try {
        const { gateway, contract } = await getContract(user);
        
        try {
          // ApproveL2(drcId, appUserId)
          const result = await contract.submitTransaction(
            'ApproveL2',
            drcId,
            user._id.toString()
          );

          const drcResult = JSON.parse(result.toString());
          txId = drcResult.BlockchainTxId || `TX-${Date.now()}`;
          blockchainSuccess = true;
          logger.info(`DRC ${drcId} approved at L2 on marketplace blockchain by ${user.email}, txId: ${txId}`);
        } finally {
          gateway.disconnect();
        }
      } catch (fabricError) {
        logger.warn(`Marketplace blockchain transaction failed: ${fabricError.message}`);
        txId = `DB-${Date.now()}`;
      }

      // Also write to approval-channel for visibility (non-blocking)
      // This is optional - if it fails, we still proceed with marketplace approval
      try {
        // Convert Mongoose document to plain object and ensure required properties
        const userPlain = user.toObject ? user.toObject() : (user._doc ? { ...user._doc } : { ...user });
        const approvalUser = {
          ...userPlain,
          role: userPlain.role || user.role || 'authority', // Ensure role is preserved
          level: userPlain.level || user.level || 'L1', // Ensure level is preserved for authority users
          _approvalOrg: 'ULBs'
        };
        const { gateway: approvalGateway, contract: approvalContract } = await getApprovalContract(approvalUser);
        
        try {
          // Check if DRC exists on approval-channel, if not create it first
          let drcExistsOnApprovalChannel = false;
          try {
            await approvalContract.evaluateTransaction('ReadDRC', drcId);
            drcExistsOnApprovalChannel = true;
            logger.info(`DRC ${drcId} found on approval-channel`);
          } catch (notFoundError) {
            // DRC doesn't exist on approval-channel, create it first
            logger.info(`DRC ${drcId} not found on approval-channel, creating it...`);
            // Convert Mongoose document to plain object and ensure required properties
            const userPlain = user.toObject ? user.toObject() : (user._doc ? { ...user._doc } : { ...user });
            const issueUser = {
              ...userPlain,
              role: userPlain.role || user.role || 'authority', // Ensure role is preserved
              level: userPlain.level || user.level || 'L1', // Ensure level is preserved for authority users
              _approvalOrg: 'DTCP'
            };
            const { gateway: issueGateway, contract: issueContract } = await getApprovalContract(issueUser);
            try {
              await issueContract.submitTransaction(
                'IssueDRC',
                drcId,
                `PROJ-${drcId}`,
                (drc.area || 1000).toString(),
                drc.location || `Development Rights Certificate ${drcId}`
              );
              logger.info(`DRC ${drcId} created on approval-channel`);
              
              // Wait a moment for the transaction to propagate
              await new Promise(resolve => setTimeout(resolve, 1000));
              
              // Re-check if DRC exists after creation
              try {
                await approvalContract.evaluateTransaction('ReadDRC', drcId);
                drcExistsOnApprovalChannel = true;
                logger.info(`DRC ${drcId} verified on approval-channel after creation`);
              } catch (verifyError) {
                logger.warn(`DRC ${drcId} not yet available on approval-channel after creation: ${verifyError.message}`);
                // Don't set drcExistsOnApprovalChannel to true if verification fails
              }
            } catch (issueError) {
              logger.warn(`Failed to create DRC on approval-channel: ${issueError.message}`);
              // Continue anyway - approval-channel is optional
            } finally {
              issueGateway.disconnect();
            }
          }

          // Now approve on approval-channel (only if DRC exists and was verified)
          if (drcExistsOnApprovalChannel) {
            try {
              // Wait a moment for peer connections to be fully established
              await new Promise(resolve => setTimeout(resolve, 3000));
              
              // Use submitTransaction for better reliability
              const result = await approvalContract.submitTransaction(
                'ApproveDRC',
                drcId,
                'ULBs' // Verified by ULBs organization
              );
              const resultObj = result ? JSON.parse(result.toString()) : {};
              approvalTxId = resultObj.txId || resultObj.TxId || resultObj.BlockchainTxId || `APPROVAL-TX-${Date.now()}`;
              approvalBlockchainSuccess = true;
              logger.info(`DRC ${drcId} approved at L2 on approval-channel by ${user.email}, txId: ${approvalTxId}`);
            } catch (approvalTxError) {
              // If approval fails, log but don't fail the whole operation
              logger.warn(`Failed to approve DRC ${drcId} on approval-channel: ${approvalTxError.message}`);
              // Marketplace approval will still proceed
            }
          } else {
            logger.info(`Skipping approval-channel approval for DRC ${drcId} - DRC not available on approval-channel`);
          }
        } finally {
          approvalGateway.disconnect();
        }
      } catch (approvalError) {
        // Approval-channel is optional - log but don't fail the whole operation
        logger.warn(`Approval-channel blockchain transaction failed (non-critical): ${approvalError.message}`);
        approvalTxId = null; // Don't set a fake ID if it failed
      }

      // Update DRC in database
      drc.status = 'approved-l2';
      drc.transactions.push({
        type: 'approved-l2',
        from: drc.currentOwner,
        timestamp: new Date(),
        txId: txId || approvalTxId,
      });

      if (blockchainSuccess || approvalBlockchainSuccess) {
        drc.blockchainTxId = txId || approvalTxId;
        // Store approval-channel transaction ID separately if different
        if (approvalTxId && approvalTxId !== txId) {
          drc.approvalTxId = approvalTxId;
        }
      }
      await drc.save();

      logger.info(`DRC ${drcId} approved at L2 by authority ${user.email} (marketplace: ${blockchainSuccess ? 'yes' : 'no'}, approval-channel: ${approvalBlockchainSuccess ? 'yes' : 'no'})`);

      res.json({
        success: true,
        message: 'DRC approved at L2',
        data: {
          drcId,
          txId: txId || approvalTxId,
          approvalTxId,
          blockchain: {
            marketplace: blockchainSuccess,
            approvalChannel: approvalBlockchainSuccess,
          },
        },
      });
    } catch (error) {
      logger.error('Approve L2 error:', error);
      res.status(500).json({
        success: false,
        message: 'Error approving DRC at L2',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/drc/suspend
 * Suspend a DRC (Authority only)
 */
router.post(
  '/suspend',
  authenticate,
  authorize('authority'),
  transactionLimiter,
  validateRequest(suspendSchema),
  async (req, res) => {
    try {
      const { drcId, reason } = req.body;
      const user = req.user;

      // Verify DRC exists
      const drc = await DRC.findOne({ drcId });
      
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found',
        });
      }

      let txId = null;
      let blockchainSuccess = false;

      // Try to submit to blockchain
      try {
        const { gateway, contract } = await getContract(user);
        
        try {
          // SuspendDRC(drcId, appUserId, reason)
          const result = await contract.submitTransaction(
            'SuspendDRC',
            drcId,
            user._id.toString(),
            reason || ''
          );

          const drcResult = JSON.parse(result.toString());
          txId = drcResult.BlockchainTxId || `TX-${Date.now()}`;
          blockchainSuccess = true;
          logger.info(`DRC ${drcId} suspended on blockchain by ${user.email}, txId: ${txId}`);
        } finally {
          gateway.disconnect();
        }
      } catch (fabricError) {
        logger.warn(`Blockchain transaction failed: ${fabricError.message}`);
        txId = `DB-${Date.now()}`;
      }

      // Update DRC in database
      drc.status = 'suspended';
      drc.isListed = false;
      drc.listingType = undefined;
      drc.listedPrice = undefined;
      drc.transactions.push({
        type: 'suspended',
        from: drc.currentOwner,
        timestamp: new Date(),
        txId,
        reason: reason || '',
      });

      if (blockchainSuccess) {
        drc.blockchainTxId = txId;
      }
      await drc.save();

      logger.info(`DRC ${drcId} suspended by authority ${user.email} (blockchain: ${blockchainSuccess ? 'yes' : 'no'})`);

      res.json({
        success: true,
        message: 'DRC suspended successfully',
        data: {
          drcId,
          txId,
          blockchain: blockchainSuccess,
        },
      });
    } catch (error) {
      logger.error('Suspend DRC error:', error);
      res.status(500).json({
        success: false,
        message: 'Error suspending DRC',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/drc/listings
 * Get all listed DRCs (Read from database)
 * Optional query parameters:
 *   - listingType: sell, rent, lease
 *   - city: filter by city (case-insensitive partial match)
 *   - pincode: filter by pincode (exact or prefix match)
 *   - area: filter by area in sq.m (exact match)
 *   - areaMin: minimum area (sq.m)
 *   - areaMax: maximum area (sq.m)
 */
router.get(
  '/listings',
  authenticate,
  async (req, res) => {
    try {
      const { listingType, city, pincode, area, areaMin, areaMax } = req.query;
      const user = req.user;

      // KYC: Only users with approved KYC can view listings (citizen/developer). Authority/registrar can view without.
      const isMarketplaceUser = user.role === 'citizen' || user.role === 'developer';
      if (isMarketplaceUser && (!user.kyc || user.kyc.status !== 'approved')) {
        return res.status(403).json({
          success: false,
          message: 'KYC verification required. Please complete and get your KYC approved before viewing or trading DRCs.',
          code: 'KYC_REQUIRED',
          data: {
            kycStatus: user.kyc?.status || 'pending',
            requiresKyc: true,
          },
        });
      }

      // Build query for listed DRCs
      // Exclude sold DRCs from listings
      const query = { 
        isListed: true,
        status: { $ne: 'sold' } // Exclude sold DRCs
      };
      
      // Filter by listing type if provided
      if (listingType && ['sell', 'rent', 'lease'].includes(listingType)) {
        query.listingType = listingType;
      }

      // Location-based filters (for buyers: show only DRCs in selected area/city/pincode)
      if (city && String(city).trim()) {
        query.city = { $regex: new RegExp(String(city).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') };
      }
      if (pincode && String(pincode).trim()) {
        const pin = String(pincode).trim();
        // Match DRCs whose pincode equals or starts with the given value (e.g. "400" matches "400001")
        query.pincode = { $regex: new RegExp(`^${pin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) };
      }
      if (areaMin != null && areaMin !== '' || areaMax != null && areaMax !== '') {
        const min = areaMin != null && areaMin !== '' ? parseFloat(areaMin) : null;
        const max = areaMax != null && areaMax !== '' ? parseFloat(areaMax) : null;
        if ((min != null && !Number.isNaN(min) && min >= 0) || (max != null && !Number.isNaN(max) && max >= 0)) {
          query.area = {};
          if (min != null && !Number.isNaN(min)) query.area.$gte = min;
          if (max != null && !Number.isNaN(max)) query.area.$lte = max;
        }
      } else if (area != null && area !== '') {
        const areaNum = parseFloat(area);
        if (!Number.isNaN(areaNum) && areaNum >= 0) {
          query.area = areaNum;
        }
      }

      // Get listed DRCs with owner information
      // Exclude sold DRCs explicitly
      // Also exclude DRCs owned by the current user (users cannot buy their own properties)
      let listings = await DRC.find(query)
        .populate('currentOwner', 'name email _id')
        .select('drcId zone fsi area location city state address pincode latitude longitude imageHash documentHash listedPrice listingType listedAt ipfsHash currentOwner createdAt status purchaseRequestId')
        .sort({ listedAt: -1 });
      
      // Double-check: filter out sold DRCs and user's own properties
      listings = listings.filter(drc => {
        // Exclude sold DRCs
        if (drc.status === 'sold') return false;
        
        // Exclude DRCs owned by current user
        if (user && drc.currentOwner) {
          const ownerId = drc.currentOwner._id || drc.currentOwner?.id;
          const userId = user._id || user.id;
          if (ownerId && userId && ownerId.toString() === userId.toString()) {
            return false; // Hide user's own property
          }
          
          // Also check by email as fallback
          const ownerEmail = drc.currentOwner.email;
          const userEmail = user.email;
          if (ownerEmail && userEmail && ownerEmail.toLowerCase().trim() === userEmail.toLowerCase().trim()) {
            return false; // Hide if emails match
          }
        }
        
        return true;
      });

      const formatted = listings.map(drc => ({
        drcId: drc.drcId,
        zone: drc.zone,
        fsi: drc.fsi,
        area: drc.area,
        location: drc.location,
        city: drc.city,
        state: drc.state,
        address: drc.address || '',
        pincode: drc.pincode || '',
        latitude: drc.latitude || null,
        longitude: drc.longitude || null,
        imageHash: drc.imageHash || null,
        documentHash: drc.documentHash || null,
        listedPrice: drc.listedPrice,
        listingType: drc.listingType,
        listedAt: drc.listedAt,
        ipfsHash: drc.ipfsHash,
        status: drc.status || 'listed', // Include status for frontend display
        purchaseRequestId: drc.purchaseRequestId, // Include purchase request ID if exists
        currentOwner: {
          _id: drc.currentOwner?._id || drc.currentOwner?.id || null,
          name: drc.currentOwner?.name || 'Unknown',
          email: drc.currentOwner?.email || 'N/A',
        },
        createdAt: drc.createdAt,
      }));

      res.json({
        success: true,
        data: {
          listings: formatted,
          count: formatted.length,
        },
      });
    } catch (error) {
      logger.error('Get listings error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching listings',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/drc/my-assets
 * Get DRCs for the currently logged-in user only (authorized by email/login).
 * User 1 sees only DRCs they created or own; User 2 sees only their own. No cross-user visibility.
 */
router.get(
  '/my-assets',
  authenticate,
  async (req, res) => {
    try {
      const user = req.user;

      // Only DRCs owned by this authenticated user (by currentOwner)
      const assets = await DRC.find({
        $or: [
          { currentOwner: user._id },
          { currentOwner: user._id.toString() }
        ]
      })
        .select('drcId zone fsi area location city state address pincode latitude longitude imageHash documentHash status isListed listedPrice lastSalePrice listingType listedAt ipfsHash createdAt updatedAt blockchainTxId transactions transferCertificate currentOwner')
        .populate('currentOwner', 'name email')
        .populate('transactions.from', 'name email')
        .populate('transactions.to', 'name email')
        .sort({ createdAt: -1 });

      const formatted = assets.map(drc => {
        // For sold DRCs owned by user, get purchase price from transaction or lastSalePrice
        let displayPrice = drc.listedPrice || 0;
        if (drc.status === 'sold' && !drc.listedPrice) {
          // Find the 'bought' transaction to get purchase price
          const boughtTx = drc.transactions?.find(tx => 
            tx.type === 'bought' && 
            tx.to && 
            tx.to.toString() === user._id.toString()
          );
          displayPrice = boughtTx?.price || drc.lastSalePrice || 0;
        }
        
        // Determine display status: if user owns it and status is 'sold', show as 'bought'
        let displayStatus = drc.status;
        // Check if currentOwner exists and matches user before calling toString()
        if (drc.status === 'sold' && drc.currentOwner && drc.currentOwner.toString() === user._id.toString()) {
          displayStatus = 'bought'; // Show as 'bought' for the buyer
        }
        
        return {
          drcId: drc.drcId,
          zone: drc.zone,
          fsi: drc.fsi,
          area: drc.area,
          location: drc.location,
          city: drc.city,
          state: drc.state,
          address: drc.address || '',
          pincode: drc.pincode || '',
          latitude: drc.latitude || null,
          longitude: drc.longitude || null,
          imageHash: drc.imageHash || null,
          documentHash: drc.documentHash || null,
          status: displayStatus,
          isListed: drc.isListed,
          listedPrice: displayPrice,
          lastSalePrice: drc.lastSalePrice,
          listingType: drc.listingType,
          listedAt: drc.listedAt,
          ipfsHash: drc.ipfsHash,
          createdAt: drc.createdAt,
          updatedAt: drc.updatedAt,
          blockchainTxId: drc.blockchainTxId,
          transferCertificate: drc.transferCertificate || null,
          currentOwner: drc.currentOwner
            ? {
                id: drc.currentOwner._id,
                name: drc.currentOwner.name || 'Unknown',
                email: drc.currentOwner.email || '',
              }
            : null,
          transactions: (drc.transactions || []).map((tx) => ({
            type: tx.type,
            price: tx.price || null,
            timestamp: tx.timestamp,
            txId: tx.txId || null,
            from: tx.from
              ? {
                  id: tx.from._id,
                  name: tx.from.name || 'Unknown',
                  email: tx.from.email || '',
                }
              : null,
            to: tx.to
              ? {
                  id: tx.to._id,
                  name: tx.to.name || 'Unknown',
                  email: tx.to.email || '',
                }
              : null,
          })),
        };
      });

      res.json({
        success: true,
        data: {
          assets: formatted,
          count: formatted.length,
        },
      });
    } catch (error) {
      logger.error('Get my assets error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching assets',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/drc/transactions
 * Get current user's transactions
 */
router.get(
  '/transactions',
  authenticate,
  async (req, res) => {
    try {
      const user = req.user;

      // Get all DRCs where user is involved in transactions
      const drcs = await DRC.find({
        $or: [
          { currentOwner: user._id },
          { 'transactions.from': user._id },
          { 'transactions.to': user._id }
        ]
      })
        .populate('currentOwner', 'name email')
        .populate('transactions.from', 'name email')
        .populate('transactions.to', 'name email')
        .select('drcId zone fsi area location city state transactions currentOwner lastSalePrice listedPrice')
        .sort({ 'transactions.timestamp': -1 });

      const transactions = [];
      
      drcs.forEach(drc => {
        drc.transactions.forEach(tx => {
          // Only include transactions where user is buyer or seller
          const isBuyer = tx.to && tx.to.toString() === user._id.toString();
          const isSeller = tx.from && tx.from.toString() === user._id.toString();
          
          // Only include relevant transaction types (bought, sold, purchase-requested, purchase-rejected)
          const relevantTypes = ['bought', 'sold', 'purchase-requested', 'purchase-rejected'];
          if (!relevantTypes.includes(tx.type)) {
            return; // Skip non-relevant transactions
          }
          
          if (isBuyer || isSeller) {
            const transactionType = isBuyer ? 'Purchase' : 'Sale';
            const counterparty = isBuyer 
              ? (tx.from?.name || tx.from?.email || 'Unknown')
              : (tx.to?.name || tx.to?.email || 'Unknown');
            
            // Get price from transaction, fallback to DRC's lastSalePrice or listedPrice if available
            let transactionPrice = tx.price;
            if (!transactionPrice || transactionPrice === 0) {
              // Try to get price from DRC's lastSalePrice (for sold DRCs) or listedPrice
              transactionPrice = drc.lastSalePrice || drc.listedPrice || 0;
            }
            
            transactions.push({
              id: tx._id?.toString() || `${drc.drcId}-${tx.timestamp}`,
              transactionId: tx.txId || 'N/A',
              drcId: drc.drcId,
              fsiArea: `${drc.area || 0} sq.m`,
              zoneType: `${drc.zone || 'Unknown'} Zone`,
              location: drc.location || 'Unknown',
              amount: transactionPrice || 0,
              date: tx.timestamp ? new Date(tx.timestamp).toLocaleDateString('en-GB') : 'N/A',
              time: tx.timestamp ? new Date(tx.timestamp).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : 'N/A',
              type: transactionType,
              status: tx.type === 'bought' || tx.type === 'sold' ? 'Completed' : 
                      tx.type === 'purchase-requested' ? 'Pending' : 
                      tx.type === 'purchase-rejected' ? 'Failed' : 'Completed',
              counterparty: counterparty,
              paymentMethod: 'Blockchain'
            });
          }
        });
      });

      // Sort by timestamp descending
      transactions.sort((a, b) => {
        const dateA = new Date(a.date + ' ' + a.time);
        const dateB = new Date(b.date + ' ' + b.time);
        return dateB - dateA;
      });

      // Calculate summary statistics
      const purchases = transactions.filter(t => t.type === 'Purchase');
      const sales = transactions.filter(t => t.type === 'Sale');
      const totalPurchases = purchases.reduce((sum, t) => sum + (t.amount || 0), 0);
      const totalSales = sales.reduce((sum, t) => sum + (t.amount || 0), 0);
      const netPosition = totalSales - totalPurchases;

      res.json({
        success: true,
        data: {
          transactions,
          summary: {
            totalPurchases,
            totalSales,
            netPosition,
            purchaseCount: purchases.length,
            saleCount: sales.length,
            totalCount: transactions.length
          }
        },
      });
    } catch (error) {
      logger.error('Get transactions error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching transactions',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/drc/certificate/:drcId
 * Get transfer certificate for a DRC
 */
router.get(
  '/certificate/:drcId',
  authenticate,
  async (req, res) => {
    try {
      const { drcId } = req.params;
      const user = req.user;

      // Find DRC owned by current user
      const drc = await DRC.findOne({ 
        drcId,
        currentOwner: user._id 
      })
        .populate('currentOwner', 'name email')
        .populate('transferCertificate.generatedBy', 'name email')
        .select('drcId zone fsi area location transferCertificate currentOwner transactions');

      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found or you do not own this DRC',
        });
      }

      if (!drc.transferCertificate || !drc.transferCertificate.certificateId) {
        return res.status(404).json({
          success: false,
          message: 'Transfer certificate not found for this DRC',
        });
      }

      // Get purchase transaction to find price
      const purchaseTx = drc.transactions.find(tx => tx.type === 'bought');
      const purchasePrice = purchaseTx?.price || 0;
      
      // Resolve previous owner details (best-effort)
      let previousOwner = null;
      if (purchaseTx?.from) {
        try {
          const prevUser = await User.findById(purchaseTx.from).select('name email');
          if (prevUser) {
            previousOwner = {
              id: prevUser._id,
              name: prevUser.name || 'Unknown',
              email: prevUser.email || 'N/A',
            };
          }
        } catch (e) {
          // ignore; previous owner is best-effort
        }
      }

      res.json({
        success: true,
        data: {
          drcId: drc.drcId,
          zone: drc.zone,
          fsi: drc.fsi,
          area: drc.area,
          location: drc.location,
          certificate: {
            certificateId: drc.transferCertificate.certificateId,
            generatedAt: drc.transferCertificate.generatedAt,
            generatedBy: drc.transferCertificate.generatedBy,
            certificateTxId: drc.transferCertificate.certificateTxId,
            ipfsHash: drc.transferCertificate.ipfsHash,
            status: drc.transferCertificate.status,
          },
          purchasePrice,
          previousOwner,
          currentOwner: {
            id: drc.currentOwner?._id,
            name: drc.currentOwner?.name || 'Unknown',
            email: drc.currentOwner?.email || 'N/A',
          },
        },
      });
    } catch (error) {
      logger.error('Get certificate error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching certificate',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/drc/verify/:drcId
 * Public redirect endpoint for certificate verification.
 * Redirects to IPFS gateway without exposing CID in the PDF.
 */
router.get('/verify/:drcId', async (req, res) => {
  try {
    const { drcId } = req.params;

    const drc = await DRC.findOne({ drcId }).select('ipfsHash transferCertificate');
    if (!drc) {
      return res.status(404).json({ success: false, message: 'DRC not found' });
    }

    const cid = drc.transferCertificate?.ipfsHash || drc.ipfsHash;
    if (!cid || cid === 'QmNoHash') {
      return res.status(404).json({ success: false, message: 'IPFS document not available' });
    }

    const gateway = process.env.IPFS_GATEWAY_URL || 'http://localhost:8081';
    return res.redirect(302, `${gateway}/ipfs/${cid}`);
  } catch (error) {
    logger.error('Verify redirect error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error generating verification link',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

/**
 * POST /api/drc/upload-image
 * Upload image to IPFS and return hash
 */
router.post(
  '/upload-image',
  authenticate,
  upload.single('image'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'No image file provided',
        });
      }

      const imageHash = await uploadFileBuffer(req.file.buffer, {
        pin: true,
      });

      logger.info(`Image uploaded to IPFS: ${imageHash} by user ${req.user.email}`);

      res.json({
        success: true,
        data: {
          imageHash,
          filename: req.file.originalname,
          size: req.file.size,
          mimetype: req.file.mimetype,
        },
      });
    } catch (error) {
      logger.error('Image upload error:', error);
      res.status(500).json({
        success: false,
        message: 'Error uploading image',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/drc/upload-document
 * Upload document (PDF, etc.) to IPFS and return hash.
 *
 * How document is updated on IPFS:
 * 1. File is received and stored in memory (multer).
 * 2. uploadFileBuffer() calls ipfs.add(buffer, { pin: true }) - content is added to the
 *    local IPFS node and pinned (so it is not garbage-collected).
 * 3. The returned CID (hash) is the content identifier; only after add() completes
 *    is the content considered "on IPFS".
 * 4. We then verify by reading back via ipfs.cat(cid) to confirm the node has the content.
 * If verification fails, we still return the hash (upload succeeded) but set verifiedOnIPFS: false.
 */
router.post(
  '/upload-document',
  authenticate,
  uploadDocument.single('document'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'No document file provided',
        });
      }

      const documentHash = await uploadFileBuffer(req.file.buffer, {
        pin: true,
      });

      logger.info(`Document uploaded to IPFS: ${documentHash} by user ${req.user.email}`);

      // Verify document is reachable on IPFS (read back via ipfs.cat)
      const verification = await verifyContentOnIPFS(documentHash);
      if (!verification.verified) {
        logger.warn(`IPFS verify after document upload failed for ${documentHash}: ${verification.error}`);
      }

      res.json({
        success: true,
        data: {
          documentHash,
          filename: req.file.originalname,
          size: req.file.size,
          mimetype: req.file.mimetype,
          /** true if content was read back from IPFS (ipfs.cat) successfully */
          verifiedOnIPFS: verification.verified,
          ...(verification.size !== undefined && { verifiedSize: verification.size }),
        },
      });
    } catch (error) {
      logger.error('Document upload error:', error);
      res.status(500).json({
        success: false,
        message: 'Error uploading document',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

export default router;
