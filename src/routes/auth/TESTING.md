# Testing Guide for Authentication System

## Table of Contents
1. [Setup](#setup)
2. [Test Flow](#test-flow)
3. [Testing with cURL](#testing-with-curl)
4. [Testing with Postman](#testing-with-postman)
5. [Testing with JavaScript/Fetch](#testing-with-javascript)
6. [Testing Scenarios](#testing-scenarios)
7. [Security Testing](#security-testing)

---

## Setup

### Environment Variables
Make sure your `.env` file or Cloudflare Workers environment is configured:

```env
DATABASE_URL="postgresql://user:password@host:port/database?sslmode=require"
JWT_SECRET="your-super-secret-jwt-key-minimum-32-characters-long"
```

### Base URL
Replace `http://localhost:8787` with your actual API URL.

---

## Test Flow

### Complete Authentication Flow

```
1. Sign Up → Create new user account
2. Sign In → Get access & refresh tokens
3. Access Protected Route → Use access token
4. Refresh Token → Get new tokens before expiry
5. Get Sessions → View all active sessions
6. Logout → Revoke current session
```

---

## Testing with cURL

### 1. Sign Up (Create Account)

```bash
curl -X POST http://localhost:8787/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john@example.com",
    "name": "John Doe",
    "password": "SecurePassword123!",
    "avatar": "https://example.com/avatar.jpg"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "message": "User created successfully",
  "user": {
    "id": 1,
    "email": "john@example.com",
    "name": "John Doe",
    "role": "USER",
    "avatar": "https://example.com/avatar.jpg",
    "createdAt": "2025-11-18T10:00:00.000Z",
    "updatedAt": "2025-11-18T10:00:00.000Z"
  }
}
```

---

### 2. Sign In (Login)

```bash
curl -X POST http://localhost:8787/auth/signin \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john@example.com",
    "password": "SecurePassword123!"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "message": "Signed in successfully",
  "data": {
    "user": {
      "id": 1,
      "email": "john@example.com",
      "name": "John Doe",
      "role": "USER",
      "avatar": "https://example.com/avatar.jpg"
    },
    "tokens": {
      "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "accessTokenExpiresAt": "2025-11-18T10:15:00.000Z",
      "refreshTokenExpiresAt": "2025-11-25T10:00:00.000Z"
    }
  }
}
```

**Save the tokens:**
```bash
# Save tokens to environment variables for subsequent requests
export ACCESS_TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
export REFRESH_TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

---

### 3. Get Current User Profile (Protected)

```bash
curl -X GET http://localhost:8787/profile/me \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

**Expected Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "email": "john@example.com",
      "name": "John Doe",
      "role": "USER",
      "avatar": "https://example.com/avatar.jpg"
    }
  }
}
```

---

### 4. Update Profile (Protected)

```bash
curl -X PATCH http://localhost:8787/profile/me \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Smith",
    "avatar": "https://example.com/new-avatar.jpg"
  }'
```

---

### 5. Get All Sessions (Protected)

```bash
curl -X GET http://localhost:8787/auth/sessions \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

**Expected Response:**
```json
{
  "success": true,
  "data": {
    "sessions": [
      {
        "id": "uuid-here",
        "ipAddress": "192.168.1.1",
        "userAgent": "curl/7.68.0",
        "createdAt": "2025-11-18T10:00:00.000Z",
        "accessTokenExpiresAt": "2025-11-18T10:15:00.000Z",
        "refreshTokenExpiresAt": "2025-11-25T10:00:00.000Z",
        "isCurrent": true
      }
    ],
    "total": 1
  }
}
```

---

### 6. Refresh Tokens

```bash
curl -X POST http://localhost:8787/auth/refresh \
  -H "Content-Type: application/json" \
  -d "{
    \"refreshToken\": \"$REFRESH_TOKEN\"
  }"
```

**Expected Response:** New access and refresh tokens

---

### 7. Logout (Revoke Current Session)

```bash
curl -X POST http://localhost:8787/auth/logout \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

---

### 8. Logout All Devices

```bash
curl -X POST http://localhost:8787/auth/logout-all \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

---

### 9. Revoke Specific Session

```bash
curl -X DELETE http://localhost:8787/auth/sessions/SESSION_ID_HERE \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

---

### 10. Clean Up Expired Sessions

```bash
curl -X POST http://localhost:8787/auth/sessions/cleanup \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

---

## Testing with Postman

### Setup Environment Variables

1. Create a new environment in Postman
2. Add variables:
   - `BASE_URL`: `http://localhost:8787`
   - `ACCESS_TOKEN`: (will be set automatically)
   - `REFRESH_TOKEN`: (will be set automatically)

### Sign In Request with Token Extraction

**Request:**
```
POST {{BASE_URL}}/auth/signin
Content-Type: application/json

{
  "email": "john@example.com",
  "password": "SecurePassword123!"
}
```

**Tests Script (automatically saves tokens):**
```javascript
// Save tokens to environment variables
if (pm.response.code === 200) {
    const response = pm.response.json();
    pm.environment.set("ACCESS_TOKEN", response.data.tokens.accessToken);
    pm.environment.set("REFRESH_TOKEN", response.data.tokens.refreshToken);
    console.log("Tokens saved to environment");
}
```

### Protected Route Request

**Request:**
```
GET {{BASE_URL}}/profile/me
Authorization: Bearer {{ACCESS_TOKEN}}
```

---

## Testing with JavaScript/Fetch

### Complete Flow Example

```javascript
const BASE_URL = 'http://localhost:8787';

// 1. Sign Up
async function signUp() {
  const response = await fetch(`${BASE_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'test@example.com',
      name: 'Test User',
      password: 'SecurePassword123!'
    })
  });
  
  const data = await response.json();
  console.log('Sign Up:', data);
  return data;
}

