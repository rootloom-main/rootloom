import { Redis } from '@upstash/redis';
import { logger } from './logger';

const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

const createRedisClient = () => {
    if (!redisUrl || !redisToken || !redisUrl.startsWith('https://')) {
        logger.info('Redis credentials not found or invalid, caching will be disabled.');
        return null;
    }

    try {
        return new Redis({
            url: redisUrl,
            token: redisToken,
        });
    } catch (e) {
        logger.warn('Failed to create Redis client, caching disabled.');
        return null;
    }
};

export const redis = createRedisClient();

async function withTimeout<T>(promise: Promise<T>, ms: number, fallbackValue: T): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<T>((resolve) => {
        timer = setTimeout(() => {
            logger.warn(`Redis operation timed out after ${ms}ms`);
            resolve(fallbackValue);
        }, ms);
    });
    try {
        return await Promise.race([promise, timeout]);
    } finally {
        clearTimeout(timer);
    }
}

export async function getCache<T>(key: string): Promise<T | null> {
    if (!redis) return null;
    try {
        return await withTimeout(redis.get<T>(key), 150, null);
    } catch {
        logger.error('Redis Get Error');
        return null;
    }
}

export async function setCache(key: string, value: any, ttlSeconds: number = 300) {
    if (!redis) return;
    try {
        await withTimeout(redis.set(key, value, { ex: ttlSeconds }), 150, undefined);
    } catch {
        logger.error('Redis Set Error');
    }
}

export async function delCache(key: string): Promise<void> {
    if (!redis) return;
    try {
        await withTimeout(redis.del(key), 150, 0);
    } catch {
        logger.error('Redis Del Error');
    }
}

