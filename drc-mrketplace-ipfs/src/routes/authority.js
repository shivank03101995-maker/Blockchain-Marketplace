import express from 'express';
import { authenticate, authorize, requireLevel } from '../middleware/auth.js';
import DRC from '../models/DRC.js';
import User from '../models/User.js';
import { getApprovalContract } from '../utils/approvalChaincode.js';
import logger from '../utils/logger.js';

const router = express.Router();

function normalizeDrcId(value) {
  if (!value) return '';
  const s = String(value).trim().toUpperCase();
  const m = s.match(/^DRC-(\d+)$/);
  if (m) return `DRC-${String(parseInt(m[1], 10))}`;
  return s;
}

function buildDrcDocumentMarkdown({ drc, requestType, buyer, seller, purchaseRequestId }) {
  const drcId = drc?.drcId || 'N/A';
  const zone = drc?.zone || 'N/A';
  const fsi = (drc?.fsi ?? 'N/A');
  const area = (drc?.area ?? 'N/A');
  const location = drc?.location || 'N/A';
  const city = drc?.city || '';
  const state = drc?.state || '';
  const cityState = [city, state].filter(Boolean).join(', ') || 'N/A';

  const status = drc?.status || 'N/A';
  const ipfsHash = drc?.ipfsHash || 'N/A';

  const isListed = !!drc?.isListed;
  const listingType = drc?.listingType || (isListed ? 'N/A' : '');
  const listedPrice = (drc?.listedPrice ?? '');
  const listingDuration = (drc?.listingDuration ?? '');
  const listedAt = drc?.listedAt ? new Date(drc.listedAt).toISOString() : '';

  const ownerName = seller?.name || drc?.currentOwner?.name || 'Unknown';
  const ownerEmail = seller?.email || drc?.currentOwner?.email || 'Unknown';
  const buyerName = buyer?.name || buyer?.email || 'N/A';
  const buyerEmail = buyer?.email || 'N/A';

  const lines = [];
  lines.push(`# DRC ${requestType === 'purchase' ? 'Purchase' : requestType === 'listing' ? 'Listing' : 'Issuance'} Document`);
  lines.push(``);
  lines.push(`## Identification`);
  lines.push(`- **DRC ID**: ${drcId}`);
  lines.push(`- **Request Type**: ${requestType || 'N/A'}`);
  if (purchaseRequestId) lines.push(`- **Purchase Request ID**: ${purchaseRequestId}`);
  lines.push(`- **Status (DB)**: ${status}`);
  lines.push(``);
  lines.push(`## Land / DRC Details`);
  lines.push(`- **Zone**: ${zone}`);
  lines.push(`- **FSI**: ${fsi}`);
  lines.push(`- **Area**: ${area}`);
  lines.push(`- **Location**: ${location}`);
  lines.push(`- **City / State**: ${cityState}`);
  lines.push(``);
  lines.push(`## Ownership`);
  lines.push(`- **Current Owner (Seller)**: ${ownerName} (${ownerEmail})`);
  lines.push(``);

  if (requestType === 'purchase') {
    lines.push(`## Buyer Details`);
    lines.push(`- **Buyer**: ${buyerName} (${buyerEmail})`);
    lines.push(``);
  }

  if (requestType === 'listing' || isListed) {
    lines.push(`## Listing Details`);
    lines.push(`- **Listed**: ${isListed ? 'Yes' : 'No'}`);
    if (listingType) lines.push(`- **Listing Type**: ${listingType}`);
    if (listedPrice !== '') lines.push(`- **Listed Price**: ${listedPrice}`);
    if (listingDuration !== '') lines.push(`- **Listing Duration (months)**: ${listingDuration}`);
    if (listedAt) lines.push(`- **Listed At**: ${listedAt}`);
    lines.push(``);
  }

  lines.push(`## IPFS / Metadata`);
  lines.push(`- **IPFS Hash (CID)**: ${ipfsHash}`);
  lines.push(``);
  lines.push(`---`);
  lines.push(`Generated at: ${new Date().toISOString()}`);

  return lines.join('\n');
}

