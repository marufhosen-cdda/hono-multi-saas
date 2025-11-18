# Implementation Guide

## Quick Start

### 1. File Structure

Organize your project with the following structure:

```
src/
├── index.ts                        # Main application entry
├── lib/
│   └── prismaFunction.ts          # Prisma client setup
├── middlewares/
│   ├── auth.middleware.ts         # Authentication & authorization
│   └── rateLimit.middleware.ts    # Rate limiting
├── routes/
│   ├── auth/
│   │   ├── signin.ts              # Sign in route
│   │   ├── signup.ts              # Sign up route
│   │   ├── refresh.ts             # Token refresh
│   │   └── session.ts             # Session management
│   └── profile/
│       └── profile.ts             # User profile routes
├── types/
│   └── index.ts                   # TypeScript definitions
├── utils/
│   ├── jwt.ts                     # JWT utilities
│   ├── password.ts                # Password hashing
│   └── security.ts                # Security utilities
├── validations/
│   └── auth.ts                    # Zod schemas
└── generated/
    └── prisma/                    # Prisma generated files
```

---

## Step-by-Step Implementation

### Step 1: Set Up Prisma Schema

Copy the provided `schema.prisma` to your project and run:

```bash
npx prisma generate
npx prisma migrate dev --name init
```

---

### Step 2: Install Dependencies

```bash
npm install hono @prisma/client @prisma/extension-accelerate jose zod
npm install -D prisma @cloudflare/workers-types
```

---

### Step 3: Copy Core Files

1. **Copy all files from outputs folder** to your project
2. **Update import paths** to match your structure

---

### Step 4: Configure Environment Variables

Create `.dev.vars` for local development (Cloudflare Workers):

```env
DATABASE_URL="postgresql://user:password@host:port/database?pgbouncer=true&connection_limit=1"
JWT_SECRET="your-super-secret-jwt-key-minimum-32-characters-long-for-production"
```

---

### Step 5: Update wrangler.toml

```toml
name = "your-api-name"
main = "src/index.ts"
compatibility_date = "2024-01-01"
node_compat = true

[vars]
ENVIRONMENT = "production"

# For production, use secrets instead of vars
# wrangler secret put DATABASE_URL
# wrangler secret put JWT_SECRET
```

---

### Step 6: Deploy

```bash
# Local development
npm run dev

# Deploy to Cloudflare Workers
npm run deploy
```

---

## Integration Examples

### Frontend Integration (React/Next.js)

#### 1. Create Auth Context

