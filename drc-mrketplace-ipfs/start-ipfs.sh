#!/bin/bash
# Script to start IPFS daemon if not running
# Note: Gateway port is set to 8081 to avoid conflict with blockchain explorer on 8080

if pgrep -x "ipfs" > /dev/null; then
    echo "✅ IPFS daemon is already running"
    ipfs id | head -3
    echo ""
    echo "IPFS Gateway: http://localhost:8081"
    echo "IPFS API: http://localhost:5001"
else
    echo "🚀 Starting IPFS daemon..."
    echo "📝 Configuring gateway port to 8081 (to avoid conflict with blockchain explorer on 8080)..."
    
    # Set gateway port to 8081 if not already set
    CURRENT_GATEWAY=$(ipfs config Addresses.Gateway 2>/dev/null)
    if [ "$CURRENT_GATEWAY" != "/ip4/127.0.0.1/tcp/8081" ]; then
        ipfs config Addresses.Gateway /ip4/127.0.0.1/tcp/8081
        echo "✅ Gateway port configured to 8081"
    fi
    
    # Start IPFS daemon in background
    ipfs daemon > /tmp/ipfs.log 2>&1 &
    IPFS_PID=$!
    
    # Wait for IPFS to start
    sleep 5
    
    if pgrep -x "ipfs" > /dev/null; then
        echo "✅ IPFS daemon started successfully"
        echo ""
        echo "IPFS Gateway: http://localhost:8081"
        echo "IPFS API: http://localhost:5001"
        echo "WebUI: http://127.0.0.1:5001/webui"
        echo ""
        echo "Logs: tail -f /tmp/ipfs.log"
    else
        echo "❌ Failed to start IPFS daemon"
        echo "Check logs: cat /tmp/ipfs.log"
        echo "Please start it manually: ipfs daemon"
        exit 1
    fi
fi

