package com.vcube.customer_support.security;

import java.io.IOException;
import java.time.Clock;
import java.util.ArrayDeque;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import com.vcube.customer_support.exception.ApiErrorResponse;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import tools.jackson.databind.ObjectMapper;

/**
 * In-memory, bounded sliding-window IP rate limiter for sensitive POST endpoints.
 *
 * <p>Memory bounds and eviction strategy:
 * <ul>
 *   <li>Tracks at most {@code app.rate-limit.max-buckets} distinct client+endpoint buckets
 *       (enforced atomically with a lock-free reservation counter).</li>
 *   <li>Removes expired buckets periodically on a single daemon thread every
 *       {@code app.rate-limit.cleanup-interval-seconds} seconds without scanning on every request.</li>
 *   <li>When capacity is reached for a new key, performs at most one throttled single-flight
 *       expired-bucket sweep (outside map locks). Active buckets are never evicted. If capacity
 *       remains full after cleanup, new untracked keys fail closed with HTTP 429 so limits cannot
 *       be bypassed by IP rotation or memory exhaustion.</li>
 * </ul>
 *
 * <p>Note: State is per JVM instance. Multi-replica deployments require a shared external store
 * (for example, Redis) for global rate limiting.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(RateLimitFilter.class);

    public static final int DEFAULT_MAX_BUCKETS = 10_000;
    public static final long DEFAULT_CLEANUP_INTERVAL_SECONDS = 60L;
    private static final long MAX_CAPACITY_SWEEP_COOLDOWN_MS = 1_000L;

    private final ObjectMapper objectMapper;
    private final boolean enabled;
    private final int authMaxRequests;
    private final int resetMaxRequests;
    private final long windowMs;
    private final int maxBuckets;
    private final long cleanupIntervalMs;
    private final long capacitySweepCooldownMs;
    private final Clock clock;

    private final ConcurrentHashMap<String, Bucket> buckets = new ConcurrentHashMap<>();
    private final AtomicInteger bucketCount = new AtomicInteger(0);
    private final AtomicBoolean cleanupRunning = new AtomicBoolean(false);
    private final AtomicLong lastCapacitySweepMs = new AtomicLong(Long.MIN_VALUE);
    private final ScheduledExecutorService cleanupExecutor;

    @Autowired
    public RateLimitFilter(
            ObjectMapper objectMapper,
            @Value("${app.rate-limit.enabled:true}") boolean enabled,
            @Value("${app.rate-limit.auth-max-requests:30}") int authMaxRequests,
            @Value("${app.rate-limit.reset-max-requests:10}") int resetMaxRequests,
            @Value("${app.rate-limit.window-seconds:60}") long windowSeconds,
            @Value("${app.rate-limit.max-buckets:10000}") int maxBuckets,
            @Value("${app.rate-limit.cleanup-interval-seconds:60}") long cleanupIntervalSeconds) {
        this(
                objectMapper,
                enabled,
                authMaxRequests,
                resetMaxRequests,
                windowSeconds,
                maxBuckets,
                cleanupIntervalSeconds,
                Clock.systemUTC(),
                true
        );
    }

    RateLimitFilter(
            ObjectMapper objectMapper,
            boolean enabled,
            int authMaxRequests,
            int resetMaxRequests,
            long windowSeconds,
            int maxBuckets,
            long cleanupIntervalSeconds,
            Clock clock,
            boolean startScheduler) {
        if (maxBuckets < 1) {
            throw new IllegalArgumentException("app.rate-limit.max-buckets must be at least 1");
        }
        if (cleanupIntervalSeconds < 1) {
            throw new IllegalArgumentException("app.rate-limit.cleanup-interval-seconds must be at least 1");
        }

        this.objectMapper = objectMapper;
        this.enabled = enabled;
        this.authMaxRequests = Math.max(1, authMaxRequests);
        this.resetMaxRequests = Math.max(1, resetMaxRequests);
        this.windowMs = Math.max(1L, windowSeconds) * 1000L;
        this.maxBuckets = maxBuckets;
        this.cleanupIntervalMs = cleanupIntervalSeconds * 1000L;
        this.capacitySweepCooldownMs = Math.min(this.cleanupIntervalMs, MAX_CAPACITY_SWEEP_COOLDOWN_MS);
        this.clock = clock != null ? clock : Clock.systemUTC();

        if (enabled && startScheduler) {
            this.cleanupExecutor = Executors.newSingleThreadScheduledExecutor(runnable -> {
                Thread thread = new Thread(runnable, "rate-limit-cleanup");
                thread.setDaemon(true);
                return thread;
            });
            this.cleanupExecutor.scheduleWithFixedDelay(
                    this::runScheduledCleanupSafely,
                    this.cleanupIntervalMs,
                    this.cleanupIntervalMs,
                    TimeUnit.MILLISECONDS
            );
        } else {
            this.cleanupExecutor = null;
        }
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        if (!enabled || !"POST".equalsIgnoreCase(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String uri = request.getRequestURI();
        String bucketType = resolveBucketType(uri);
        if (bucketType == null) {
            filterChain.doFilter(request, response);
            return;
        }

        int limit = "RESET".equals(bucketType) ? resetMaxRequests : authMaxRequests;
        String clientKey = resolveClientIp(request) + ":" + bucketType;

        if (!allowRequest(clientKey, limit)) {
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setHeader("Retry-After", String.valueOf(windowMs / 1000L));
            ApiErrorResponse error = new ApiErrorResponse(
                    HttpStatus.TOO_MANY_REQUESTS.value(),
                    HttpStatus.TOO_MANY_REQUESTS.getReasonPhrase(),
                    "Too many requests. Please wait before trying again.",
                    uri,
                    null
            );
            objectMapper.writeValue(response.getOutputStream(), error);
            return;
        }

        filterChain.doFilter(request, response);
    }

    @Override
    public void destroy() {
        if (cleanupExecutor != null) {
            cleanupExecutor.shutdownNow();
        }
        super.destroy();
    }

    private String resolveBucketType(String uri) {
        if ("/api/users/forgot-password".equals(uri) || "/api/users/reset-password".equals(uri)) {
            return "RESET";
        }
        if ("/api/users/login".equals(uri)
                || "/api/users/register".equals(uri)
                || "/api/bootstrap/admin".equals(uri)) {
            return "AUTH";
        }
        return null;
    }

    private String resolveClientIp(HttpServletRequest request) {
        String remoteAddr = request.getRemoteAddr();
        return remoteAddr != null && !remoteAddr.isBlank() ? remoteAddr : "unknown";
    }

    private boolean allowRequest(String key, int limit) {
        long now = clock.millis();
        AttemptResult result = attemptAcquire(key, limit, now);
        if (result == AttemptResult.CAPACITY_EXHAUSTED) {
            runCapacityCleanupIfDue(now);
            if (bucketCount.get() < maxBuckets) {
                result = attemptAcquire(key, limit, now);
            }
        }
        return result == AttemptResult.ALLOWED;
    }

    private AttemptResult attemptAcquire(String key, int limit, long now) {
        long cutoff = now - windowMs;
        AttemptResult[] outcome = new AttemptResult[] { AttemptResult.RATE_LIMITED };

        buckets.compute(key, (k, existing) -> {
            if (existing == null) {
                if (!tryReserveCapacity()) {
                    outcome[0] = AttemptResult.CAPACITY_EXHAUSTED;
                    return null;
                }
                Bucket created = new Bucket();
                created.timestamps.addLast(now);
                outcome[0] = AttemptResult.ALLOWED;
                return created;
            }
            existing.evictExpired(cutoff);
            if (existing.timestamps.size() >= limit) {
                outcome[0] = AttemptResult.RATE_LIMITED;
                return existing;
            }
            existing.timestamps.addLast(now);
            outcome[0] = AttemptResult.ALLOWED;
            return existing;
        });

        return outcome[0];
    }

    private boolean tryReserveCapacity() {
        while (true) {
            int current = bucketCount.get();
            if (current >= maxBuckets) {
                return false;
            }
            if (bucketCount.compareAndSet(current, current + 1)) {
                return true;
            }
        }
    }

    private boolean runCapacityCleanupIfDue(long now) {
        long last = lastCapacitySweepMs.get();
        if (last != Long.MIN_VALUE && now - last < capacitySweepCooldownMs) {
            return false;
        }
        if (!lastCapacitySweepMs.compareAndSet(last, now)) {
            return false;
        }
        return evictExpiredBuckets(now) > 0;
    }

    private void runScheduledCleanupSafely() {
        try {
            evictExpiredBuckets(clock.millis());
        } catch (Throwable ex) {
            // Never let a cleanup exception terminate the scheduled executor or affect requests.
            log.warn("Rate-limit bucket cleanup encountered an error: {}", ex.getClass().getSimpleName());
        }
    }

    int evictExpiredBuckets() {
        return evictExpiredBuckets(clock.millis());
    }

    private int evictExpiredBuckets(long now) {
        if (!cleanupRunning.compareAndSet(false, true)) {
            return 0;
        }
        int removed = 0;
        try {
            long cutoff = now - windowMs;
            for (String key : buckets.keySet()) {
                boolean[] evicted = new boolean[] { false };
                buckets.computeIfPresent(key, (k, bucket) -> {
                    bucket.evictExpired(cutoff);
                    if (bucket.timestamps.isEmpty()) {
                        bucketCount.decrementAndGet();
                        evicted[0] = true;
                        return null;
                    }
                    return bucket;
                });
                if (evicted[0]) {
                    removed++;
                }
            }
        } finally {
            cleanupRunning.set(false);
        }
        return removed;
    }

    int trackedBucketCount() {
        return bucketCount.get();
    }

    int mapSize() {
        return buckets.size();
    }

    boolean isSchedulerActive() {
        return cleanupExecutor != null && !cleanupExecutor.isShutdown();
    }

    private enum AttemptResult {
        ALLOWED,
        RATE_LIMITED,
        CAPACITY_EXHAUSTED
    }

    private static final class Bucket {
        private final ArrayDeque<Long> timestamps = new ArrayDeque<>();

        private void evictExpired(long cutoff) {
            while (!timestamps.isEmpty() && timestamps.peekFirst() < cutoff) {
                timestamps.pollFirst();
            }
        }
    }
}
