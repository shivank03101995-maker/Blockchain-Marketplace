# Audit Chaincode

## Overview
This chaincode provides read-only audit functionality for the audit-channel. Registrar can create audit records and query transaction history across all channels.

## Channel
- **Channel**: audit-channel
- **Organizations**: MPSEDC, Registrar

## Functions

### Audit Record Management
- `CreateAuditRecord(auditId, transactionId, channel, transactionType, notes)` - Create an audit record
- `ReadAuditRecord(auditId)` - Read audit record details

### Query Functions (Read-only)
- `GetAllAuditRecords()` - Get all audit records
- `GetAuditRecordsByChannel(channel)` - Get audit records by channel name
- `GetAuditRecordsByType(transactionType)` - Get audit records by transaction type
- `GetAuditRecordsByStatus(status)` - Get audit records by status
- `GetAuditRecordsByTransactionID(transactionId)` - Get audit records for a specific transaction
- `GetTransactionHistory(transactionId)` - Get complete history for a transaction
- `GetAuditRecordsByDateRange(startDate, endDate)` - Get audit records within date range
- `GetAuditStatistics()` - Get audit statistics summary
- `AuditRecordExists(auditId)` - Check if audit record exists

## Transaction Types
- TRADE - Trading transactions
- DRC_APPROVAL - DRC approval transactions
- DRC_ISSUANCE - DRC issuance transactions
- DRC_REJECTION - DRC rejection transactions

## Usage
```bash
# Initialize ledger
peer chaincode invoke -C audit-channel -n audit -c '{"function":"InitLedger","Args":[]}'

# Create an audit record
peer chaincode invoke -C audit-channel -n audit -c '{"function":"CreateAuditRecord","Args":["AUDIT003","TX003","drc-marketplace","TRADE","Trade executed successfully"]}'

# Get audit statistics
peer chaincode query -C audit-channel -n audit -c '{"function":"GetAuditStatistics","Args":[]}'

# Get audit records by channel
peer chaincode query -C audit-channel -n audit -c '{"function":"GetAuditRecordsByChannel","Args":["drc-marketplace"]}'
```

## Note
This is a read-only audit contract. Registrar can only create and read audit records, not modify or delete them.


