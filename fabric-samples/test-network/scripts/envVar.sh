#!/bin/bash
#
# Copyright IBM Corp All Rights Reserved
#
# SPDX-License-Identifier: Apache-2.0
#

# This is a collection of bash functions used by different scripts

# imports
. scripts/utils.sh

export CORE_PEER_TLS_ENABLED=true
export ORDERER_CA=${PWD}/organizations/ordererOrganizations/mpsedc.example.com/orderers/orderer.mpsedc.example.com/msp/tlscacerts/tlsca.mpsedc.example.com-cert.pem
export PEER0_ORG1_CA=${PWD}/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt
export PEER0_ORG2_CA=${PWD}/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt
export PEER0_ORG3_CA=${PWD}/organizations/peerOrganizations/org3.example.com/peers/peer0.org3.example.com/tls/ca.crt
export PEER0_DTCP_CA=${PWD}/organizations/peerOrganizations/dtcp.example.com/peers/peer0.dtcp.example.com/tls/ca.crt
export PEER0_ULBS_CA=${PWD}/organizations/peerOrganizations/ulbs.example.com/peers/peer0.ulbs.example.com/tls/ca.crt
export PEER0_REGISTRAR_CA=${PWD}/organizations/peerOrganizations/registrar.example.com/peers/peer0.registrar.example.com/tls/ca.crt
export PEER0_MARKETPLACE_CA=${PWD}/organizations/peerOrganizations/marketplace.example.com/peers/peer0.marketplace.example.com/tls/ca.crt
export ORDERER_ADMIN_TLS_SIGN_CERT=${PWD}/organizations/ordererOrganizations/mpsedc.example.com/orderers/orderer.mpsedc.example.com/tls/server.crt
export ORDERER_ADMIN_TLS_PRIVATE_KEY=${PWD}/organizations/ordererOrganizations/mpsedc.example.com/orderers/orderer.mpsedc.example.com/tls/server.key

