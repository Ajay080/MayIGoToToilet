"""
Redis client and caching utilities.
"""
import json
import redis
from typing import Optional, Any
from .config import get_settings

settings = get_settings()

redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)


def get_cached(key: str) -> Optional[Any]:
    """Get a value from Redis cache."""
    try:
        val = redis_client.get(key)
        if val:
            return json.loads(val)
    except (redis.ConnectionError, redis.TimeoutError):
        # Redis is optional — if it's down, skip caching
        pass
    return None


def set_cached(key: str, value: Any, ttl_seconds: int = 300):
    """Set a value in Redis cache with TTL."""
    try:
        redis_client.setex(key, ttl_seconds, json.dumps(value))
    except (redis.ConnectionError, redis.TimeoutError):
        pass


def check_rate_limit(client_ip: str) -> bool:
    """
    Simple sliding-window rate limiter.
    Returns True if request is ALLOWED, False if rate-limited.
    """
    try:
        key = f"ratelimit:{client_ip}"
        current = redis_client.get(key)
        if current and int(current) >= settings.RATE_LIMIT_REQUESTS:
            return False
        pipe = redis_client.pipeline()
        pipe.incr(key)
        pipe.expire(key, settings.RATE_LIMIT_WINDOW_SECONDS)
        pipe.execute()
        return True
    except (redis.ConnectionError, redis.TimeoutError):
        # If Redis is down, allow the request
        return True
