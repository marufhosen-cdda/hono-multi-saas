# Authentication System Documentation

## Overview

This is a comprehensive JWT-based authentication system built with Hono framework for Cloudflare Workers. It includes:

- **User Registration & Login**
- **JWT Access & Refresh Tokens**
- **Token Rotation** (secure refresh mechanism)
- **Session Management** (multiple device support)
- **Protected Routes Middleware**
- **Role-Based Access Control (RBAC)**
- **Session Revocation** (logout, logout all devices)

---

## Features

### 1. **Authentication Flow**
- User signs up with email, name, and password
- Password is hashed using SHA-256 (Web Crypto API)
- User signs in and receives:
  - Access Token (15 minutes)
  - Refresh Token (7 days)
- Session is created with IP address and user agent tracking

### 2. **Token Rotation**
- Refresh tokens can be used to generate new access and refresh tokens
- Old tokens are replaced with new ones (rotation)
- Provides security against token replay attacks

### 3. **Session Management**
- Users can view all active sessions
- Logout from current device
- Logout from all devices
- Revoke specific sessions
- Clean up expired sessions

### 4. **Protected Routes**
- `authMiddleware` - Requires valid access token
- `optionalAuthMiddleware` - Optionally authenticates if token present
- `requireRole()` - Restricts access based on user roles

---

## API Endpoints

### Public Routes (No Authentication)

#### 1. Health Check
```http
GET /
```

**Response:**
```json
{
  "success": true,
  "message": "API is running",
  "timestamp": "2025-11-18T10:00:00.000Z",
  "version": "1.0.0"
}
```

---

#### 2. Sign Up
```http
POST /auth/signup
Content-Type: application/json

{
  "email": "user@example.com",
  "name": "John Doe",
  "password": "password123",
  "avatar": "https://example.com/avatar.jpg" // optional
}
```

**Response:**
```json
{
  "success": true,
  "message": "User created successfully",
  "user": {
    "id": 1,
    "email": "user@example.com",
    "name": "John Doe",
    "role": "USER",
    "avatar": "https://example.com/avatar.jpg",
    "createdAt": "2025-11-18T10:00:00.000Z",
    "updatedAt": "2025-11-18T10:00:00.000Z"
  }
}
```

---

#### 3. Sign In
```http
POST /auth/signin
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Signed in successfully",
  "data": {
    "user": {
      "id": 1,
      "email": "user@example.com",
      "name": "John Doe",
      "role": "USER",
      "avatar": "https://example.com/avatar.jpg"
    },
    "tokens": {
      "accessToken": "eyJhbGc...",
      "refreshToken": "eyJhbGc...",
      "accessTokenExpiresAt": "2025-11-18T10:15:00.000Z",
      "refreshTokenExpiresAt": "2025-11-25T10:00:00.000Z"
    }
  }
}
```

---

#### 4. Refresh Token
```http
POST /auth/refresh
Content-Type: application/json

{
  "refreshToken": "eyJhbGc..."
}
```

**Response:**
```json
{
  "success": true,
  "message": "Tokens refreshed successfully",
  "data": {
    "user": {
      "id": 1,
      "email": "user@example.com",
      "name": "John Doe",
      "role": "USER",
      "avatar": "https://example.com/avatar.jpg"
    },
    "tokens": {
      "accessToken": "eyJhbGc...",
      "refreshToken": "eyJhbGc...",
      "accessTokenExpiresAt": "2025-11-18T10:30:00.000Z",
      "refreshTokenExpiresAt": "2025-11-25T10:15:00.000Z"
    }
  }
}
```

---

### Protected Routes (Requires Authentication)

All protected routes require the `Authorization` header:
```http
Authorization: Bearer <accessToken>
```

---

#### 5. Get Current User Profile
```http
GET /profile/me
Authorization: Bearer <accessToken>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "email": "user@example.com",
      "name": "John Doe",
      "role": "USER",
      "avatar": "https://example.com/avatar.jpg"
    }
  }
}
```

