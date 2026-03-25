/*
 * Approval Contract
 * Handles DRC issuance by DTCP and approval/verification by ULBs
 */

'use strict';

const stringify = require('json-stringify-deterministic');
const sortKeysRecursive = require('sort-keys-recursive');
const { Contract } = require('fabric-contract-api');

class ApprovalContract extends Contract {

    // Initialize ledger with sample DRCs
    async InitLedger(ctx) {
        // Use deterministic timestamp for initialization
        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();
        
        const drcs = [
            {
                DRCID: 'DRC001',
                ProjectID: 'PROJ001',
                Issuer: 'DTCP',
                Status: 'ISSUED',
                IssueDate: isoTime,
                Amount: 10000,
                Description: 'Development Rights Certificate for Project 001',
                VerificationStatus: 'PENDING',
                VerifiedBy: '',
                VerificationDate: '',
                CreatedAt: isoTime,
                UpdatedAt: isoTime
            },
            {
                DRCID: 'DRC002',
                ProjectID: 'PROJ002',
                Issuer: 'DTCP',
                Status: 'APPROVED',
                IssueDate: isoTime,
                Amount: 20000,
                Description: 'Development Rights Certificate for Project 002',
                VerificationStatus: 'VERIFIED',
                VerifiedBy: 'ULBs',
                VerificationDate: isoTime,
                CreatedAt: isoTime,
                UpdatedAt: isoTime
            }
        ];

        for (const drc of drcs) {
            drc.docType = 'drc';
            await ctx.stub.putState(drc.DRCID, Buffer.from(stringify(sortKeysRecursive(drc))));
        }
    }

