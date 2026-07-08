import IORedis, { type RedisOptions } from "ioredis";

const connectionOptions: RedisOptions = {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
};

declare global {
  // eslint-disable-next-line no-var
  var __redisConnection: IORedis | undefined;
}

export function getRedisConnection(): IORedis {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    throw new Error(
      "REDIS_URL is not set. Background job processing requires Redis.",
    );
  }

  if (process.env.NODE_ENV !== "production") {
    if (!global.__redisConnection) {
      global.__redisConnection = new IORedis(redisUrl, connectionOptions);
    }
    return global.__redisConnection;
  }

  return new IORedis(redisUrl, connectionOptions);
}
