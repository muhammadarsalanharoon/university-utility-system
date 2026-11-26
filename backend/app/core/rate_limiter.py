"""In-memory rate limiter per IP address for sensitive endpoints"""

import time
import threading
from typing import Dict, List
from fastapi import Request, HTTPException, status


class IPRateLimiter:
    """
    Sliding window rate limiter per client IP address.
    Thread-safe and requires no external Redis instance.
    """
    def __init__(self, max_requests: int = 10, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._requests: Dict[str, List[float]] = {}
        self._lock = threading.Lock()

    def check(self, request: Request) -> None:
        """Check if request from client IP is within allowed rate limit."""
        client_ip = request.client.host if request.client else "unknown"
        now = time.time()
        window_start = now - self.window_seconds

        with self._lock:
            # Get existing timestamps for this IP and purge expired ones
            timestamps = self._requests.get(client_ip, [])
            valid_timestamps = [ts for ts in timestamps if ts > window_start]

            if len(valid_timestamps) >= self.max_requests:
                retry_after = int(valid_timestamps[0] - window_start) + 1
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many login attempts from this IP. Please wait a minute and try again.",
                    headers={"Retry-After": str(max(1, retry_after))}
                )

            valid_timestamps.append(now)
            self._requests[client_ip] = valid_timestamps

    def reset(self, client_ip: str = None) -> None:
        """Reset rate limit history for a specific IP or all IPs (useful for testing)"""
        with self._lock:
            if client_ip:
                self._requests.pop(client_ip, None)
            else:
                self._requests.clear()


# Global login rate limiter: max 10 requests per 60 seconds per IP
login_rate_limiter = IPRateLimiter(max_requests=10, window_seconds=60)
