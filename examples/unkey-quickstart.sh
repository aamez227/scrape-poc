#!/bin/bash

# Quickstart script for scraping Unkey dashboard
# Make sure the server is running: npm start

# Configuration
EMAIL="your-email@example.com"
SERVER_URL="http://localhost:3000"
TARGET_URL="https://app.unkey.com/meher/apis"

echo "🚀 Starting Unkey scraping job..."

# Step 1: Start scraping job
RESPONSE=$(curl -s -X POST "$SERVER_URL/api/scrape" \
  -H "Content-Type: application/json" \
  -d "{
    \"url\": \"$TARGET_URL\",
    \"authConfig\": {
      \"type\": \"email_otp\",
      \"credentials\": {
        \"email\": \"$EMAIL\",
        \"otpMethod\": \"manual\",
        \"emailSelector\": \"input[name=\\\"email\\\"][type=\\\"email\\\"]\",
        \"otpSelector\": \"input[data-input-otp=\\\"true\\\"]\"
      }
    },
    \"options\": {
      \"sessionId\": \"unkey-session\"
    }
  }")

JOB_ID=$(echo $RESPONSE | grep -o '"jobId":"[^"]*' | cut -d'"' -f4)

if [ -z "$JOB_ID" ]; then
  echo "❌ Failed to start job. Response: $RESPONSE"
  exit 1
fi

echo "✅ Job started: $JOB_ID"
echo "📧 Check your email for the OTP code..."

# Step 2: Wait for user to enter OTP
read -p "Enter the 6-digit OTP code: " OTP

# Step 3: Submit OTP
OTP_RESPONSE=$(curl -s -X POST "$SERVER_URL/api/scrape/$JOB_ID/otp" \
  -H "Content-Type: application/json" \
  -d "{\"otp\": \"$OTP\"}")

echo "✅ OTP submitted. Waiting for job to complete..."

# Step 4: Poll for job completion
MAX_WAIT=60
WAITED=0
while [ $WAITED -lt $MAX_WAIT ]; do
  sleep 2
  WAITED=$((WAITED + 2))
  
  JOB_STATUS=$(curl -s "$SERVER_URL/api/scrape/$JOB_ID")
  STATUS=$(echo $JOB_STATUS | grep -o '"status":"[^"]*' | cut -d'"' -f4)
  
  if [ "$STATUS" = "completed" ]; then
    echo "✅ Job completed!"
    
    # Step 5: Download result
    echo "📥 Downloading result..."
    curl -s "$SERVER_URL/api/jobs/$JOB_ID/result/json" -o "unkey-result-$JOB_ID.json"
    echo "✅ Result saved to: unkey-result-$JOB_ID.json"
    
    exit 0
  elif [ "$STATUS" = "failed" ]; then
    echo "❌ Job failed. Check logs for details."
    echo "Job status: $JOB_STATUS"
    exit 1
  fi
  
  echo -n "."
done

echo ""
echo "⏱️  Timeout waiting for job completion. Check status manually:"
echo "curl $SERVER_URL/api/scrape/$JOB_ID"
