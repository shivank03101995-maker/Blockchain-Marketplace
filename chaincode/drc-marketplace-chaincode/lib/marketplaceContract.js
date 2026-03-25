/*
 * DRC Marketplace Contract
 * Handles DRC lifecycle, trading execution, transfers, approvals, and marketplace transactions
 * Supports dynamic data fields for flexible DRC management
 */

'use strict';

const stringify = require('json-stringify-deterministic');
const sortKeysRecursive = require('sort-keys-recursive');
const { Contract } = require('fabric-contract-api');

class MarketplaceContract extends Contract {

    // Initialize ledger with sample data
    async InitLedger(ctx) {
        const trades = [
            {
                TradeID: 'TRADE001',
                DRCTokenID: 'DRC001',
                Seller: 'DTCP',
                Buyer: 'Marketplace',
                Price: 1000,
                Quantity: 10,
                Status: 'PENDING',
                CreatedAt: '2025-12-30T00:00:00.000Z',
                UpdatedAt: '2025-12-30T00:00:00.000Z'
            },
            {
                TradeID: 'TRADE002',
                DRCTokenID: 'DRC002',
                Seller: 'ULBs',
                Buyer: 'Marketplace',
                Price: 2000,
                Quantity: 5,
                Status: 'COMPLETED',
                CreatedAt: '2025-12-30T00:00:00.000Z',
                UpdatedAt: '2025-12-30T00:00:00.000Z'
            }
        ];

        for (const trade of trades) {
            trade.docType = 'trade';
            await ctx.stub.putState(trade.TradeID, Buffer.from(stringify(sortKeysRecursive(trade))));
        }
    }

    // ==================== DRC Management Functions ====================

