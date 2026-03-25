# DRC Marketplace Chaincode

## Overview
This chaincode handles trading execution for the drc-marketplace channel. It manages DRC token trades between sellers (DTCP, ULBs) and buyers (Marketplace).

## Channel
- **Channel**: drc-marketplace
- **Organizations**: MPSEDC, DTCP, ULBs, Marketplace

## Functions

### Trade Management
- `CreateTrade(tradeId, drcTokenId, seller, buyer, price, quantity)` - Create a new trade
- `ReadTrade(tradeId)` - Read trade details
- `UpdateTradeStatus(tradeId, status)` - Update trade status
- `ExecuteTrade(tradeId)` - Execute a trade (transfer DRC tokens)
- `DeleteTrade(tradeId)` - Delete a trade

### Query Functions
- `GetAllTrades()` - Get all trades
- `GetTradesByStatus(status)` - Get trades by status (PENDING, EXECUTING, COMPLETED, CANCELLED, FAILED)
- `GetTradesBySeller(seller)` - Get trades by seller organization
- `GetTradesByBuyer(buyer)` - Get trades by buyer organization
- `TradeExists(tradeId)` - Check if trade exists

## Trade Status Flow
1. PENDING - Trade created, awaiting execution
2. EXECUTING - Trade is being processed
3. COMPLETED - Trade successfully executed
4. CANCELLED - Trade cancelled
5. FAILED - Trade execution failed

## Usage
```bash
# Initialize ledger
peer chaincode invoke -C drc-marketplace -n marketplace -c '{"function":"InitLedger","Args":[]}'

# Create a trade
peer chaincode invoke -C drc-marketplace -n marketplace -c '{"function":"CreateTrade","Args":["TRADE003","DRC003","DTCP","Marketplace","1500","20"]}'

# Execute a trade
peer chaincode invoke -C drc-marketplace -n marketplace -c '{"function":"ExecuteTrade","Args":["TRADE003"]}'

# Query all trades
peer chaincode query -C drc-marketplace -n marketplace -c '{"function":"GetAllTrades","Args":[]}'
```


