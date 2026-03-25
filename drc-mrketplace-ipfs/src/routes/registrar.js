import express from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import DRC from '../models/DRC.js';
import logger from '../utils/logger.js';

const router = express.Router();

/**
 * GET /api/registrar/dashboard/stats
 * Get dashboard statistics for Registrar (read-only)
 */
router.get(
  '/dashboard/stats',
  authenticate,
  authorize('registrar'),
  async (req, res) => {
    try {
      // Get total DRCs issued
      const totalDRCs = await DRC.countDocuments({
        status: { $in: ['approved-l1', 'approved-l2', 'listed', 'sold'] },
      });

      // Get total transactions
      const totalTransactions = await DRC.countDocuments({
        'transactions.0': { $exists: true },
      });

      // Get total IPFS documents
      const totalIPFSDocs = await DRC.countDocuments({
        ipfsHash: { $exists: true, $ne: null },
      });

      res.json({
        success: true,
        data: {
          totalDRCs,
          totalTransactions,
          totalIPFSDocs,
        },
      });
    } catch (error) {
      logger.error('Get registrar stats error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching dashboard statistics',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/registrar/blockchain-audit-trail
 * Get blockchain audit trail (read-only)
 */
router.get(
  '/blockchain-audit-trail',
  authenticate,
  authorize('registrar'),
  async (req, res) => {
    try {
      // Get all DRCs with blockchain transactions
      const drcs = await DRC.find({
        blockchainTxId: { $exists: true, $ne: null },
      })
        .populate('currentOwner', 'name email')
        .select('drcId currentOwner blockchainTxId transactions createdAt updatedAt ipfsHash')
        .sort({ updatedAt: -1 })
        .limit(100);

      const auditTrail = [];
      
      drcs.forEach(drc => {
        drc.transactions.forEach(tx => {
          if (tx.txId) {
            auditTrail.push({
              blockNumber: tx.txId.substring(0, 8), // Mock block number from txId
              timestamp: tx.timestamp ? new Date(tx.timestamp).toISOString() : new Date().toISOString(),
              timestampDate: tx.timestamp ? new Date(tx.timestamp).toLocaleDateString('en-GB') : 'N/A',
              timestampTime: tx.timestamp ? new Date(tx.timestamp).toLocaleTimeString('en-GB') : 'N/A',
              issuedDRCTransactionHash: tx.txId,
              drcId: drc.drcId,
              ipfsHash: drc.ipfsHash,
              action: tx.type,
            });
          }
        });
      });

      // Sort by timestamp descending
      auditTrail.sort((a, b) => {
        const dateA = new Date(a.timestamp);
        const dateB = new Date(b.timestamp);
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
 * GET /api/registrar/ipfs-documents
 * Get all IPFS documents (CIDs)
 */
router.get(
  '/ipfs-documents',
  authenticate,
  authorize('registrar'),
  async (req, res) => {
    try {
      const drcs = await DRC.find({
        ipfsHash: { $exists: true, $ne: null },
      })
        .select('drcId ipfsHash zone area location status createdAt')
        .sort({ createdAt: -1 });

      const documents = drcs.map(drc => ({
        drcId: drc.drcId,
        cid: drc.ipfsHash,
        documentType: 'Land Ownership Doc',
        zone: drc.zone,
        area: drc.area,
        location: drc.location,
        status: drc.status,
        createdAt: drc.createdAt,
      }));

      res.json({
        success: true,
        data: {
          documents,
          count: documents.length,
        },
      });
    } catch (error) {
      logger.error('Get IPFS documents error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching IPFS documents',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

/**
 * GET /api/registrar/reports
 * Get reports data for Registrar
 */
router.get(
  '/reports',
  authenticate,
  authorize('registrar'),
  async (req, res) => {
    try {
      const { startDate, endDate } = req.query;
      
      let dateFilter = {};
      if (startDate && endDate) {
        dateFilter.createdAt = {
          $gte: new Date(startDate),
          $lte: new Date(endDate),
        };
      }

      // Get DRCs by status
      const statusCounts = await DRC.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]);

      // Get monthly DRC issuance
      const monthlyIssuance = await DRC.aggregate([
        { $match: { ...dateFilter, status: { $in: ['approved-l1', 'approved-l2'] } } },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': -1, '_id.month': -1 } },
        { $limit: 12 },
      ]);

      res.json({
        success: true,
        data: {
          statusCounts,
          monthlyIssuance,
        },
      });
    } catch (error) {
      logger.error('Get reports error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching reports',
        error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
      });
    }
  }
);

export default router;