# Set environment variables for the peer org
setGlobals() {
  local USING_ORG=""
  if [ -z "$OVERRIDE_ORG" ]; then
    USING_ORG=$1
  else
    USING_ORG="${OVERRIDE_ORG}"
  fi
  infoln "Using organization ${USING_ORG}"
  # Support both numeric IDs and organization names
  if [ "$USING_ORG" == "dtcp" ] || [ "$USING_ORG" == "1" ] || [ $USING_ORG -eq 1 ] 2>/dev/null; then
    export CORE_PEER_LOCALMSPID="DTCPMSP"
    export CORE_PEER_TLS_ROOTCERT_FILE=$PEER0_DTCP_CA
    export CORE_PEER_MSPCONFIGPATH=${PWD}/organizations/peerOrganizations/dtcp.example.com/users/Admin@dtcp.example.com/msp
    export CORE_PEER_ADDRESS=localhost:7051
  elif [ "$USING_ORG" == "ulbs" ] || [ "$USING_ORG" == "2" ] || [ $USING_ORG -eq 2 ] 2>/dev/null; then
    export CORE_PEER_LOCALMSPID="ULBsMSP"
    export CORE_PEER_TLS_ROOTCERT_FILE=$PEER0_ULBS_CA
    export CORE_PEER_MSPCONFIGPATH=${PWD}/organizations/peerOrganizations/ulbs.example.com/users/Admin@ulbs.example.com/msp
    export CORE_PEER_ADDRESS=localhost:8051
  elif [ "$USING_ORG" == "registrar" ] || [ "$USING_ORG" == "3" ] || [ $USING_ORG -eq 3 ] 2>/dev/null; then
    export CORE_PEER_LOCALMSPID="RegistrarMSP"
    export CORE_PEER_TLS_ROOTCERT_FILE=$PEER0_REGISTRAR_CA
    export CORE_PEER_MSPCONFIGPATH=${PWD}/organizations/peerOrganizations/registrar.example.com/users/Admin@registrar.example.com/msp
    export CORE_PEER_ADDRESS=localhost:9051
  elif [ "$USING_ORG" == "marketplace" ] || [ "$USING_ORG" == "4" ] || [ $USING_ORG -eq 4 ] 2>/dev/null; then
    export CORE_PEER_LOCALMSPID="MarketplaceMSP"
    export CORE_PEER_TLS_ROOTCERT_FILE=$PEER0_MARKETPLACE_CA
    export CORE_PEER_MSPCONFIGPATH=${PWD}/organizations/peerOrganizations/marketplace.example.com/users/Admin@marketplace.example.com/msp
    export CORE_PEER_ADDRESS=localhost:10051
  elif [ "$USING_ORG" == "mpsedc" ] || [ "$USING_ORG" == "0" ] || [ $USING_ORG -eq 0 ] 2>/dev/null; then
    export CORE_PEER_LOCALMSPID="MPSEDCMSP"
    export CORE_PEER_TLS_ROOTCERT_FILE=$ORDERER_CA
    export CORE_PEER_MSPCONFIGPATH=${PWD}/organizations/ordererOrganizations/mpsedc.example.com/users/Admin@mpsedc.example.com/msp
    export CORE_PEER_ADDRESS=localhost:11051
  # Fallback to default org1/org2/org3 for backward compatibility
  elif [ "$USING_ORG" == "org1" ] || [ $USING_ORG -eq 1 ] 2>/dev/null; then
    export CORE_PEER_LOCALMSPID="Org1MSP"
    export CORE_PEER_TLS_ROOTCERT_FILE=$PEER0_ORG1_CA
    export CORE_PEER_MSPCONFIGPATH=${PWD}/organizations/peerOrganizations/org1.example.com/users/Admin@org1.example.com/msp
    export CORE_PEER_ADDRESS=localhost:7051
  elif [ "$USING_ORG" == "org2" ] || [ $USING_ORG -eq 2 ] 2>/dev/null; then
    export CORE_PEER_LOCALMSPID="Org2MSP"
    export CORE_PEER_TLS_ROOTCERT_FILE=$PEER0_ORG2_CA
    export CORE_PEER_MSPCONFIGPATH=${PWD}/organizations/peerOrganizations/org2.example.com/users/Admin@org2.example.com/msp
    export CORE_PEER_ADDRESS=localhost:9051
  elif [ "$USING_ORG" == "org3" ] || [ $USING_ORG -eq 3 ] 2>/dev/null; then
    export CORE_PEER_LOCALMSPID="Org3MSP"
    export CORE_PEER_TLS_ROOTCERT_FILE=$PEER0_ORG3_CA
    export CORE_PEER_MSPCONFIGPATH=${PWD}/organizations/peerOrganizations/org3.example.com/users/Admin@org3.example.com/msp
    export CORE_PEER_ADDRESS=localhost:11051
  else
    errorln "ORG Unknown: ${USING_ORG}"
  fi

  if [ "$VERBOSE" == "true" ]; then
    env | grep CORE
  fi
}

# Set environment variables for use in the CLI container 
setGlobalsCLI() {
  setGlobals $1

  local USING_ORG=""
  if [ -z "$OVERRIDE_ORG" ]; then
    USING_ORG=$1
  else
    USING_ORG="${OVERRIDE_ORG}"
  fi
  if [ "$USING_ORG" == "dtcp" ] || [ "$USING_ORG" == "1" ] || [ $USING_ORG -eq 1 ] 2>/dev/null; then
    export CORE_PEER_ADDRESS=peer0.dtcp.example.com:7051
  elif [ "$USING_ORG" == "ulbs" ] || [ "$USING_ORG" == "2" ] || [ $USING_ORG -eq 2 ] 2>/dev/null; then
    export CORE_PEER_ADDRESS=peer0.ulbs.example.com:8051
  elif [ "$USING_ORG" == "registrar" ] || [ "$USING_ORG" == "3" ] || [ $USING_ORG -eq 3 ] 2>/dev/null; then
    export CORE_PEER_ADDRESS=peer0.registrar.example.com:9051
  elif [ "$USING_ORG" == "marketplace" ] || [ "$USING_ORG" == "4" ] || [ $USING_ORG -eq 4 ] 2>/dev/null; then
    export CORE_PEER_ADDRESS=peer0.marketplace.example.com:10051
  elif [ "$USING_ORG" == "org1" ] || [ $USING_ORG -eq 1 ] 2>/dev/null; then
    export CORE_PEER_ADDRESS=peer0.org1.example.com:7051
  elif [ "$USING_ORG" == "org2" ] || [ $USING_ORG -eq 2 ] 2>/dev/null; then
    export CORE_PEER_ADDRESS=peer0.org2.example.com:9051
  elif [ "$USING_ORG" == "org3" ] || [ $USING_ORG -eq 3 ] 2>/dev/null; then
    export CORE_PEER_ADDRESS=peer0.org3.example.com:11051
  else
    errorln "ORG Unknown: ${USING_ORG}"
  fi
}

