import { getIronSession, IronSession, SessionOptions } from 'iron-session';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export interface SessionData {
  userId: string;
  name: string;
  email: string;
  businessName: string;
}

const sessionOptions: SessionOptions = {
  // SESSION_SECRET must be ≥32 chars. Validated in src/lib/env.ts at startup.
  password: process.env.SESSION_SECRET as string,
  cookieName: 'sellsnap_session',
  cookieOptions: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
  },
};

/** Get the current session. Returns a session object; userId will be undefined if not logged in. */
export async function getSession(): Promise<IronSession<SessionData>> {
  const session = await getIronSession<SessionData>(await cookies(), sessionOptions);
  return session;
}

/**
 * Require authentication. Redirects to /auth if the user is not logged in.
 * Use at the top of Server Components or Server Actions that need auth.
 */
export async function requireAuth(): Promise<SessionData> {
  const session = await getSession();
  if (!session.userId) {
    redirect('/auth');
  }
  return session as SessionData;
}
