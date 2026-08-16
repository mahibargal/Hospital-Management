#!/bin/sh
set -e

echo "Running database migrations..."
node src/database/migrate.js

if [ "$RUN_SEED" = "true" ]; then
  echo "Running database seed..."
  node src/database/seed.js || echo "Seed skipped or failed (continuing startup)."
fi

echo "Starting API server..."
exec node src/server.js
