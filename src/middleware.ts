import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME } from '@/lib/auth/cookies';
import { verifyTokenEdge } from '@/lib/auth/jwt';
import { UserRole } from '@/types';

const PUBLIC_AUTH_PAGES = new Set(['/login', '/register', '/forgot-password']);

function getPortalHomeForRole(role: UserRole): string {
  if (role === 'admin') return '/admin/teachers';
  if (role === 'teacher') return '/teacher/select-course';
  return '/student/select-course';
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  const user = token ? await verifyTokenEdge(token) : null;

  if (PUBLIC_AUTH_PAGES.has(pathname)) {
    if (user) {
      return NextResponse.redirect(
        new URL(getPortalHomeForRole(user.role), req.url)
      );
    }
    return NextResponse.next();
  }

  if (pathname.startsWith('/admin')) {
    if (!user) {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('from', pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (user.role !== 'admin') {
      return NextResponse.redirect(
        new URL(getPortalHomeForRole(user.role), req.url)
      );
    }
  }

  if (pathname.startsWith('/teacher')) {
    if (!user) {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('from', pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (user.role !== 'teacher') {
      return NextResponse.redirect(
        new URL(getPortalHomeForRole(user.role), req.url)
      );
    }
  }

  if (pathname.startsWith('/student')) {
    if (!user) {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('from', pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (user.role !== 'student') {
      return NextResponse.redirect(
        new URL(getPortalHomeForRole(user.role), req.url)
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/login',
    '/register',
    '/forgot-password',
    '/admin/:path*',
    '/teacher/:path*',
    '/student/:path*',
  ],
};
