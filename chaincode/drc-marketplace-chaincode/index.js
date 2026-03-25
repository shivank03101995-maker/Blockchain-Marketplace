/*
 * DRC Marketplace Chaincode
 * Trading Execution Chaincode for drc-marketplace channel
 */

'use strict';

const marketplaceContract = require('./lib/marketplaceContract');

module.exports.MarketplaceContract = marketplaceContract;
module.exports.contracts = [marketplaceContract];