    /**
     * Create or Update DRC Record
     * Stores complete DRC data with dynamic fields
     */
    async CreateDRC(ctx, drcId, drcDataJson) {
        const exists = await this.DRCExists(ctx, drcId);
        if (exists) {
            throw new Error(`DRC ${drcId} already exists`);
        }

        const drcData = JSON.parse(drcDataJson);
        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        const drc = {
            DRCID: drcId,
            Status: drcData.status || 'pending',
            CurrentOwner: drcData.currentOwner || drcData.appUserId || '',
            AppUserId: drcData.appUserId || '',
            Zone: drcData.zone || '',
            FSI: drcData.fsi || 0,
            Area: drcData.area || 0,
            Location: drcData.location || '',
            IPFSHash: drcData.ipfsHash || '',
            IsListed: false,
            ListingType: '',
            ListedPrice: 0,
            ListedAt: '',
            ListingDuration: 0,
            CreatedAt: isoTime,
            UpdatedAt: isoTime,
            Transactions: [{
                Type: 'created',
                Timestamp: isoTime,
                From: drcData.appUserId || '',
                To: '',
                Price: 0,
                TxId: ctx.stub.getTxID()
            }],
            BlockchainTxId: ctx.stub.getTxID(),
            // Store additional dynamic fields
            Metadata: drcData.metadata || {}
        };

        drc.docType = 'drc';
        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));
        
        // Emit event
        ctx.stub.setEvent('DRCCreated', Buffer.from(JSON.stringify({
            eventType: 'DRCCreated',
            drcId: drcId,
            txId: ctx.stub.getTxID(),
            appUserId: drcData.appUserId,
            ownerId: drc.CurrentOwner,
            zone: drc.Zone,
            fsi: drc.FSI,
            area: drc.Area,
            location: drc.Location,
            ipfsHash: drc.IPFSHash
        })));

        return JSON.stringify(drc);
    }

    /**
     * Read DRC Record
     */
    async ReadDRC(ctx, drcId) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`DRC ${drcId} does not exist`);
        }
        return drcJSON.toString();
    }

    /**
     * List DRC for Sale/Rent/Lease
     * Creates listing with price and metadata
     */
    async ListForSale(ctx, drcId, price, ipfsHash, appUserId) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());
        
        if (drc.docType !== 'drc') {
            throw new Error(`Record ${drcId} is not a DRC`);
        }

        // Allow listing after L1 approval (backward compatible - still accepts L2)
        if (drc.Status !== 'approved-l1' && drc.Status !== 'approved-l2') {
            throw new Error(`DRC ${drcId} must be approved (L1 or L2) before listing. Current status: ${drc.Status}`);
        }

        if (drc.IsListed) {
            throw new Error(`DRC ${drcId} is already listed`);
        }

        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        // Determine listing type from price or metadata
        const listingType = drc.Metadata.listingType || 'sell';
        const duration = drc.Metadata.listingDuration || 0;

        drc.IsListed = true;
        drc.ListingType = listingType;
        drc.ListedPrice = Number(price);
        drc.ListedAt = isoTime;
        drc.ListingDuration = duration;
        drc.Status = 'listed';
        if (ipfsHash && ipfsHash !== '') {
            drc.IPFSHash = ipfsHash;
        }
        drc.UpdatedAt = isoTime;
        drc.Transactions.push({
            Type: 'listed',
            Timestamp: isoTime,
            From: drc.CurrentOwner,
            To: '',
            Price: Number(price),
            TxId: ctx.stub.getTxID()
        });
        drc.BlockchainTxId = ctx.stub.getTxID();

        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));

        // Emit event
        ctx.stub.setEvent('DRCListed', Buffer.from(JSON.stringify({
            eventType: 'DRCListed',
            drcId: drcId,
            txId: ctx.stub.getTxID(),
            price: Number(price),
            listingType: listingType,
            appUserId: appUserId
        })));

        return JSON.stringify(drc);
    }

    /**
     * Unlist DRC (Remove from marketplace)
     */
    async UnlistDRC(ctx, drcId, appUserId) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());
        
        if (!drc.IsListed) {
            throw new Error(`DRC ${drcId} is not currently listed`);
        }

        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        drc.IsListed = false;
        drc.ListingType = '';
        drc.ListedPrice = 0;
        drc.ListingDuration = 0;
        drc.ListedAt = '';
        drc.Status = 'approved-l2';
        drc.UpdatedAt = isoTime;
        drc.Transactions.push({
            Type: 'unlisted',
            Timestamp: isoTime,
            From: drc.CurrentOwner,
            To: '',
            Price: 0,
            TxId: ctx.stub.getTxID()
        });
        drc.BlockchainTxId = ctx.stub.getTxID();

        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));

        return JSON.stringify(drc);
    }

    /**
     * Buy DRC (Transfer ownership to buyer)
     */
    async BuyDRC(ctx, drcId, buyerAppUserId) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());
        
        if (!drc.IsListed) {
            throw new Error(`DRC ${drcId} is not available for sale`);
        }

        if (drc.CurrentOwner === buyerAppUserId) {
            throw new Error(`You already own DRC ${drcId}`);
        }

        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        const previousOwner = drc.CurrentOwner;
        const purchasePrice = drc.ListedPrice || 0; // Save price before clearing
        
        drc.CurrentOwner = buyerAppUserId;
        drc.IsListed = false;
        drc.ListingType = '';
        drc.ListedPrice = 0;
        drc.ListingDuration = 0;
        drc.ListedAt = '';
        drc.Status = 'sold';
        drc.UpdatedAt = isoTime;
        drc.Transactions.push({
            Type: 'bought',
            Timestamp: isoTime,
            From: previousOwner,
            To: buyerAppUserId,
            Price: purchasePrice, // Use saved price
            TxId: ctx.stub.getTxID()
        });
        drc.BlockchainTxId = ctx.stub.getTxID();

        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));

        // Emit event
        ctx.stub.setEvent('DRCBought', Buffer.from(JSON.stringify({
            eventType: 'DRCBought',
            drcId: drcId,
            txId: ctx.stub.getTxID(),
            buyerId: buyerAppUserId,
            previousOwner: previousOwner,
            price: drc.ListedPrice
        })));

        return JSON.stringify(drc);
    }

    /**
     * Transfer DRC to another user
     */
    async TransferDRC(ctx, drcId, newOwnerAppUserId, appUserId) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());
        
        if (drc.CurrentOwner !== appUserId) {
            throw new Error(`You do not own DRC ${drcId}`);
        }

        if (drc.CurrentOwner === newOwnerAppUserId) {
            throw new Error(`DRC ${drcId} is already owned by the recipient`);
        }

        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        const previousOwner = drc.CurrentOwner;
        drc.CurrentOwner = newOwnerAppUserId;
        drc.UpdatedAt = isoTime;
        drc.Transactions.push({
            Type: 'transferred',
            Timestamp: isoTime,
            From: previousOwner,
            To: newOwnerAppUserId,
            Price: 0,
            TxId: ctx.stub.getTxID()
        });
        drc.BlockchainTxId = ctx.stub.getTxID();

        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));

        // Emit event
        ctx.stub.setEvent('DRCTransferred', Buffer.from(JSON.stringify({
            eventType: 'DRCTransferred',
            drcId: drcId,
            txId: ctx.stub.getTxID(),
            newOwnerId: newOwnerAppUserId,
            previousOwner: previousOwner,
            appUserId: appUserId
        })));

        return JSON.stringify(drc);
    }

    /**
     * Approve DRC at Level 1
     */
    async ApproveL1(ctx, drcId, appUserId) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());
        
        if (drc.Status !== 'pending') {
            throw new Error(`DRC ${drcId} cannot be approved at L1. Current status: ${drc.Status}`);
        }

        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        drc.Status = 'approved-l1';
        drc.UpdatedAt = isoTime;
        drc.Transactions.push({
            Type: 'approved-l1',
            Timestamp: isoTime,
            From: drc.CurrentOwner,
            To: '',
            Price: 0,
            TxId: ctx.stub.getTxID()
        });
        drc.BlockchainTxId = ctx.stub.getTxID();

        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));

        // Emit event
        ctx.stub.setEvent('DRCApprovedL1', Buffer.from(JSON.stringify({
            eventType: 'DRCApprovedL1',
            drcId: drcId,
            txId: ctx.stub.getTxID(),
            appUserId: appUserId
        })));

        return JSON.stringify(drc);
    }

    /**
     * Approve DRC at Level 2
     */
    async ApproveL2(ctx, drcId, appUserId) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());
        
        if (drc.Status !== 'approved-l1') {
            throw new Error(`DRC ${drcId} must be approved at L1 first. Current status: ${drc.Status}`);
        }
       
        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        drc.Status = 'approved-l2';
        drc.UpdatedAt = isoTime;
        drc.Transactions.push({
            Type: 'approved-l2',
            Timestamp: isoTime,
            From: drc.CurrentOwner,
            To: '',
            Price: 0,
            TxId: ctx.stub.getTxID()
        });
        drc.BlockchainTxId = ctx.stub.getTxID();

        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));

        // Emit event
        ctx.stub.setEvent('DRCApprovedL2', Buffer.from(JSON.stringify({
            eventType: 'DRCApprovedL2',
            drcId: drcId,
            txId: ctx.stub.getTxID(),
            appUserId: appUserId
        })));

        return JSON.stringify(drc);
    }

    /**
     * Suspend DRC
     */
    async SuspendDRC(ctx, drcId, appUserId, reason) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());

        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        drc.Status = 'suspended';
        drc.IsListed = false;
        drc.ListingType = '';
        drc.ListedPrice = 0;
        drc.ListingDuration = 0;
        drc.ListedAt = '';
        drc.UpdatedAt = isoTime;
        drc.Transactions.push({
            Type: 'suspended',
            Timestamp: isoTime,
            From: drc.CurrentOwner,
            To: '',
            Price: 0,
            TxId: ctx.stub.getTxID(),
            Reason: reason || ''
        });
        drc.BlockchainTxId = ctx.stub.getTxID();
        if (reason) {
            drc.Metadata.suspensionReason = reason;
        }
  
        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));

        // Emit event
        ctx.stub.setEvent('DRCSuspended', Buffer.from(JSON.stringify({
            eventType: 'DRCSuspended',
            drcId: drcId,
            txId: ctx.stub.getTxID(),
            appUserId: appUserId,
            reason: reason || ''
        })));

        return JSON.stringify(drc);
    }

    /**
     * Update DRC with dynamic fields
     */
    async UpdateDRC(ctx, drcId, updateDataJson) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());
        const updateData = JSON.parse(updateDataJson);
        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        // Update allowed fields
        if (updateData.zone !== undefined) drc.Zone = updateData.zone;
        if (updateData.fsi !== undefined) drc.FSI = updateData.fsi;
        if (updateData.area !== undefined) drc.Area = updateData.area;
        if (updateData.location !== undefined) drc.Location = updateData.location;
        if (updateData.ipfsHash !== undefined) drc.IPFSHash = updateData.ipfsHash;
        if (updateData.status !== undefined) drc.Status = updateData.status;
        if (updateData.metadata) {
            drc.Metadata = { ...drc.Metadata, ...updateData.metadata };
        }

        drc.UpdatedAt = isoTime;
        drc.BlockchainTxId = ctx.stub.getTxID();

        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));
        return JSON.stringify(drc);
    }

    /**
     * Generate Transfer Certificate (L2 Authority only)
     * Generates a transfer certificate after purchase completion
     */
    async GenerateTransferCertificate(ctx, drcId, certificateId, appUserId) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());
        
        if (drc.docType !== 'drc') {
            throw new Error(`Record ${drcId} is not a DRC`);
        }

        // Only generate certificate for sold DRCs
        if (drc.Status !== 'sold') {
            throw new Error(`DRC ${drcId} must be sold before generating transfer certificate. Current status: ${drc.Status}`);
        }

        // Check if certificate already exists
        if (drc.Metadata && drc.Metadata.transferCertificate && drc.Metadata.transferCertificate.certificateId) {
            throw new Error(`Transfer certificate already exists for DRC ${drcId}`);
        }

        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        // Initialize Metadata if it doesn't exist
        if (!drc.Metadata) {
            drc.Metadata = {};
        }

        // Store transfer certificate information
        drc.Metadata.transferCertificate = {
            certificateId: certificateId,
            generatedAt: isoTime,
            generatedBy: appUserId,
            status: 'generated'
        };

        drc.UpdatedAt = isoTime;
        drc.Transactions.push({
            Type: 'transfer-certificate-generated',
            Timestamp: isoTime,
            From: drc.CurrentOwner,
            To: '',
            Price: 0,
            TxId: ctx.stub.getTxID(),
            CertificateId: certificateId
        });
        drc.BlockchainTxId = ctx.stub.getTxID();

        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));

        // Emit event
        ctx.stub.setEvent('TransferCertificateGenerated', Buffer.from(JSON.stringify({
            eventType: 'TransferCertificateGenerated',
            drcId: drcId,
            certificateId: certificateId,
            txId: ctx.stub.getTxID(),
            appUserId: appUserId,
            newOwner: drc.CurrentOwner,
            timestamp: isoTime
        })));

        return JSON.stringify(drc);
    }

    // ==================== Query Functions ====================

    /**
     * Check if DRC exists
     */
    async DRCExists(ctx, drcId) {
        const drcJSON = await ctx.stub.getState(drcId);
        return drcJSON && drcJSON.length > 0;
    }

    /**
     * Get all DRCs
     */
    async GetAllDRCs(ctx) {
        const allResults = [];
        const iterator = await ctx.stub.getStateByRange('', '');
        let result = await iterator.next();
        
        while (!result.done) {
            const strValue = Buffer.from(result.value.value.toString()).toString('utf8');
            let record;
            try {
                record = JSON.parse(strValue);
            } catch (err) {
                console.log(err);
                record = strValue;
            }
            if (record.docType === 'drc') {
                allResults.push(record);
            }
            result = await iterator.next();
        }
        await iterator.close();
        return JSON.stringify(allResults);
    }

    /**
     * Get DRCs by status
     */
    async GetDRCsByStatus(ctx, status) {
        const allDRCs = JSON.parse(await this.GetAllDRCs(ctx));
        const filtered = allDRCs.filter(drc => drc.Status === status);
        return JSON.stringify(filtered);
    }

    /**
     * Get DRCs by owner
     */
    async GetDRCsByOwner(ctx, ownerAppUserId) {
        const allDRCs = JSON.parse(await this.GetAllDRCs(ctx));
        const filtered = allDRCs.filter(drc => drc.CurrentOwner === ownerAppUserId);
        return JSON.stringify(filtered);
    }

    /**
     * Get listed DRCs
     */
    async GetListedDRCs(ctx, listingType) {
        const allDRCs = JSON.parse(await this.GetAllDRCs(ctx));
        let filtered = allDRCs.filter(drc => drc.IsListed === true);
        
        if (listingType && listingType !== '') {
            filtered = filtered.filter(drc => drc.ListingType === listingType);
        }
        
        return JSON.stringify(filtered);
    }

    /**
     * Get DRC transaction history
     */
    async GetDRCHistory(ctx, drcId) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());
        return JSON.stringify(drc.Transactions || []);
    }

    // ==================== Trade Management Functions (Existing) ====================

    // Create a new trade
    async CreateTrade(ctx, tradeId, drcTokenId, seller, buyer, price, quantity) {
        const exists = await this.TradeExists(ctx, tradeId);
        if (exists) {
            throw new Error(`The trade ${tradeId} already exists`);
        }

        // Use deterministic timestamp from transaction
        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        const trade = {
            TradeID: tradeId,
            DRCTokenID: drcTokenId,
            Seller: seller,
            Buyer: buyer,
            Price: Number(price),
            Quantity: Number(quantity),
            Status: 'PENDING',
            CreatedAt: isoTime,
            UpdatedAt: isoTime,
            docType: 'trade'
        };

        await ctx.stub.putState(tradeId, Buffer.from(stringify(sortKeysRecursive(trade))));
        return JSON.stringify(trade);
    }

    // Read a trade
    async ReadTrade(ctx, tradeId) {
        const tradeJSON = await ctx.stub.getState(tradeId);
        if (!tradeJSON || tradeJSON.length === 0) {
            throw new Error(`The trade ${tradeId} does not exist`);
        }
        return tradeJSON.toString();
    }

    // Update trade status
    async UpdateTradeStatus(ctx, tradeId, status) {
        const tradeJSON = await ctx.stub.getState(tradeId);
        if (!tradeJSON || tradeJSON.length === 0) {
            throw new Error(`The trade ${tradeId} does not exist`);
        }

        const trade = JSON.parse(tradeJSON.toString());
        const validStatuses = ['PENDING', 'EXECUTING', 'COMPLETED', 'CANCELLED', 'FAILED'];
        
        if (!validStatuses.includes(status)) {
            throw new Error(`Invalid status: ${status}. Valid statuses are: ${validStatuses.join(', ')}`);
        }

        const timestamp = ctx.stub.getTxTimestamp();
        trade.Status = status;
        trade.UpdatedAt = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        await ctx.stub.putState(tradeId, Buffer.from(stringify(sortKeysRecursive(trade))));
        return JSON.stringify(trade);
    }

    // Execute a trade (transfer DRC tokens)
    async ExecuteTrade(ctx, tradeId) {
        const tradeJSON = await ctx.stub.getState(tradeId);
        if (!tradeJSON || tradeJSON.length === 0) {
            throw new Error(`The trade ${tradeId} does not exist`);
        }

        const trade = JSON.parse(tradeJSON.toString());
        
        if (trade.Status !== 'PENDING') {
            throw new Error(`Trade ${tradeId} cannot be executed. Current status: ${trade.Status}`);
        }

        trade.Status = 'EXECUTING';
        trade.UpdatedAt = new Date().toISOString();
        await ctx.stub.putState(tradeId, Buffer.from(stringify(sortKeysRecursive(trade))));

        // Simulate trade execution
        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();
        trade.Status = 'COMPLETED';
        trade.ExecutedAt = isoTime;
        trade.UpdatedAt = isoTime;

        await ctx.stub.putState(tradeId, Buffer.from(stringify(sortKeysRecursive(trade))));
        return JSON.stringify(trade);
    }

    // Get all trades
    async GetAllTrades(ctx) {
        const allResults = [];
        const iterator = await ctx.stub.getStateByRange('', '');
        let result = await iterator.next();
        
        while (!result.done) {
            const strValue = Buffer.from(result.value.value.toString()).toString('utf8');
            let record;
            try {
                record = JSON.parse(strValue);
            } catch (err) {
                console.log(err);
                record = strValue;
            }
            if (record.docType === 'trade') {
                allResults.push(record);
            }
            result = await iterator.next();
        }
        await iterator.close();
        return JSON.stringify(allResults);
    }

    // Get trades by status
    async GetTradesByStatus(ctx, status) {
        const allTrades = JSON.parse(await this.GetAllTrades(ctx));
        const filteredTrades = allTrades.filter(trade => trade.Status === status);
        return JSON.stringify(filteredTrades);
    }

    // Get trades by seller
    async GetTradesBySeller(ctx, seller) {
        const allTrades = JSON.parse(await this.GetAllTrades(ctx));
        const filteredTrades = allTrades.filter(trade => trade.Seller === seller);
        return JSON.stringify(filteredTrades);
    }

    // Get trades by buyer
    async GetTradesByBuyer(ctx, buyer) {
        const allTrades = JSON.parse(await this.GetAllTrades(ctx));
        const filteredTrades = allTrades.filter(trade => trade.Buyer === buyer);
        return JSON.stringify(filteredTrades);
    }

    // Check if trade exists
    async TradeExists(ctx, tradeId) {
        const tradeJSON = await ctx.stub.getState(tradeId);
        return tradeJSON && tradeJSON.length > 0;
    }

    // Delete a trade
    async DeleteTrade(ctx, tradeId) {
        const exists = await this.TradeExists(ctx, tradeId);
        if (!exists) {
            throw new Error(`The trade ${tradeId} does not exist`);
        }
        await ctx.stub.deleteState(tradeId);
    }
}

module.exports = MarketplaceContract;
