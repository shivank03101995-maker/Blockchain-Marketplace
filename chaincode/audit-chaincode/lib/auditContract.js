/*
 * Audit Contract
 * Read-only contract for Registrar to audit transactions and records
 */

'use strict';

const stringify = require('json-stringify-deterministic');
const sortKeysRecursive = require('sort-keys-recursive');
const { Contract } = require('fabric-contract-api');

class AuditContract extends Contract {

    // Initialize ledger with sample audit records
    async InitLedger(ctx) {
        const auditRecords = [
            {
                AuditID: 'AUDIT001',
                TransactionID: 'TX001',
                Channel: 'drc-marketplace',
                TransactionType: 'TRADE',
                Timestamp: new Date().toISOString(),
                Status: 'VERIFIED',
                Auditor: 'Registrar',
                Notes: 'Trade verified successfully',
                CreatedAt: new Date().toISOString()
            },
            {
                AuditID: 'AUDIT002',
                TransactionID: 'TX002',
                Channel: 'approval-channel',
                TransactionType: 'DRC_APPROVAL',
                Timestamp: new Date().toISOString(),
                Status: 'VERIFIED',
                Auditor: 'Registrar',
                Notes: 'DRC approval verified',
                CreatedAt: new Date().toISOString()
            }
        ];

        for (const record of auditRecords) {
            record.docType = 'audit';
            await ctx.stub.putState(record.AuditID, Buffer.from(stringify(sortKeysRecursive(record))));
        }
    }

    // Create audit record (read-only, but can log audit events)
    async CreateAuditRecord(ctx, auditId, transactionId, channel, transactionType, notes) {
        const exists = await this.AuditRecordExists(ctx, auditId);
        if (exists) {
            throw new Error(`The audit record ${auditId} already exists`);
        }

        const auditRecord = {
            AuditID: auditId,
            TransactionID: transactionId,
            Channel: channel,
            TransactionType: transactionType,
            Timestamp: new Date().toISOString(),
            Status: 'VERIFIED',
            Auditor: 'Registrar',
            Notes: notes,
            CreatedAt: new Date().toISOString(),
            docType: 'audit'
        };

        await ctx.stub.putState(auditId, Buffer.from(stringify(sortKeysRecursive(auditRecord))));
        return JSON.stringify(auditRecord);
    }

    // Read an audit record
    async ReadAuditRecord(ctx, auditId) {
        const auditJSON = await ctx.stub.getState(auditId);
        if (!auditJSON || auditJSON.length === 0) {
            throw new Error(`The audit record ${auditId} does not exist`);
        }
        return auditJSON.toString();
    }

    // Get all audit records
    async GetAllAuditRecords(ctx) {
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
            if (record.docType === 'audit') {
                allResults.push(record);
            }
            result = await iterator.next();
        }
        await iterator.close();
        return JSON.stringify(allResults);
    }

    // Get audit records by channel
    async GetAuditRecordsByChannel(ctx, channel) {
        const allRecords = JSON.parse(await this.GetAllAuditRecords(ctx));
        const filteredRecords = allRecords.filter(record => record.Channel === channel);
        return JSON.stringify(filteredRecords);
    }

    // Get audit records by transaction type
    async GetAuditRecordsByType(ctx, transactionType) {
        const allRecords = JSON.parse(await this.GetAllAuditRecords(ctx));
        const filteredRecords = allRecords.filter(record => record.TransactionType === transactionType);
        return JSON.stringify(filteredRecords);
    }

    // Get audit records by status
    async GetAuditRecordsByStatus(ctx, status) {
        const allRecords = JSON.parse(await this.GetAllAuditRecords(ctx));
        const filteredRecords = allRecords.filter(record => record.Status === status);
        return JSON.stringify(filteredRecords);
    }

    // Get audit records by transaction ID
    async GetAuditRecordsByTransactionID(ctx, transactionId) {
        const allRecords = JSON.parse(await this.GetAllAuditRecords(ctx));
        const filteredRecords = allRecords.filter(record => record.TransactionID === transactionId);
        return JSON.stringify(filteredRecords);
    }

    // Get audit history for a specific transaction
    async GetTransactionHistory(ctx, transactionId) {
        return await this.GetAuditRecordsByTransactionID(ctx, transactionId);
    }

    // Query audit records by date range (using timestamp)
    async GetAuditRecordsByDateRange(ctx, startDate, endDate) {
        const allRecords = JSON.parse(await this.GetAllAuditRecords(ctx));
        const start = new Date(startDate);
        const end = new Date(endDate);
        const filteredRecords = allRecords.filter(record => {
            const recordDate = new Date(record.Timestamp);
            return recordDate >= start && recordDate <= end;
        });
        return JSON.stringify(filteredRecords);
    }

    // Get audit statistics
    async GetAuditStatistics(ctx) {
        const allRecords = JSON.parse(await this.GetAllAuditRecords(ctx));
        const stats = {
            totalRecords: allRecords.length,
            byChannel: {},
            byType: {},
            byStatus: {}
        };

        allRecords.forEach(record => {
            // Count by channel
            stats.byChannel[record.Channel] = (stats.byChannel[record.Channel] || 0) + 1;
            // Count by type
            stats.byType[record.TransactionType] = (stats.byType[record.TransactionType] || 0) + 1;
            // Count by status
            stats.byStatus[record.Status] = (stats.byStatus[record.Status] || 0) + 1;
        });

        return JSON.stringify(stats);
    }

    // Check if audit record exists
    async AuditRecordExists(ctx, auditId) {
        const auditJSON = await ctx.stub.getState(auditId);
        return auditJSON && auditJSON.length > 0;
    }

    // Note: No delete or update functions as this is read-only audit contract
    // Registrar can only create and read audit records
}

module.exports = AuditContract;

