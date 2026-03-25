#!/usr/bin/env bash
#
# Script to create all three channels: drc-marketplace, approval-channel, and audit-channel
#

cd "$(dirname "$0")"
. scripts/utils.sh

infoln "Creating all channels for DRC Marketplace Network..."

# Create drc-marketplace channel
infoln "=========================================="
infoln "Creating drc-marketplace channel"
infoln "=========================================="
./scripts/createChannel.sh drc-marketplace

# Create approval-channel
infoln "=========================================="
infoln "Creating approval-channel"
infoln "=========================================="
./scripts/createChannel.sh approval-channel

# Create audit-channel
infoln "=========================================="
infoln "Creating audit-channel"
infoln "=========================================="
./scripts/createChannel.sh audit-channel

successln "All channels created successfully!"
infoln ""
infoln "Channel Summary:"
infoln "  - drc-marketplace: MPSEDC, DTCP, ULBs, Marketplace"
infoln "  - approval-channel: MPSEDC, DTCP, ULBs"
infoln "  - audit-channel: MPSEDC, Registrar"

