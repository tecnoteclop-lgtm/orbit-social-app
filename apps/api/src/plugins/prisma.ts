// Prisma client is generated after running `npx prisma generate`.
// This lazy wrapper keeps TypeScript builds resilient in environments where
// Prisma postinstall/generate cannot download binaries.
export async function createPrismaClient(): Promise<any> {
  const prismaModule = (await import('@prisma/client')) as any;
  return new prismaModule.PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });
}