---

#### 6. Update User Profile
```http
PATCH /profile/me
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "name": "Jane Doe",
  "avatar": "https://example.com/new-avatar.jpg"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Profile updated successfully",
  "data": {
    "user": {
      "id": 1,
      "email": "user@example.com",
      "name": "Jane Doe",
      "role": "USER",
      "avatar": "https://example.com/new-avatar.jpg",
      "updatedAt": "2025-11-18T10:30:00.000Z"
    }
  }
}
```

---

#### 7. Delete User Account
```http
DELETE /profile/me
Authorization: Bearer <accessToken>
```

**Response:**
```json
{
  "success": true,
  "message": "Account deleted successfully"
}
```

---

#### 8. Logout (Current Device)
```http
POST /auth/logout
Authorization: Bearer <accessToken>
```

**Response:**
```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

---

#### 9. Logout All Devices
```http
POST /auth/logout-all
Authorization: Bearer <accessToken>
```

**Response:**
```json
{
  "success": true,
  "message": "Logged out from all devices successfully",
  "data": {
    "revokedSessions": 3
  }
}
```

---

#### 10. Get All Active Sessions
```http
GET /auth/sessions
Authorization: Bearer <accessToken>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "sessions": [
      {
        "id": "uuid-1",
        "ipAddress": "192.168.1.1",
        "userAgent": "Mozilla/5.0...",
        "createdAt": "2025-11-18T10:00:00.000Z",
        "accessTokenExpiresAt": "2025-11-18T10:15:00.000Z",
        "refreshTokenExpiresAt": "2025-11-25T10:00:00.000Z",
        "isCurrent": true
      },
      {
        "id": "uuid-2",
        "ipAddress": "192.168.1.2",
        "userAgent": "PostmanRuntime/7.29.0",
        "createdAt": "2025-11-17T10:00:00.000Z",
        "accessTokenExpiresAt": "2025-11-17T10:15:00.000Z",
        "refreshTokenExpiresAt": "2025-11-24T10:00:00.000Z",
        "isCurrent": false
      }
    ],
    "total": 2
  }
}
```

---

#### 11. Revoke Specific Session
```http
DELETE /auth/sessions/:sessionId
Authorization: Bearer <accessToken>
```

**Response:**
```json
{
  "success": true,
  "message": "Session revoked successfully"
}
```

---

#### 12. Clean Up Expired Sessions
```http
POST /auth/sessions/cleanup
Authorization: Bearer <accessToken>
```

**Response:**
```json
{
  "success": true,
  "message": "Expired sessions cleaned up successfully",
  "data": {
    "deletedSessions": 5
  }
}
```

---

### Admin-Only Routes

#### 13. Get All Users (SUPER_ADMIN only)
```http
GET /users
Authorization: Bearer <accessToken>
```

**Response:**
```json
{
  "success": true,
  "data": {
    "users": [
      {
        "id": 1,
        "email": "user@example.com",
        "name": "John Doe",
        "role": "USER",
        "avatar": "https://example.com/avatar.jpg",
        "createdAt": "2025-11-18T10:00:00.000Z",
        "updatedAt": "2025-11-18T10:00:00.000Z"
      }
    ],
    "total": 1
  }
}
```

---

## Middleware Usage

### 1. Protected Route (Requires Authentication)
```typescript
import { authMiddleware } from "./middlewares/auth.middleware";

app.get("/protected", authMiddleware, (c) => {
  const user = c.get("user");
  return c.json({ success: true, user });
});
```

---

### 2. Role-Based Access Control
```typescript
import { authMiddleware, requireRole } from "./middlewares/auth.middleware";

// Admin only route
app.get("/admin", authMiddleware, requireRole("SUPER_ADMIN"), (c) => {
  const user = c.get("user");
  return c.json({ success: true, message: "Admin access granted", user });
});

