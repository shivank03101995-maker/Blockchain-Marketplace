#!/bin/bash
# Database setup script for blockchain explorer
# Run this script with: bash setup-database.sh

echo "Setting up PostgreSQL database for blockchain explorer..."

# Create user if it doesn't exist
sudo -u postgres psql -c "CREATE USER hppoc WITH PASSWORD 'password';" 2>/dev/null || echo "User hppoc may already exist"

# Drop and create database
sudo -u postgres psql -c "DROP DATABASE IF EXISTS fabricexplorer;"
sudo -u postgres psql -c "CREATE DATABASE fabricexplorer OWNER hppoc;"

# Run schema setup
cd app/persistence/fabric/postgreSQL/db
sudo -u postgres psql -v dbname=fabricexplorer -v user=hppoc -v passwd="'password'" -f ./explorerpg.sql
sudo -u postgres psql -v dbname=fabricexplorer -v user=hppoc -v passwd="'password'" -f ./updatepg.sql

echo "Database setup complete!"
echo "Database: fabricexplorer"
echo "User: hppoc"
echo "Password: password"
