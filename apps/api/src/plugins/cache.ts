type CacheRecord = {
  value: unknown;
  expiresAt: number;
};

export type CacheStats = {
  driver: 'memory';
  keys: number;
  hits: number;
  misses: number;
  sets: number;
  invalidations: number;
};

class CacheStore {
  private store = new Map<string, CacheRecord>();
  private hits = 0;
  private misses = 0;
  private sets = 0;
  private invalidations = 0;

  async get<T>(key: string): Promise<T | null> {
    const item = this.store.get(key);
    if (!item || item.expiresAt <= Date.now()) {
      if (item) this.store.delete(key);
      this.misses += 1;
      return null;
    }
    this.hits += 1;
    return item.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds = 60): Promise<T> {
    this.store.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
    this.sets += 1;
    return value;
  }

  async getOrSet<T>(key: string, ttlSeconds: number, producer: () => Promise<T>): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached) return cached;
    const value = await producer();
    await this.set(key, value, ttlSeconds);
    return value;
  }

  async invalidatePrefix(prefix: string): Promise<number> {
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    this.invalidations += removed;
    return removed;
  }

  async invalidateMany(prefixes: string[]): Promise<number> {
    let removed = 0;
    for (const prefix of prefixes) removed += await this.invalidatePrefix(prefix);
    return removed;
  }

  stats(): CacheStats {
    return {
      driver: 'memory',
      keys: this.store.size,
      hits: this.hits,
      misses: this.misses,
      sets: this.sets,
      invalidations: this.invalidations,
    };
  }
}

export const cache = new CacheStore();

export const cacheKeys = {
  feed: (viewerId: string, cursor = 'first', limit = 20) => `feed:${viewerId}:${cursor}:${limit}`,
  bookmarks: (viewerId: string, cursor = 'first', limit = 20) => `bookmarks:${viewerId}:${cursor}:${limit}`,
  trendingHashtags: (limit = 12) => `trending:hashtags:${limit}`,
  suggestedUsers: (viewerId: string) => `users:suggested:${viewerId}`,
  profile: (viewerId: string, username: string) => `profile:${viewerId}:${username.toLowerCase()}`,
};

export async function invalidateSocialCaches(viewerId?: string) {
  const prefixes = ['feed:', 'trending:', 'search:'];
  if (viewerId) prefixes.push(`bookmarks:${viewerId}:`, `users:suggested:${viewerId}`, `profile:${viewerId}:`);
  await cache.invalidateMany(prefixes);
}