    // Issue a new DRC (DTCP function)
    async IssueDRC(ctx, drcId, projectId, amount, description) {
        const exists = await this.DRCExists(ctx, drcId);
        if (exists) {
            throw new Error(`The DRC ${drcId} already exists`);
        }

        // Use deterministic timestamp from transaction
        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        const drc = {
            DRCID: drcId,
            ProjectID: projectId,
            Issuer: 'DTCP',
            Status: 'ISSUED',
            IssueDate: isoTime,
            Amount: Number(amount),
            Description: description,
            VerificationStatus: 'PENDING',
            VerifiedBy: '',
            VerificationDate: '',
            CreatedAt: isoTime,
            UpdatedAt: isoTime,
            docType: 'drc'
        };

        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));
        return JSON.stringify(drc);
    }

    // Read a DRC
    async ReadDRC(ctx, drcId) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`The DRC ${drcId} does not exist`);
        }
        return drcJSON.toString();
    }

    // Approve/Verify DRC (ULBs function)
    async ApproveDRC(ctx, drcId, verifiedBy) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`The DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());
        
        if (drc.VerificationStatus === 'VERIFIED') {
            throw new Error(`DRC ${drcId} is already verified`);
        }

        if (drc.Status !== 'ISSUED') {
            throw new Error(`DRC ${drcId} cannot be approved. Current status: ${drc.Status}`);
        }

        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();
        drc.Status = 'APPROVED';
        drc.VerificationStatus = 'VERIFIED';
        drc.VerifiedBy = verifiedBy;
        drc.VerificationDate = isoTime;
        drc.UpdatedAt = isoTime;

        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));
        
        // Emit event for blockchain explorer
        ctx.stub.setEvent('DRCApproved', Buffer.from(JSON.stringify({
            eventType: 'DRCApproved',
            drcId: drcId,
            verifiedBy: verifiedBy,
            txId: ctx.stub.getTxID(),
            timestamp: isoTime
        })));
        
        return JSON.stringify(drc);
    }

    // Reject DRC (ULBs function)
    async RejectDRC(ctx, drcId, verifiedBy, rejectionReason) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`The DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());
        
        if (drc.Status !== 'ISSUED') {
            throw new Error(`DRC ${drcId} cannot be rejected. Current status: ${drc.Status}`);
        }

        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();
        drc.Status = 'REJECTED';
        drc.VerificationStatus = 'REJECTED';
        drc.VerifiedBy = verifiedBy;
        drc.VerificationDate = isoTime;
        drc.RejectionReason = rejectionReason;
        drc.UpdatedAt = isoTime;

        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));
        
        // Emit event for blockchain explorer
        ctx.stub.setEvent('DRCRejected', Buffer.from(JSON.stringify({
            eventType: 'DRCRejected',
            drcId: drcId,
            verifiedBy: verifiedBy,
            rejectionReason: rejectionReason,
            txId: ctx.stub.getTxID(),
            timestamp: isoTime
        })));
        
        return JSON.stringify(drc);
    }

    // Get all DRCs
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

    // Get DRCs by status
    async GetDRCsByStatus(ctx, status) {
        const allDRCs = JSON.parse(await this.GetAllDRCs(ctx));
        const filteredDRCs = allDRCs.filter(drc => drc.Status === status);
        return JSON.stringify(filteredDRCs);
    }

    // Get DRCs by verification status
    async GetDRCsByVerificationStatus(ctx, verificationStatus) {
        const allDRCs = JSON.parse(await this.GetAllDRCs(ctx));
        const filteredDRCs = allDRCs.filter(drc => drc.VerificationStatus === verificationStatus);
        return JSON.stringify(filteredDRCs);
    }

    // Get DRCs by issuer
    async GetDRCsByIssuer(ctx, issuer) {
        const allDRCs = JSON.parse(await this.GetAllDRCs(ctx));
        const filteredDRCs = allDRCs.filter(drc => drc.Issuer === issuer);
        return JSON.stringify(filteredDRCs);
    }

    // Get pending DRCs for approval
    async GetPendingDRCs(ctx) {
        return await this.GetDRCsByVerificationStatus(ctx, 'PENDING');
    }

    // Check if DRC exists
    async DRCExists(ctx, drcId) {
        const drcJSON = await ctx.stub.getState(drcId);
        return drcJSON && drcJSON.length > 0;
    }

    // Update DRC status
    async UpdateDRCStatus(ctx, drcId, status) {
        const drcJSON = await ctx.stub.getState(drcId);
        if (!drcJSON || drcJSON.length === 0) {
            throw new Error(`The DRC ${drcId} does not exist`);
        }

        const drc = JSON.parse(drcJSON.toString());
        const validStatuses = ['ISSUED', 'APPROVED', 'REJECTED', 'CANCELLED'];
        
        if (!validStatuses.includes(status)) {
            throw new Error(`Invalid status: ${status}. Valid statuses are: ${validStatuses.join(', ')}`);
        }

        const timestamp = ctx.stub.getTxTimestamp();
        drc.Status = status;
        drc.UpdatedAt = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        await ctx.stub.putState(drcId, Buffer.from(stringify(sortKeysRecursive(drc))));
        return JSON.stringify(drc);
    }

    // Request Purchase of DRC (Buyer initiates purchase request)
    async RequestPurchaseDRC(ctx, drcId, buyerAppUserId, sellerAppUserId, price) {
        const purchaseRequestId = `PURCHASE-${drcId}-${Date.now()}`;
        
        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();

        const purchaseRequest = {
            PurchaseRequestID: purchaseRequestId,
            DRCID: drcId,
            BuyerAppUserId: buyerAppUserId,
            SellerAppUserId: sellerAppUserId,
            Price: Number(price),
            Status: 'PENDING',
            RequestDate: isoTime,
            VerifiedBy: '',
            VerificationDate: '',
            RejectionReason: '',
            CreatedAt: isoTime,
            UpdatedAt: isoTime,
            docType: 'purchaseRequest'
        };

        await ctx.stub.putState(purchaseRequestId, Buffer.from(stringify(sortKeysRecursive(purchaseRequest))));
        
        // Emit event
        ctx.stub.setEvent('PurchaseRequested', Buffer.from(JSON.stringify({
            eventType: 'PurchaseRequested',
            purchaseRequestId: purchaseRequestId,
            drcId: drcId,
            buyerId: buyerAppUserId,
            sellerId: sellerAppUserId,
            price: price,
            txId: ctx.stub.getTxID()
        })));

        return JSON.stringify(purchaseRequest);
    }

    // Approve Purchase Request (ULBs function)
    async ApprovePurchaseDRC(ctx, purchaseRequestId, verifiedBy) {
        const requestJSON = await ctx.stub.getState(purchaseRequestId);
        if (!requestJSON || requestJSON.length === 0) {
            throw new Error(`Purchase request ${purchaseRequestId} does not exist`);
        }

        const request = JSON.parse(requestJSON.toString());
        
        if (request.Status !== 'PENDING') {
            throw new Error(`Purchase request ${purchaseRequestId} cannot be approved. Current status: ${request.Status}`);
        }

        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();
        
        request.Status = 'APPROVED';
        request.VerifiedBy = verifiedBy;
        request.VerificationDate = isoTime;
        request.UpdatedAt = isoTime;

        await ctx.stub.putState(purchaseRequestId, Buffer.from(stringify(sortKeysRecursive(request))));
        
        // Emit event
        ctx.stub.setEvent('PurchaseApproved', Buffer.from(JSON.stringify({
            eventType: 'PurchaseApproved',
            purchaseRequestId: purchaseRequestId,
            drcId: request.DRCID,
            buyerId: request.BuyerAppUserId,
            sellerId: request.SellerAppUserId,
            price: request.Price,
            verifiedBy: verifiedBy,
            txId: ctx.stub.getTxID()
        })));

        return JSON.stringify(request);
    }

    // Reject Purchase Request (ULBs function)
    async RejectPurchaseDRC(ctx, purchaseRequestId, verifiedBy, rejectionReason) {
        const requestJSON = await ctx.stub.getState(purchaseRequestId);
        if (!requestJSON || requestJSON.length === 0) {
            throw new Error(`Purchase request ${purchaseRequestId} does not exist`);
        }

        const request = JSON.parse(requestJSON.toString());
        
        if (request.Status !== 'PENDING') {
            throw new Error(`Purchase request ${purchaseRequestId} cannot be rejected. Current status: ${request.Status}`);
        }

        const timestamp = ctx.stub.getTxTimestamp();
        const isoTime = new Date(timestamp.seconds.toNumber() * 1000).toISOString();
        
        request.Status = 'REJECTED';
        request.VerifiedBy = verifiedBy;
        request.VerificationDate = isoTime;
        request.RejectionReason = rejectionReason;
        request.UpdatedAt = isoTime;

        await ctx.stub.putState(purchaseRequestId, Buffer.from(stringify(sortKeysRecursive(request))));
        
        // Emit event
        ctx.stub.setEvent('PurchaseRejected', Buffer.from(JSON.stringify({
            eventType: 'PurchaseRejected',
            purchaseRequestId: purchaseRequestId,
            drcId: request.DRCID,
            buyerId: request.BuyerAppUserId,
            sellerId: request.SellerAppUserId,
            rejectionReason: rejectionReason,
            verifiedBy: verifiedBy,
            txId: ctx.stub.getTxID()
        })));

        return JSON.stringify(request);
    }

    // Read Purchase Request
    async ReadPurchaseRequest(ctx, purchaseRequestId) {
        const requestJSON = await ctx.stub.getState(purchaseRequestId);
        if (!requestJSON || requestJSON.length === 0) {
            throw new Error(`Purchase request ${purchaseRequestId} does not exist`);
        }
        return requestJSON.toString();
    }

    // Get Pending Purchase Requests
    async GetPendingPurchaseRequests(ctx) {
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
            if (record.docType === 'purchaseRequest' && record.Status === 'PENDING') {
                allResults.push(record);
            }
            result = await iterator.next();
        }
        await iterator.close();
        return JSON.stringify(allResults);
    }

    // Get All Purchase Requests
    async GetAllPurchaseRequests(ctx) {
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
            if (record.docType === 'purchaseRequest') {
                allResults.push(record);
            }
            result = await iterator.next();
        }
        await iterator.close();
        return JSON.stringify(allResults);
    }

    // Get Purchase Requests by Buyer
    async GetPurchaseRequestsByBuyer(ctx, buyerAppUserId) {
        const allRequests = JSON.parse(await this.GetAllPurchaseRequests(ctx));
        const filteredRequests = allRequests.filter(req => req.BuyerAppUserId === buyerAppUserId);
        return JSON.stringify(filteredRequests);
    }
}

module.exports = ApprovalContract;

