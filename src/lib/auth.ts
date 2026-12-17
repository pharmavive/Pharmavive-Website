// src/lib/auth.ts
import crypto from 'crypto';
import CredentialsProvider from 'next-auth/providers/credentials';
import type { NextAuthOptions } from 'next-auth';
import type { DefaultSession } from 'next-auth';
import { findUserByEmail, verifyPassword } from './userService';
import { getAuthSecret } from './postgres';

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'text', placeholder: 'admin@pharmavive.com' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error('Missing credentials');
        }

        const inputEmail = credentials.email.trim();
        const inputPassword = credentials.password;

        // 1. Environment-configured Administrator check (no hardcoded fallback passwords)
        const envAdminUser = process.env.ADMIN_USERNAME?.trim();
        const envAdminPass = process.env.ADMIN_PASSWORD;

        if (envAdminUser && envAdminPass) {
          const emailMatch = timingSafeEqualStr(
            inputEmail.toLowerCase(),
            envAdminUser.toLowerCase()
          );
          const passMatch = timingSafeEqualStr(inputPassword, envAdminPass);
          if (emailMatch && passMatch) {
            return {
              id: 'env_admin_id',
              email: envAdminUser,
              name: 'Administrator',
              role: 'Admin',
              isAdmin: true,
            };
          }
        }

        // 2. Registered Users Authentication (PostgreSQL)
        try {
          const user = await findUserByEmail(inputEmail);
          if (user && user.password && verifyPassword(inputPassword, user.password)) {
            return {
              id: user.id,
              email: user.email,
              name: user.name,
              role: user.role || 'Customer',
              institution: user.institution || '',
              isAdmin: Boolean(user.isAdmin || user.role?.toLowerCase() === 'admin'),
            };
          }
        } catch (authErr) {
          console.error('[auth] Registered user verification error:', authErr);
        }

        return null;
      },
    }),
  ],
  session: {
    strategy: 'jwt',
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.isAdmin = user.isAdmin;
        token.role = user.role;
        token.institution = user.institution;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.isAdmin = Boolean(token.isAdmin);
        session.user.role = token.role as string;
        session.user.institution = token.institution as string;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      if (url.startsWith('/')) return `${baseUrl}${url}`;
      try {
        const parsed = new URL(url);
        if (parsed.origin === baseUrl) {
          return url;
        }
        if (process.env.NODE_ENV !== 'production' && parsed.hostname === 'localhost') {
          return url;
        }
      } catch {
        // Fallback to baseUrl
      }
      return baseUrl;
    },
  },
  useSecureCookies:
    process.env.NODE_ENV === 'production' &&
    Boolean(process.env.NEXTAUTH_URL?.startsWith('https://')) &&
    !process.env.NEXTAUTH_URL?.includes('localhost'),
  secret: getAuthSecret(),
  pages: {
    signIn: '/admin/signin',
  },
};

// Extend next-auth types
declare module 'next-auth' {
  interface User {
    id?: string;
    isAdmin?: boolean;
    role?: string;
    institution?: string;
  }

  interface Session extends DefaultSession {
    user?: {
      id?: string;
      isAdmin?: boolean;
      role?: string;
      institution?: string;
    } & DefaultSession['user'];
  }

  interface JWT {
    id?: string;
    isAdmin?: boolean;
    role?: string;
    institution?: string;
  }
}
