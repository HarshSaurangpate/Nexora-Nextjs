import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME } from '@/lib/auth/cookies';
import { verifyTokenEdge } from '@/lib/auth/jwt';

const PUBLIC_AUTH_PAGES = new Set(['/login', '/register', '/forgot-password']);

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  const user = token ? await verifyTokenEdge(token) : null;

  if (PUBLIC_AUTH_PAGES.has(pathname)) {
    if (user) {
      const target =
        user.role === 'teacher' ? '/teacher/select-course' : '/student/select-course';
      return NextResponse.redirect(new URL(target, req.url));
    }
    return NextResponse.next();
  }

  if (pathname.startsWith('/teacher')) {
    if (!user) {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('from', pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (user.role !== 'teacher') {
      return NextResponse.redirect(new URL('/student/dashboard', req.url));
    }
  }

  if (pathname.startsWith('/student')) {
    if (!user) {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('from', pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (user.role !== 'student') {
      return NextResponse.redirect(new URL('/teacher/dashboard', req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/login', '/register', '/forgot-password', '/teacher/:path*', '/student/:path*'],
};
