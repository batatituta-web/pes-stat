import { createNeonAuth } from '@neondatabase/auth/next/server'

export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: {
    secret: process.env.BETTER_AUTH_SECRET!,
    ...(process.env.NODE_ENV === 'development' ? { sameSite: 'none' as const } : {}),
  },
})
