#!/bin/bash

# imports  
. scripts/envVar.sh
. scripts/utils.sh

CHANNEL_NAME="$1"
DELAY="$2"
MAX_RETRY="$3"
VERBOSE="$4"
: ${CHANNEL_NAME:="mychannel"}
: ${DELAY:="3"}
: ${MAX_RETRY:="5"}
: ${VERBOSE:="false"}

if [ ! -d "channel-artifacts" ]; then
	mkdir channel-artifacts
fi

createChannelGenesisBlock() {
	which configtxgen
	if [ "$?" -ne 0 ]; then
		fatalln "configtxgen tool not found."
	fi
	# Determine profile based on channel name
	PROFILE="TwoOrgsApplicationGenesis"
	if [ "$CHANNEL_NAME" == "drc-marketplace" ]; then
		PROFILE="DRCMarketplaceChannel"
	elif [ "$CHANNEL_NAME" == "approval-channel" ]; then
		PROFILE="ApprovalChannel"
	elif [ "$CHANNEL_NAME" == "audit-channel" ]; then
		PROFILE="AuditChannel"
	fi
	set -x
	configtxgen -profile $PROFILE -outputBlock ./channel-artifacts/${CHANNEL_NAME}.block -channelID $CHANNEL_NAME
	res=$?
	{ set +x; } 2>/dev/null
  verifyResult $res "Failed to generate channel configuration transaction..."
}

createChannel() {
	# Use dtcp (1) for DRC Marketplace channels, org1 for default
	if [ "$CHANNEL_NAME" == "drc-marketplace" ] || [ "$CHANNEL_NAME" == "approval-channel" ] || [ "$CHANNEL_NAME" == "audit-channel" ]; then
		setGlobals dtcp
	else
		setGlobals 1
	fi
	# Poll in case the raft leader is not set yet
	local rc=1
	local COUNTER=1
	while [ $rc -ne 0 -a $COUNTER -lt $MAX_RETRY ] ; do
		sleep $DELAY
		set -x
		osnadmin channel join --channelID $CHANNEL_NAME --config-block ./channel-artifacts/${CHANNEL_NAME}.block -o localhost:7053 --ca-file "$ORDERER_CA" --client-cert "$ORDERER_ADMIN_TLS_SIGN_CERT" --client-key "$ORDERER_ADMIN_TLS_PRIVATE_KEY" >&log.txt
		res=$?
		{ set +x; } 2>/dev/null
		let rc=$res
		COUNTER=$(expr $COUNTER + 1)
	done
	cat log.txt
	verifyResult $res "Channel creation failed"
}

# joinChannel ORG
joinChannel() {
  FABRIC_CFG_PATH=$PWD/../config/
  ORG=$1
  setGlobals $ORG
	local rc=1
	local COUNTER=1
	## Sometimes Join takes time, hence retry
	while [ $rc -ne 0 -a $COUNTER -lt $MAX_RETRY ] ; do
    sleep $DELAY
    set -x
    peer channel join -b $BLOCKFILE >&log.txt
    res=$?
    { set +x; } 2>/dev/null
		let rc=$res
		COUNTER=$(expr $COUNTER + 1)
	done
	cat log.txt
	verifyResult $res "After $MAX_RETRY attempts, peer has failed to join channel '$CHANNEL_NAME' "
}

setAnchorPeer() {
  ORG=$1
  docker exec cli ./scripts/setAnchorPeer.sh $ORG $CHANNEL_NAME 
}

FABRIC_CFG_PATH=${PWD}/configtx

## Create channel genesis block
infoln "Generating channel genesis block '${CHANNEL_NAME}.block'"
createChannelGenesisBlock

FABRIC_CFG_PATH=$PWD/../config/
BLOCKFILE="./channel-artifacts/${CHANNEL_NAME}.block"

## Create channel
infoln "Creating channel ${CHANNEL_NAME}"
createChannel
successln "Channel '$CHANNEL_NAME' created"

## Join all the peers to the channel based on channel name
if [ "$CHANNEL_NAME" == "drc-marketplace" ]; then
	infoln "Joining DTCP peer to the channel..."
	joinChannel dtcp
	infoln "Joining ULBs peer to the channel..."
	joinChannel ulbs
	infoln "Joining Marketplace peer to the channel..."
	joinChannel marketplace
	infoln "Setting anchor peer for DTCP..."
	setAnchorPeer dtcp
	infoln "Setting anchor peer for ULBs..."
	setAnchorPeer ulbs
	infoln "Setting anchor peer for Marketplace..."
	setAnchorPeer marketplace
elif [ "$CHANNEL_NAME" == "approval-channel" ]; then
	infoln "Joining DTCP peer to the channel..."
	joinChannel dtcp
	infoln "Joining ULBs peer to the channel..."
	joinChannel ulbs
	infoln "Setting anchor peer for DTCP..."
	setAnchorPeer dtcp
	infoln "Setting anchor peer for ULBs..."
	setAnchorPeer ulbs
elif [ "$CHANNEL_NAME" == "audit-channel" ]; then
	infoln "Joining DTCP peer to the channel..."
	joinChannel dtcp
	infoln "Joining Registrar peer to the channel..."
	joinChannel registrar
	infoln "Setting anchor peer for DTCP..."
	setAnchorPeer dtcp
	infoln "Setting anchor peer for Registrar..."
	setAnchorPeer registrar
else
	# Default behavior for other channels
	infoln "Joining org1 peer to the channel..."
	joinChannel 1
	infoln "Joining org2 peer to the channel..."
	joinChannel 2
	infoln "Setting anchor peer for org1..."
	setAnchorPeer 1
	infoln "Setting anchor peer for org2..."
	setAnchorPeer 2
fi

successln "Channel '$CHANNEL_NAME' joined"