```typescript
// contexts/AuthContext.tsx
import { createContext, useContext, useState, useEffect } from 'react';

interface User {
  id: number;
  email: string;
  name: string;
  role: string;
  avatar: string | null;
}

interface AuthContextType {
  user: User | null;
  accessToken: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, name: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshTokens: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);

  // Load tokens from localStorage on mount
  useEffect(() => {
    const storedAccessToken = localStorage.getItem('accessToken');
    const storedRefreshToken = localStorage.getItem('refreshToken');
    const storedUser = localStorage.getItem('user');

    if (storedAccessToken && storedRefreshToken && storedUser) {
      setAccessToken(storedAccessToken);
      setRefreshToken(storedRefreshToken);
      setUser(JSON.parse(storedUser));
    }
  }, []);

  const signIn = async (email: string, password: string) => {
    const response = await fetch('https://your-api.workers.dev/auth/signin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      throw new Error('Sign in failed');
    }

    const data = await response.json();
    const { user, tokens } = data.data;

    setUser(user);
    setAccessToken(tokens.accessToken);
    setRefreshToken(tokens.refreshToken);

    // Store in localStorage
    localStorage.setItem('accessToken', tokens.accessToken);
    localStorage.setItem('refreshToken', tokens.refreshToken);
    localStorage.setItem('user', JSON.stringify(user));
  };

  const signUp = async (email: string, name: string, password: string) => {
    const response = await fetch('https://your-api.workers.dev/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, password }),
    });

    if (!response.ok) {
      throw new Error('Sign up failed');
    }

    // After signup, automatically sign in
    await signIn(email, password);
  };

  const signOut = async () => {
    if (!accessToken) return;

    try {
      await fetch('https://your-api.workers.dev/auth/logout', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}` },
      });
    } catch (error) {
      console.error('Logout failed:', error);
    }

    // Clear state and localStorage
    setUser(null);
    setAccessToken(null);
    setRefreshToken(null);
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
  };

  const refreshTokens = async () => {
    if (!refreshToken) return;

    try {
      const response = await fetch('https://your-api.workers.dev/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) {
        throw new Error('Token refresh failed');
      }

      const data = await response.json();
      const { user, tokens } = data.data;

      setUser(user);
      setAccessToken(tokens.accessToken);
      setRefreshToken(tokens.refreshToken);

      localStorage.setItem('accessToken', tokens.accessToken);
      localStorage.setItem('refreshToken', tokens.refreshToken);
      localStorage.setItem('user', JSON.stringify(user));
    } catch (error) {
      console.error('Token refresh failed:', error);
      await signOut(); // Force logout on refresh failure
    }
  };

  return (
    <AuthContext.Provider value={{ user, accessToken, signIn, signUp, signOut, refreshTokens }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
```

---

#### 2. Create Authenticated Fetch Hook

```typescript
// hooks/useAuthFetch.ts
import { useAuth } from '../contexts/AuthContext';

export function useAuthFetch() {
  const { accessToken, refreshTokens, signOut } = useAuth();

  const authFetch = async (url: string, options: RequestInit = {}) => {
    if (!accessToken) {
      throw new Error('No access token available');
    }

    // Add authorization header
    const headers = {
      ...options.headers,
      'Authorization': `Bearer ${accessToken}`,
    };

    let response = await fetch(url, { ...options, headers });

    // If token expired, try refreshing
    if (response.status === 401) {
      try {
        await refreshTokens();
        
        // Retry request with new token
        const newHeaders = {
          ...options.headers,
          'Authorization': `Bearer ${accessToken}`,
        };
        response = await fetch(url, { ...options, headers: newHeaders });
      } catch (error) {
        // Refresh failed, logout user
        await signOut();
        throw new Error('Session expired, please sign in again');
      }
    }

    return response;
  };

  return authFetch;
}
```

---

#### 3. Usage in Components

```typescript
// pages/profile.tsx
import { useAuth } from '../contexts/AuthContext';
import { useAuthFetch } from '../hooks/useAuthFetch';
import { useEffect, useState } from 'react';

export default function ProfilePage() {
  const { user, signOut } = useAuth();
  const authFetch = useAuthFetch();
  const [sessions, setSessions] = useState([]);

  useEffect(() => {
    fetchSessions();
  }, []);

  const fetchSessions = async () => {
    try {
      const response = await authFetch('https://your-api.workers.dev/auth/sessions');
      const data = await response.json();
      setSessions(data.data.sessions);
    } catch (error) {
      console.error('Failed to fetch sessions:', error);
    }
  };

  const handleLogout = async () => {
    await signOut();
    window.location.href = '/login';
  };

  const handleLogoutAll = async () => {
    try {
      await authFetch('https://your-api.workers.dev/auth/logout-all', {
        method: 'POST',
      });
      await signOut();
      window.location.href = '/login';
    } catch (error) {
      console.error('Failed to logout all devices:', error);
    }
  };

  return (
    <div>
      <h1>Profile</h1>
      {user && (
        <div>
          <p>Name: {user.name}</p>
          <p>Email: {user.email}</p>
          <p>Role: {user.role}</p>
        </div>
      )}

      <h2>Active Sessions</h2>
      <ul>
        {sessions.map((session: any) => (
          <li key={session.id}>
            {session.userAgent} - {session.isCurrent ? 'Current' : 'Other device'}
          </li>
        ))}
      </ul>

      <button onClick={handleLogout}>Logout</button>
      <button onClick={handleLogoutAll}>Logout All Devices</button>
    </div>
  );
}
```

---

### Mobile App Integration (React Native)

```typescript
// services/auth.ts
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = 'https://your-api.workers.dev';

export const AuthService = {
  async signIn(email: string, password: string) {
    const response = await fetch(`${API_URL}/auth/signin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      throw new Error('Sign in failed');
    }

    const data = await response.json();
    const { user, tokens } = data.data;

    // Store tokens securely
    await AsyncStorage.multiSet([
      ['accessToken', tokens.accessToken],
      ['refreshToken', tokens.refreshToken],
      ['user', JSON.stringify(user)],
    ]);

    return { user, tokens };
  },

  async getStoredTokens() {
    const keys = await AsyncStorage.multiGet(['accessToken', 'refreshToken', 'user']);
    return {
      accessToken: keys[0][1],
      refreshToken: keys[1][1],
      user: keys[2][1] ? JSON.parse(keys[2][1]) : null,
    };
  },

  async clearTokens() {
    await AsyncStorage.multiRemove(['accessToken', 'refreshToken', 'user']);
  },

  async refreshToken(refreshToken: string) {
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!response.ok) {
      throw new Error('Token refresh failed');
    }

    const data = await response.json();
    const { tokens } = data.data;

    await AsyncStorage.multiSet([
      ['accessToken', tokens.accessToken],
      ['refreshToken', tokens.refreshToken],
    ]);

    return tokens;
  },
};
```

---

## Production Best Practices

### 1. Environment Variables

**Never commit secrets to version control!**

For Cloudflare Workers:
```bash
wrangler secret put JWT_SECRET
wrangler secret put DATABASE_URL
```

For Node.js/Traditional servers:
```bash
# Use .env file (add to .gitignore)
DATABASE_URL=...
JWT_SECRET=...
```

---

### 2. Database Connection Pooling

Use Prisma Accelerate for connection pooling:

```typescript
// prismaFunction.ts
import { withAccelerate } from "@prisma/extension-accelerate";
import { PrismaClient } from "../generated/prisma/edge";

export const db = (databaseUrl: string) => {
  const prisma = new PrismaClient({
    datasourceUrl: databaseUrl,
  }).$extends(withAccelerate());
  
  return prisma;
};
```

Your DATABASE_URL should include `?pgbouncer=true&connection_limit=1` for edge environments.

---

### 3. Rate Limiting in Production

For production, use Cloudflare KV or Durable Objects:

```typescript
// For Cloudflare Workers
export async function rateLimitMiddleware(c: Context, next: Next) {
  const ip = c.req.header('cf-connecting-ip') || 'unknown';
  const key = `rate_limit:${ip}`;
  
  const kv = c.env.RATE_LIMIT_KV; // Bind KV namespace
  
  const current = await kv.get(key);
  const count = current ? parseInt(current) : 0;
  
  if (count >= 100) {
    return c.json({ error: 'Rate limit exceeded' }, 429);
  }
  
  await kv.put(key, (count + 1).toString(), { expirationTtl: 900 }); // 15 min
  
  await next();
}
```

---

### 4. Logging and Monitoring

```typescript
// Add to your routes
try {
  // ... route logic
} catch (error) {
  console.error('Error details:', {
    error: error.message,
    stack: error.stack,
    timestamp: new Date().toISOString(),
    path: c.req.path,
    method: c.req.method,
    userId: c.get('user')?.id,
  });
  
  // Send to monitoring service (e.g., Sentry, LogFlare)
  // await sendToMonitoring(error);
  
  return c.json({ error: 'Internal server error' }, 500);
}
```

---

### 5. CORS Configuration

```typescript
import { cors } from 'hono/cors';

app.use('/*', cors({
  origin: ['https://yourapp.com', 'https://www.yourapp.com'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowHeaders: ['Content-Type', 'Authorization'],
  exposeHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining'],
  maxAge: 600,
  credentials: true,
}));
```

---

### 6. Security Headers

```typescript
import { secureHeaders } from 'hono/secure-headers';

app.use('/*', secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'"],
  },
  xFrameOptions: 'DENY',
  xContentTypeOptions: 'nosniff',
  referrerPolicy: 'strict-origin-when-cross-origin',
}));
```

---

## Troubleshooting

### Common Issues

#### 1. "Invalid token" errors
- Check JWT_SECRET matches between sign and verify
- Ensure token hasn't expired
- Verify token format is correct (Bearer token)

#### 2. Database connection issues
- Check DATABASE_URL is correct
- Ensure database is accessible from Workers
- Use connection pooling (pgbouncer)

#### 3. Rate limiting not working
- Ensure IP extraction is working correctly
- Check rate limiter cleanup is running
- Consider using Cloudflare KV for production

#### 4. CORS errors
- Add proper CORS middleware
- Check allowed origins
- Ensure preflight requests are handled

---

## Performance Optimization

### 1. Database Query Optimization

```typescript
// Use select to fetch only needed fields
const user = await prisma.user.findUnique({
  where: { id },
  select: {
    id: true,
    email: true,
    name: true,
    role: true,
    // Don't select password unless needed
  },
});

// Use indexes (already in schema)
@@index([userId])
@@index([accessToken])
```

---

### 2. Caching

```typescript
// Cache user data in context for request duration
app.use('/*', async (c, next) => {
  const cachedUser = c.get('user');
  if (cachedUser) {
    await next();
    return;
  }
  
  // Fetch and cache
  // ...
});
```

---

### 3. Token Blacklist Cleanup

```typescript
// Run cleanup periodically (use Cloudflare Cron Triggers)
export default {
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    // Clean up expired tokens from blacklist
    await cleanupExpiredTokens();
  },
};
```

---

## Migration Guide

### From Better Auth or Other Solutions

1. **Export existing users** from current auth system
2. **Hash passwords** using your new system
3. **Create migration script**:

```typescript
// migrate-users.ts
import { db } from './lib/prismaFunction';
import { hashPassword } from './utils/password';

async function migrateUsers(oldUsers: any[]) {
  const prisma = db(process.env.DATABASE_URL!);
  
  for (const oldUser of oldUsers) {
    await prisma.user.create({
      data: {
        email: oldUser.email,
        name: oldUser.name,
        password: await hashPassword(oldUser.password), // If already hashed, migrate as-is
        role: oldUser.role || 'USER',
        avatar: oldUser.avatar,
      },
    });
  }
}
```

4. **Force password reset** for security (optional but recommended)

---

## Next Steps

1. **Add Password Reset** functionality
2. **Implement Email Verification**
3. **Add Two-Factor Authentication (2FA)**
4. **Set up monitoring and alerting**
5. **Create admin dashboard**
6. **Add OAuth providers** (Google, GitHub, etc.)

---

## Support & Resources

- [Hono Documentation](https://hono.dev/)
- [Prisma Documentation](https://www.prisma.io/docs)
- [Cloudflare Workers Documentation](https://developers.cloudflare.com/workers/)
- [JWT Best Practices](https://datatracker.ietf.org/doc/html/rfc8725)

---

## License

MIT