#!/bin/bash
# Quick script to stop all DRC Marketplace services

echo "🛑 Stopping DRC Marketplace services..."

# Kill processes on specific ports
for port in 3000 5173 8080; do
    pid=$(lsof -ti:$port 2>/dev/null)
    if [ ! -z "$pid" ]; then
        echo "   Stopping process on port $port (PID: $pid)"
        kill -9 $pid 2>/dev/null
    fi
done

# Kill by process name
pkill -f "node.*server.js" 2>/dev/null
pkill -f "node.*startup.js" 2>/dev/null
pkill -f "node.*eventListener.js" 2>/dev/null
pkill -f "vite" 2>/dev/null

sleep 1

echo "✅ All services stopped"