# parsePeerConnectionParameters $@
# Helper function that sets the peer connection parameters for a chaincode
# operation
parsePeerConnectionParameters() {
  PEER_CONN_PARMS=()
  PEERS=""
  while [ "$#" -gt 0 ]; do
    ORG=$1
    setGlobals $ORG
    
    # Determine peer name and CA variable based on organization
    # Use Docker container names for peer addresses (needed for chaincode commit/invoke)
    if [ "$ORG" == "dtcp" ] || [ "$ORG" == "1" ] || [ $ORG -eq 1 ] 2>/dev/null; then
      PEER="peer0.dtcp.example.com"
      PEER_ADDRESS="peer0.dtcp.example.com:7051"
      CA_VAR="PEER0_DTCP_CA"
    elif [ "$ORG" == "ulbs" ] || [ "$ORG" == "2" ] || [ $ORG -eq 2 ] 2>/dev/null; then
      PEER="peer0.ulbs.example.com"
      PEER_ADDRESS="peer0.ulbs.example.com:8051"
      CA_VAR="PEER0_ULBS_CA"
    elif [ "$ORG" == "registrar" ] || [ "$ORG" == "3" ] || [ $ORG -eq 3 ] 2>/dev/null; then
      PEER="peer0.registrar.example.com"
      PEER_ADDRESS="peer0.registrar.example.com:9051"
      CA_VAR="PEER0_REGISTRAR_CA"
    elif [ "$ORG" == "marketplace" ] || [ "$ORG" == "4" ] || [ $ORG -eq 4 ] 2>/dev/null; then
      PEER="peer0.marketplace.example.com"
      PEER_ADDRESS="peer0.marketplace.example.com:10051"
      CA_VAR="PEER0_MARKETPLACE_CA"
    elif [ "$ORG" == "org1" ] || [ $ORG -eq 1 ] 2>/dev/null; then
      PEER="peer0.org1.example.com"
      PEER_ADDRESS="peer0.org1.example.com:7051"
      CA_VAR="PEER0_ORG1_CA"
    elif [ "$ORG" == "org2" ] || [ $ORG -eq 2 ] 2>/dev/null; then
      PEER="peer0.org2.example.com"
      PEER_ADDRESS="peer0.org2.example.com:9051"
      CA_VAR="PEER0_ORG2_CA"
    elif [ "$ORG" == "org3" ] || [ $ORG -eq 3 ] 2>/dev/null; then
      PEER="peer0.org3.example.com"
      PEER_ADDRESS="peer0.org3.example.com:11051"
      CA_VAR="PEER0_ORG3_CA"
    else
      errorln "ORG Unknown in parsePeerConnectionParameters: ${ORG}"
      exit 1
    fi
    
    ## Set peer addresses
    if [ -z "$PEERS" ]
    then
	PEERS="$PEER"
    else
	PEERS="$PEERS $PEER"
    fi
    PEER_CONN_PARMS=("${PEER_CONN_PARMS[@]}" --peerAddresses $PEER_ADDRESS)
    ## Set path to TLS certificate
    TLSINFO=(--tlsRootCertFiles "${!CA_VAR}")
    PEER_CONN_PARMS=("${PEER_CONN_PARMS[@]}" "${TLSINFO[@]}")
    # shift by one to get to the next organization
    shift
  done
}

verifyResult() {
  if [ $1 -ne 0 ]; then
    fatalln "$2"
  fi
}