// Multiple roles allowed
app.get("/moderator", authMiddleware, requireRole("SUPER_ADMIN", "MODERATOR"), (c) => {
  const user = c.get("user");
  return c.json({ success: true, user });
});
```

---

### 3. Optional Authentication
```typescript
import { optionalAuthMiddleware } from "./middlewares/auth.middleware";

app.get("/public-or-private", optionalAuthMiddleware, (c) => {
  const user = c.get("user");
  
  if (user) {
    return c.json({ success: true, message: "Authenticated", user });
  } else {
    return c.json({ success: true, message: "Anonymous access" });
  }
});
```

---

## Security Features

### 1. **Token Rotation**
- When refreshing tokens, both access and refresh tokens are replaced
- Old tokens are invalidated
- Protects against token replay attacks

### 2. **Session Tracking**
- Each login creates a unique session
- IP address and user agent are stored
- Users can see all active sessions

### 3. **Token Expiration**
- Access tokens expire in 15 minutes
- Refresh tokens expire in 7 days
- Expired sessions can be cleaned up

### 4. **Session Revocation**
- Users can logout from specific devices
- Users can logout from all devices at once
- Sessions are marked as revoked, not deleted immediately

### 5. **Password Hashing**
- Uses SHA-256 via Web Crypto API
- Compatible with Cloudflare Workers
- Passwords are never stored in plain text

### 6. **JWT Verification**
- Tokens are verified on every protected route
- Session validity is checked in database
- Revoked sessions are rejected

---

## Environment Variables

Create a `.env` file or configure in Cloudflare Workers:

```env
DATABASE_URL="postgresql://user:password@host:port/database?sslmode=require"
JWT_SECRET="your-super-secret-jwt-key-change-this-in-production"
```

---

## Error Responses

All errors follow this format:

```json
{
  "success": false,
  "message": "Error description",
  "error": "Detailed error message",
  "errors": {
    "field": ["Validation error messages"]
  }
}
```

### Common Error Codes:
- `400` - Bad Request (validation errors)
- `401` - Unauthorized (invalid/missing token)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found
- `409` - Conflict (e.g., email already exists)
- `500` - Internal Server Error

---

## Testing with cURL

### Sign Up
```bash
curl -X POST http://localhost:8787/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "name": "Test User",
    "password": "password123"
  }'
```

### Sign In
```bash
curl -X POST http://localhost:8787/auth/signin \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "password123"
  }'
```

### Access Protected Route
```bash
curl -X GET http://localhost:8787/profile/me \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Refresh Token
```bash
curl -X POST http://localhost:8787/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{
    "refreshToken": "YOUR_REFRESH_TOKEN"
  }'
```

---

## Best Practices

1. **Always use HTTPS in production**
2. **Store tokens securely** (httpOnly cookies or secure storage)
3. **Implement rate limiting** for auth endpoints
4. **Use strong JWT secrets** (at least 32 characters)
5. **Regularly clean up expired sessions**
6. **Monitor suspicious login attempts**
7. **Implement refresh token rotation**
8. **Use short-lived access tokens**

---

## File Structure

```
src/
├── index.ts                        # Main application file
├── lib/
│   └── prismaFunction.ts          # Prisma client initialization
├── middlewares/
│   └── auth.middleware.ts         # Authentication & authorization middlewares
├── routes/
│   ├── auth/
│   │   ├── signin.ts              # Sign in route
│   │   ├── signup.ts              # Sign up route
│   │   ├── refresh.ts             # Token refresh route
│   │   └── session.ts             # Session management routes
│   └── profile/
│       └── profile.ts             # User profile routes
├── types/
│   └── index.ts                   # TypeScript type definitions
├── utils/
│   ├── jwt.ts                     # JWT token utilities
│   └── password.ts                # Password hashing utilities
├── validations/
│   └── auth.ts                    # Zod validation schemas
└── generated/
    └── prisma/                    # Prisma generated client
```

---

## License

MIT

---

## Support

For issues or questions, please create an issue in the repository.