// 2. Sign In
async function signIn() {
  const response = await fetch(`${BASE_URL}/auth/signin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'test@example.com',
      password: 'SecurePassword123!'
    })
  });
  
  const data = await response.json();
  console.log('Sign In:', data);
  return data.data.tokens;
}

// 3. Get Profile
async function getProfile(accessToken) {
  const response = await fetch(`${BASE_URL}/profile/me`, {
    headers: {
      'Authorization': `Bearer ${accessToken}`
    }
  });
  
  const data = await response.json();
  console.log('Profile:', data);
  return data;
}

// 4. Refresh Tokens
async function refreshTokens(refreshToken) {
  const response = await fetch(`${BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken })
  });
  
  const data = await response.json();
  console.log('Refresh:', data);
  return data.data.tokens;
}

// 5. Get Sessions
async function getSessions(accessToken) {
  const response = await fetch(`${BASE_URL}/auth/sessions`, {
    headers: {
      'Authorization': `Bearer ${accessToken}`
    }
  });
  
  const data = await response.json();
  console.log('Sessions:', data);
  return data;
}

// 6. Logout
async function logout(accessToken) {
  const response = await fetch(`${BASE_URL}/auth/logout`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`
    }
  });
  
  const data = await response.json();
  console.log('Logout:', data);
  return data;
}

// Run complete flow
async function runTests() {
  try {
    // Sign up
    await signUp();
    
    // Sign in and get tokens
    const tokens = await signIn();
    
    // Get profile
    await getProfile(tokens.accessToken);
    
    // Get sessions
    await getSessions(tokens.accessToken);
    
    // Refresh tokens
    const newTokens = await refreshTokens(tokens.refreshToken);
    
    // Logout
    await logout(newTokens.accessToken);
    
    console.log('All tests passed!');
  } catch (error) {
    console.error('Test failed:', error);
  }
}

// Run tests
runTests();
```

---

## Testing Scenarios

### 1. Invalid Credentials Test

```bash
curl -X POST http://localhost:8787/auth/signin \
  -H "Content-Type: application/json" \
  -d '{
    "email": "wrong@example.com",
    "password": "wrongpassword"
  }'
```

**Expected:** 401 Unauthorized

---

### 2. Duplicate Email Test

```bash
# Try signing up with existing email
curl -X POST http://localhost:8787/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john@example.com",
    "name": "Another User",
    "password": "password123"
  }'
```

**Expected:** 409 Conflict

---

### 3. Invalid Token Test

```bash
curl -X GET http://localhost:8787/profile/me \
  -H "Authorization: Bearer invalid-token-here"
```

**Expected:** 401 Unauthorized

---

### 4. Expired Token Test

```bash
# Use an old/expired access token
curl -X GET http://localhost:8787/profile/me \
  -H "Authorization: Bearer $EXPIRED_ACCESS_TOKEN"
```

**Expected:** 401 Unauthorized with message "Access token expired"

---

### 5. Revoked Session Test

```bash
# 1. Logout
curl -X POST http://localhost:8787/auth/logout \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# 2. Try using same token again
curl -X GET http://localhost:8787/profile/me \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

**Expected:** 401 Unauthorized with message "Session not found or has been revoked"

---

### 6. Multiple Sessions Test

```bash
# Login from multiple "devices"
# Device 1
curl -X POST http://localhost:8787/auth/signin \
  -H "Content-Type: application/json" \
  -H "User-Agent: Device1" \
  -d '{"email": "john@example.com", "password": "password123"}'

# Device 2
curl -X POST http://localhost:8787/auth/signin \
  -H "Content-Type: application/json" \
  -H "User-Agent: Device2" \
  -d '{"email": "john@example.com", "password": "password123"}'

# Check sessions (should see 2)
curl -X GET http://localhost:8787/auth/sessions \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

---

## Security Testing

### 1. Rate Limiting Test

```bash
# Send multiple rapid requests
for i in {1..10}; do
  curl -X POST http://localhost:8787/auth/signin \
    -H "Content-Type: application/json" \
    -d '{
      "email": "test@example.com",
      "password": "wrong"
    }'
  echo "Request $i"
done
```

**Expected:** After 5 attempts, you should receive 429 Too Many Requests

---

### 2. Token Replay Attack Test

```bash
# 1. Get tokens
TOKENS=$(curl -X POST http://localhost:8787/auth/signin \
  -H "Content-Type: application/json" \
  -d '{"email": "john@example.com", "password": "password123"}')

# 2. Use refresh token
curl -X POST http://localhost:8787/auth/refresh \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\": \"$REFRESH_TOKEN\"}"

# 3. Try using old refresh token again
curl -X POST http://localhost:8787/auth/refresh \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\": \"$REFRESH_TOKEN\"}"
```

**Expected:** Second refresh should fail (token rotation)

---

### 3. Authorization Test (Role-Based)

```bash
# Try accessing admin route with regular user token
curl -X GET http://localhost:8787/admin \
  -H "Authorization: Bearer $USER_ACCESS_TOKEN"
```

**Expected:** 403 Forbidden

---

## Automated Test Script

Create a file `test-auth.sh`:

```bash
#!/bin/bash

BASE_URL="http://localhost:8787"

echo "=== Testing Authentication System ==="

# 1. Sign Up
echo -e "\n1. Testing Sign Up..."
SIGNUP_RESPONSE=$(curl -s -X POST $BASE_URL/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test'$(date +%s)'@example.com",
    "name": "Test User",
    "password": "SecurePassword123!"
  }')
echo $SIGNUP_RESPONSE | jq .

EMAIL=$(echo $SIGNUP_RESPONSE | jq -r '.user.email')

# 2. Sign In
echo -e "\n2. Testing Sign In..."
SIGNIN_RESPONSE=$(curl -s -X POST $BASE_URL/auth/signin \
  -H "Content-Type: application/json" \
  -d '{
    "email": "'$EMAIL'",
    "password": "SecurePassword123!"
  }')
echo $SIGNIN_RESPONSE | jq .

ACCESS_TOKEN=$(echo $SIGNIN_RESPONSE | jq -r '.data.tokens.accessToken')
REFRESH_TOKEN=$(echo $SIGNIN_RESPONSE | jq -r '.data.tokens.refreshToken')

# 3. Get Profile
echo -e "\n3. Testing Get Profile..."
curl -s -X GET $BASE_URL/profile/me \
  -H "Authorization: Bearer $ACCESS_TOKEN" | jq .

# 4. Get Sessions
echo -e "\n4. Testing Get Sessions..."
curl -s -X GET $BASE_URL/auth/sessions \
  -H "Authorization: Bearer $ACCESS_TOKEN" | jq .

# 5. Refresh Token
echo -e "\n5. Testing Token Refresh..."
REFRESH_RESPONSE=$(curl -s -X POST $BASE_URL/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{"refreshToken": "'$REFRESH_TOKEN'"}')
echo $REFRESH_RESPONSE | jq .

NEW_ACCESS_TOKEN=$(echo $REFRESH_RESPONSE | jq -r '.data.tokens.accessToken')

# 6. Logout
echo -e "\n6. Testing Logout..."
curl -s -X POST $BASE_URL/auth/logout \
  -H "Authorization: Bearer $NEW_ACCESS_TOKEN" | jq .

echo -e "\n=== All Tests Completed ==="
```

Make it executable and run:
```bash
chmod +x test-auth.sh
./test-auth.sh
```

---

## Common Issues & Solutions

### Issue: "Session not found or has been revoked"
**Solution:** Token has been used after logout or session expired. Get new tokens via sign in.

### Issue: "Access token expired"
**Solution:** Use refresh token endpoint to get new access token.

### Issue: "Too many requests"
**Solution:** Wait for the rate limit window to reset (check X-RateLimit-Reset header).

### Issue: "Invalid email or password"
**Solution:** Verify credentials are correct and user exists.

---

## Performance Testing

### Load Test with Apache Bench

```bash
# Test 1000 requests with 10 concurrent connections
ab -n 1000 -c 10 -H "Authorization: Bearer $ACCESS_TOKEN" \
  http://localhost:8787/profile/me
```

### Load Test with wrk

```bash
wrk -t4 -c100 -d30s -H "Authorization: Bearer $ACCESS_TOKEN" \
  http://localhost:8787/profile/me
```

---

## Continuous Integration Testing

Example GitHub Actions workflow (`.github/workflows/test.yml`):

```yaml
name: API Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    
    steps:
      - uses: actions/checkout@v2
      
      - name: Setup Node.js
        uses: actions/setup-node@v2
        with:
          node-version: '18'
      
      - name: Install dependencies
        run: npm install
      
      - name: Run tests
        run: ./test-auth.sh
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}
          JWT_SECRET: ${{ secrets.JWT_SECRET }}
```

---

## Next Steps

1. **Integration Tests**: Write unit tests using Vitest or Jest
2. **E2E Tests**: Use Playwright or Cypress for end-to-end testing
3. **Security Audit**: Run OWASP ZAP or similar tools
4. **Performance Monitoring**: Implement logging and monitoring
5. **Documentation**: Keep API documentation updated

---

For more information, see the main [README.md](README.md).