#!/bin/bash
# Quick start script for blockchain explorer

echo "=========================================="
echo "Blockchain Explorer Quick Start"
echo "=========================================="

# Check if database exists
DB_EXISTS=$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='fabricexplorer'" 2>/dev/null)

if [ "$DB_EXISTS" != "1" ]; then
    echo "Database not found. Setting up database..."
    echo "You will be prompted for your sudo password."
    bash setup-database.sh
else
    echo "Database already exists. Skipping database setup."
fi

echo ""
echo "Starting blockchain explorer..."
echo "Access it at: http://localhost:8080"
echo "Username: exploreradmin"
echo "Password: exploreradminpw"
echo ""
echo "Press Ctrl+C to stop the explorer"
echo ""

npm start