/**
 * GET /api/authority/dashboard/stats
 * Get dashboard statistics for Authority
 */
router.get(
  '/dashboard/stats',
  authenticate,
  authorize('authority'),
  async (req, res) => {
    try {
      const user = req.user;
      const userLevel = user.level; // 'L1' or 'L2'
      
      // Get pending requests count filtered by authority level
      // L2: Only purchase requests, L1: Only issuance requests
      // Default to L1 behavior if level is not set (shouldn't happen for authority users)
      let pendingStatusFilter;
      if (userLevel === 'L2') {
        pendingStatusFilter = ['pending-purchase-approval'];
      } else {
        // L1 or default: Only issuance requests
        pendingStatusFilter = ['pending'];
      }
      
      const pendingCount = await DRC.countDocuments({ 
        status: { $in: pendingStatusFilter } 
      });
      
      // Get approved today count
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const approvedToday = await DRC.countDocuments({
        status: { $in: ['approved-l1', 'approved-l2'] },
        updatedAt: { $gte: today },
      });
      
      // Get pending approval count (approved-l1 waiting for L2)
      const pendingApproval = await DRC.countDocuments({ status: 'approved-l1' });
      
      // Get rejected requests count
      const rejectedCount = await DRC.countDocuments({ status: 'rejected' });
      
      // Get total DRCs issued
      const totalDRCs = await DRC.countDocuments({ status: { $in: ['approved-l1', 'approved-l2', 'listed', 'sold'] } });
      
      // Get monthly DRCs (current month)
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      const monthlyDRCs = await DRC.countDocuments({
        status: { $in: ['approved-l1', 'approved-l2', 'listed', 'sold'] },
        createdAt: { $gte: startOfMonth },
      });

      res.json({
        success: true,
        data: {
          pendingRequests: pendingCount,
          approvedToday: approvedToday,
          pending: pendingApproval,
          rejectedRequests: rejectedCount,
          drcsIssuedTotal: totalDRCs,
          drcsIssuedMonthly: monthlyDRCs,
        },
      });
    } catch (error) {
      logger.error('Get authority stats error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching dashboard statistics',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/authority/pending-requests
 * Get pending requests filtered by authority level
 * - L1 Authority: Only sees issuance requests (status: 'pending')
 * - L2 Authority: Only sees purchase requests (status: 'pending-purchase-approval')
 */
router.get(
  '/pending-requests',
  authenticate,
  authorize('authority'),
  async (req, res) => {
    try {
      const user = req.user;
      const userLevel = user.level; // 'L1' or 'L2'
      
      // Filter based on authority level
      // Default to L1 behavior if level is not set (shouldn't happen for authority users)
      let statusFilter;
      if (userLevel === 'L2') {
        // L2 Authority: Only purchase requests (buy transactions)
        statusFilter = ['pending-purchase-approval'];
        logger.info(`L2 Authority ${user.email} fetching purchase requests only`);
      } else {
        // L1 Authority: Only issuance requests (DRC creation)
        // Also default for users without level set
        statusFilter = ['pending'];
        logger.info(`${userLevel || 'Unknown'} Authority ${user.email} fetching issuance requests only`);
      }
      
      let pendingRequests = await DRC.find({ 
        status: { $in: statusFilter } 
      })
        .populate('currentOwner', 'name email')
        .populate('transactions.to', 'name email')
        .select('drcId currentOwner zone fsi area location city state ipfsHash documentHash createdAt status purchaseRequestId transactions isListed listingType listedPrice listingDuration listedAt blockchainTxId approvalTxId')
        .sort({ createdAt: -1 });

      // For L2 purchase approvals, best-effort sync with approval-channel to avoid orphaned DB records
      if (userLevel === 'L2' && pendingRequests.length > 0) {
        try {
          const userPlain = user.toObject ? user.toObject() : (user._doc ? { ...user._doc } : { ...user });
          const queryUser = {
            ...userPlain,
            role: userPlain.role || user.role || 'authority',
            level: userPlain.level || user.level || 'L2',
            _approvalOrg: 'ULBs',
          };

          const { gateway, contract } = await getApprovalContract(queryUser);
          try {
            const pendingResult = await contract.evaluateTransaction('GetPendingPurchaseRequests');
            const parsed = pendingResult && pendingResult.length > 0 ? JSON.parse(pendingResult.toString()) : [];
            const pendingArr = Array.isArray(parsed) ? parsed : [];

            const pendingByDrc = new Map();
            for (const req of pendingArr) {
              const nd = normalizeDrcId(req?.DRCID);
              if (nd && req?.Status === 'PENDING' && !pendingByDrc.has(nd)) {
                pendingByDrc.set(nd, req);
              }
            }

            if (pendingByDrc.size > 0) {
              const valid = [];
              const orphaned = [];

              for (const drc of pendingRequests) {
                const nd = normalizeDrcId(drc.drcId);
                const bcReq = pendingByDrc.get(nd);
                if (bcReq) {
                  // Sync purchaseRequestId if blockchain has a different one
                  const bcId = bcReq.PurchaseRequestID || bcReq.PurchaseRequestId;
                  if (bcId && drc.purchaseRequestId !== bcId) {
                    drc.purchaseRequestId = bcId;
                    await drc.save();
                  }
                  valid.push(drc);
                } else {
                  orphaned.push(drc);
                }
              }

              // Roll back orphaned DB entries so they stop appearing in the dashboard
              for (const drc of orphaned) {
                const prevStatus = drc.status;
                const prevId = drc.purchaseRequestId;
                const nextStatus = drc.isListed ? 'listed' : 'approved-l2';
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
                  `Rolled back orphaned purchase request in DB for ${drc.drcId}. ` +
                  `status ${prevStatus} -> ${nextStatus}, purchaseRequestId ${prevId} cleared (not found in approval-channel pending list).`
                );
              }

              pendingRequests = valid;
            }
          } finally {
            gateway.disconnect();
          }
        } catch (syncError) {
          // Never break dashboard if blockchain query fails
          logger.warn(`Could not sync pending purchase requests with blockchain: ${syncError.message}`);
        }
      }

      const formatted = pendingRequests.map(drc => {
        // Find buyer from purchase request transaction
        const purchaseRequestTx = drc.transactions.find(tx => tx.type === 'purchase-requested');
        const buyer = purchaseRequestTx?.to;
        const requestType = drc.status === 'pending-purchase-approval' ? 'purchase' : 'issuance';

        const documentMarkdown = buildDrcDocumentMarkdown({
          drc,
          requestType,
          buyer,
          seller: drc.currentOwner,
          purchaseRequestId: drc.purchaseRequestId,
        });
        
        return {
          requestId: drc.drcId,
          citizenName: drc.currentOwner?.name || 'Unknown',
          buyerName: buyer?.name || buyer?.email || 'N/A',
          landParcelId: drc.drcId,
          area: drc.area || 0,
          submittedDate: drc.createdAt ? new Date(drc.createdAt).toLocaleDateString('en-GB') : 'N/A',
          drcId: drc.drcId,
          requestType,
          purchaseRequestId: drc.purchaseRequestId,

          // Non-breaking additions (UI can choose to show)
          drcDetails: {
            drcId: drc.drcId,
            zone: drc.zone,
            fsi: drc.fsi,
            area: drc.area,
            location: drc.location,
            city: drc.city,
            state: drc.state,
            status: drc.status,
            ipfsHash: drc.ipfsHash,
            documentHash: drc.documentHash || null, // Supporting document uploaded during DRC creation
            isListed: drc.isListed,
            listingType: drc.listingType,
            listedPrice: drc.listedPrice,
            listingDuration: drc.listingDuration,
            listedAt: drc.listedAt,
            blockchainTxId: drc.blockchainTxId,
            approvalTxId: drc.approvalTxId,
          },
          document: {
            format: 'markdown',
            markdown: documentMarkdown,
          },
        };
      });

      logger.info(`Returning ${formatted.length} pending requests for ${userLevel} authority ${user.email} (filter: ${statusFilter.join(', ')})`);

      res.json({
        success: true,
        data: {
          requests: formatted,
          count: formatted.length,
          filter: {
            level: userLevel,
            statuses: statusFilter,
            description: userLevel === 'L2' ? 'Purchase requests only' : 'Issuance requests only'
          }
        },
      });
    } catch (error) {
      logger.error('Get pending requests error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching pending requests',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/authority/approved-requests
 * Get approved requests
 */
router.get(
  '/approved-requests',
  authenticate,
  authorize('authority'),
  async (req, res) => {
    try {
      const approvedRequests = await DRC.find({
        status: { $in: ['approved-l1', 'approved-l2'] },
      })
        .populate('currentOwner', 'name email')
        .select('drcId currentOwner zone area location status createdAt updatedAt blockchainTxId')
        .sort({ updatedAt: -1 });

      const formatted = approvedRequests.map(drc => ({
        requestId: drc.drcId,
        citizenName: drc.currentOwner?.name || 'Unknown',
        landParcelId: drc.drcId,
        area: drc.area || 0,
        approvedDate: drc.updatedAt ? new Date(drc.updatedAt).toLocaleDateString('en-GB') : 'N/A',
        status: drc.status,
        txId: drc.blockchainTxId,
      }));

      res.json({
        success: true,
        data: {
          requests: formatted,
          count: formatted.length,
        },
      });
    } catch (error) {
      logger.error('Get approved requests error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching approved requests',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/authority/rejected-requests
 * Get rejected/sent back requests
 */
router.get(
  '/rejected-requests',
  authenticate,
  authorize('authority'),
  async (req, res) => {
    try {
      const rejectedRequests = await DRC.find({
        status: { $in: ['rejected'] },
      })
        .populate('currentOwner', 'name email')
        .select('drcId currentOwner zone area location createdAt updatedAt')
        .sort({ updatedAt: -1 });

      const formatted = rejectedRequests.map(drc => ({
        requestId: drc.drcId,
        citizenName: drc.currentOwner?.name || 'Unknown',
        landParcelId: drc.drcId,
        area: drc.area || 0,
        rejectedDate: drc.updatedAt ? new Date(drc.updatedAt).toLocaleDateString('en-GB') : 'N/A',
        drcId: drc.drcId,
      }));

      res.json({
        success: true,
        data: {
          requests: formatted,
          count: formatted.length,
        },
      });
    } catch (error) {
      logger.error('Get rejected requests error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching rejected requests',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/authority/drc-issuance-log
 * Get DRC issuance log
 */
router.get(
  '/drc-issuance-log',
  authenticate,
  authorize('authority'),
  async (req, res) => {
    try {
      const issuanceLog = await DRC.find({
        status: { $in: ['approved-l1', 'approved-l2'] },
      })
        .populate('currentOwner', 'name email')
        .select('drcId currentOwner zone area location status createdAt updatedAt blockchainTxId ipfsHash')
        .sort({ createdAt: -1 })
        .limit(100);

      const formatted = issuanceLog.map(drc => ({
        drcId: drc.drcId,
        citizenName: drc.currentOwner?.name || 'Unknown',
        landParcelId: drc.drcId,
        area: drc.area || 0,
        issuedDate: drc.createdAt ? new Date(drc.createdAt).toLocaleDateString('en-GB') : 'N/A',
        approvedDate: drc.updatedAt ? new Date(drc.updatedAt).toLocaleDateString('en-GB') : 'N/A',
        status: drc.status,
        txId: drc.blockchainTxId,
        ipfsHash: drc.ipfsHash,
      }));

      res.json({
        success: true,
        data: {
          log: formatted,
          count: formatted.length,
        },
      });
    } catch (error) {
      logger.error('Get DRC issuance log error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching DRC issuance log',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/authority/blockchain-audit-trail
 * Get blockchain audit trail
 */
router.get(
  '/blockchain-audit-trail',
  authenticate,
  authorize('authority'),
  async (req, res) => {
    try {
      // Get all DRCs with blockchain transactions
      const drcs = await DRC.find({
        blockchainTxId: { $exists: true, $ne: null },
      })
        .populate('currentOwner', 'name email')
        .select('drcId currentOwner blockchainTxId transactions createdAt updatedAt')
        .sort({ updatedAt: -1 })
        .limit(100);

      const auditTrail = [];
      
      drcs.forEach(drc => {
        drc.transactions.forEach(tx => {
          if (tx.txId) {
            auditTrail.push({
              blockNumber: tx.txId.substring(0, 8), // Mock block number from txId
              timestampDate: tx.timestamp ? new Date(tx.timestamp).toLocaleDateString('en-GB') : 'N/A',
              timestampTime: tx.timestamp ? new Date(tx.timestamp).toLocaleTimeString('en-GB') : 'N/A',
              ownerId: drc.currentOwner?._id?.toString().substring(0, 8) || 'N/A',
              action: tx.type,
              txId: tx.txId,
              drcId: drc.drcId,
            });
          }
        });
      });

      // Sort by timestamp descending
      auditTrail.sort((a, b) => {
        const dateA = new Date(a.timestampDate + ' ' + a.timestampTime);
        const dateB = new Date(b.timestampDate + ' ' + b.timestampTime);
        return dateB - dateA;
      });

      res.json({
        success: true,
        data: {
          auditTrail: auditTrail.slice(0, 50), // Limit to 50 most recent
          count: auditTrail.length,
        },
      });
    } catch (error) {
      logger.error('Get blockchain audit trail error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching blockchain audit trail',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/authority/reject-drc
 * Reject or send back a DRC request
 */
router.post(
  '/reject-drc',
  authenticate,
  authorize('authority'),
  async (req, res) => {
    try {
      const { drcId, reason } = req.body;
      const user = req.user;

      const drc = await DRC.findOne({ drcId });
      
      if (!drc) {
        return res.status(404).json({
          success: false,
          message: 'DRC not found',
        });
      }

      // Update DRC status to rejected
      drc.status = 'rejected';
      drc.transactions.push({
        type: 'rejected',
        from: drc.currentOwner,
        timestamp: new Date(),
        txId: `REJECT-${Date.now()}`,
      });
      await drc.save();

      logger.info(`DRC ${drcId} rejected by ${user.email}`);

      res.json({
        success: true,
        message: 'DRC request rejected successfully',
        data: {
          drcId,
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
 * GET /api/authority/listed-drcs
 * L1 Authority view: show all currently listed DRCs in "document format"
 * This does NOT change listing workflow; it only reflects listing information.
 */
router.get(
  '/listed-drcs',
  authenticate,
  authorize('authority'),
  requireLevel('L1'),
  async (req, res) => {
    try {
      const listed = await DRC.find({
        status: 'listed',
        isListed: true,
      })
        .populate('currentOwner', 'name email')
        .select('drcId currentOwner zone fsi area location city state ipfsHash createdAt status isListed listingType listedPrice listingDuration listedAt blockchainTxId')
        .sort({ listedAt: -1, updatedAt: -1 })
        .limit(200);

      const results = listed.map(drc => {
        const documentMarkdown = buildDrcDocumentMarkdown({
          drc,
          requestType: 'listing',
          buyer: null,
          seller: drc.currentOwner,
          purchaseRequestId: null,
        });

        return {
          drcId: drc.drcId,
          citizenName: drc.currentOwner?.name || 'Unknown',
          landParcelId: drc.drcId,
          area: drc.area || 0,
          listedDate: drc.listedAt ? new Date(drc.listedAt).toLocaleDateString('en-GB') : (drc.updatedAt ? new Date(drc.updatedAt).toLocaleDateString('en-GB') : 'N/A'),
          listingType: drc.listingType || 'N/A',
          listedPrice: drc.listedPrice,
          ipfsHash: drc.ipfsHash,
          drcDetails: {
            drcId: drc.drcId,
            zone: drc.zone,
            fsi: drc.fsi,
            area: drc.area,
            location: drc.location,
            city: drc.city,
            state: drc.state,
            status: drc.status,
            ipfsHash: drc.ipfsHash,
            isListed: drc.isListed,
            listingType: drc.listingType,
            listedPrice: drc.listedPrice,
            listingDuration: drc.listingDuration,
            listedAt: drc.listedAt,
            blockchainTxId: drc.blockchainTxId,
          },
          document: {
            format: 'markdown',
            markdown: documentMarkdown,
          },
        };
      });

      res.json({
        success: true,
        data: {
          listed: results,
          count: results.length,
        },
      });
    } catch (error) {
      logger.error('Get listed DRCs error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching listed DRCs',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/authority/kyc/pending
 * List users with KYC status 'submitted' or 'under_review' (for authority to approve/reject)
 */
router.get(
  '/kyc/pending',
  authenticate,
  authorize('authority'),
  requireLevel('L1'),
  async (req, res) => {
    try {
      const users = await User.find({
        'kyc.status': { $in: ['submitted', 'under_review'] },
        role: { $in: ['citizen', 'developer'] },
      })
        .select('name email role kyc createdAt')
        .sort({ 'kyc.submittedAt': 1 })
        .lean();

      res.json({
        success: true,
        data: {
          pending: users,
          count: users.length,
        },
      });
    } catch (error) {
      logger.error('Get pending KYC error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching pending KYC',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/authority/kyc/approve
 * Approve a user's KYC (authority only)
 */
router.post(
  '/kyc/approve',
  authenticate,
  authorize('authority'),
  requireLevel('L1'),
  async (req, res) => {
    try {
      const { userId } = req.body;
      if (!userId) {
        return res.status(400).json({
          success: false,
          message: 'userId is required',
        });
      }

      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found',
        });
      }

      if (user.kyc.status !== 'submitted' && user.kyc.status !== 'under_review') {
        return res.status(400).json({
          success: false,
          message: `User KYC is not pending approval. Current status: ${user.kyc.status}`,
        });
      }

      user.kyc.status = 'approved';
      user.kyc.reviewedAt = new Date();
      user.kyc.reviewedBy = req.user._id;
      user.kyc.rejectionReason = null;
      await user.save();

      logger.info(`KYC approved for user ${user.email} by authority ${req.user.email}`);

      res.json({
        success: true,
        message: 'KYC approved successfully',
        data: {
          user: { _id: user._id, email: user.email, name: user.name, kyc: user.kyc },
        },
      });
    } catch (error) {
      logger.error('KYC approve error:', error);
      res.status(500).json({
        success: false,
        message: 'Error approving KYC',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * POST /api/authority/kyc/reject
 * Reject a user's KYC with reason (authority only)
 */
router.post(
  '/kyc/reject',
  authenticate,
  authorize('authority'),
  requireLevel('L1'),
  async (req, res) => {
    try {
      const { userId, rejectionReason } = req.body;
      if (!userId) {
        return res.status(400).json({
          success: false,
          message: 'userId is required',
        });
      }

      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found',
        });
      }

      if (user.kyc.status !== 'submitted' && user.kyc.status !== 'under_review') {
        return res.status(400).json({
          success: false,
          message: `User KYC is not pending approval. Current status: ${user.kyc.status}`,
        });
      }

      user.kyc.status = 'rejected';
      user.kyc.reviewedAt = new Date();
      user.kyc.reviewedBy = req.user._id;
      user.kyc.rejectionReason = rejectionReason || 'Rejected by authority';
      await user.save();

      logger.info(`KYC rejected for user ${user.email} by authority ${req.user.email}`);

      res.json({
        success: true,
        message: 'KYC rejected',
        data: {
          user: { _id: user._id, email: user.email, name: user.name, kyc: user.kyc },
        },
      });
    } catch (error) {
      logger.error('KYC reject error:', error);
      res.status(500).json({
        success: false,
        message: 'Error rejecting KYC',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

export default router;

