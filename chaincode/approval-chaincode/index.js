/*
 * Approval Chaincode
 * DRC Issuance and Approval Chaincode for approval-channel
 */

'use strict';

const approvalContract = require('./lib/approvalContract');

module.exports.ApprovalContract = approvalContract;
module.exports.contracts = [approvalContract];


