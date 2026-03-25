/*
 * Audit Chaincode
 * Read-only Audit Chaincode for audit-channel
 */

'use strict';

const auditContract = require('./lib/auditContract');

module.exports.AuditContract = auditContract;
module.exports.contracts = [auditContract];

