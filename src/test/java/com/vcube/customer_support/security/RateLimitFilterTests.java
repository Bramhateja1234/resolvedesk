package com.vcube.customer_support.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import tools.jackson.databind.ObjectMapper;

class RateLimitFilterTests {

    private final ObjectMapper objectMapper = new ObjectMapper();

    private static final class MutableClock extends Clock {
        private final AtomicLong millis;
        private final ZoneId zone;

        private MutableClock(long initialMillis) {
            this(initialMillis, ZoneOffset.UTC);
        }

        private MutableClock(long initialMillis, ZoneId zone) {
            this.millis = new AtomicLong(initialMillis);
            this.zone = zone;
        }

        void advanceMillis(long deltaMs) {
            millis.addAndGet(deltaMs);
        }

        @Override
        public ZoneId getZone() {
            return zone;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return new MutableClock(millis.get(), zone);
        }

        @Override
        public long millis() {
            return millis.get();
        }

        @Override
        public Instant instant() {
            return Instant.ofEpochMilli(millis.get());
        }
    }

    private MockHttpServletResponse sendRequest(
            RateLimitFilter filter,
            String method,
            String uri,
            String remoteAddr) throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest(method, uri);
        req.setRemoteAddr(remoteAddr);
        MockHttpServletResponse res = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();
        filter.doFilter(req, res, chain);
        return res;
    }

    @Test
    void enforcesAuthAndResetThresholdsAndLeavesUnprotectedEndpointsAlone() throws Exception {
        MutableClock clock = new MutableClock(1_000_000L);
        RateLimitFilter filter = new RateLimitFilter(objectMapper, true, 3, 2, 60, 100, 60, clock, false);

        // Protected AUTH endpoint allows exactly 3 then returns 429 with Retry-After and JSON body
        for (int i = 0; i < 3; i++) {
            assertThat(sendRequest(filter, "POST", "/api/users/login", "10.0.0.1").getStatus()).isEqualTo(200);
        }
        MockHttpServletResponse blockedAuth = sendRequest(filter, "POST", "/api/users/login", "10.0.0.1");
        assertThat(blockedAuth.getStatus()).isEqualTo(429);
        assertThat(blockedAuth.getHeader("Retry-After")).isEqualTo("60");
        assertThat(blockedAuth.getContentAsString()).contains("Too many requests");

        // Protected RESET endpoint uses its own threshold (2) and separate bucket from AUTH
        for (int i = 0; i < 2; i++) {
            assertThat(sendRequest(filter, "POST", "/api/users/forgot-password", "10.0.0.1").getStatus()).isEqualTo(200);
        }
        assertThat(sendRequest(filter, "POST", "/api/users/reset-password", "10.0.0.1").getStatus()).isEqualTo(429);

        // Non-POST or unprotected endpoints bypass rate limiting
        assertThat(sendRequest(filter, "GET", "/api/users/login", "10.0.0.1").getStatus()).isEqualTo(200);
        assertThat(sendRequest(filter, "POST", "/api/tickets", "10.0.0.1").getStatus()).isEqualTo(200);
    }

    @Test
    void allowsRequestsAgainAfterWindowExpiresWhileBlockingInsideWindow() throws Exception {
        MutableClock clock = new MutableClock(10_000L);
        RateLimitFilter filter = new RateLimitFilter(objectMapper, true, 2, 2, 60, 100, 60, clock, false);

        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.0.0.2").getStatus()).isEqualTo(200);
        clock.advanceMillis(30_000L);
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.0.0.2").getStatus()).isEqualTo(200);
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.0.0.2").getStatus()).isEqualTo(429);

        // Advance past first request (at t=10_000 -> expires when now - 60_000 > 10_000, i.e. t=70_001)
        clock.advanceMillis(30_001L);
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.0.0.2").getStatus()).isEqualTo(200);
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.0.0.2").getStatus()).isEqualTo(429);
    }

    @Test
    void cleanupRemovesExpiredBucketsAndPreservesActiveBuckets() throws Exception {
        MutableClock clock = new MutableClock(100_000L);
        RateLimitFilter filter = new RateLimitFilter(objectMapper, true, 2, 2, 60, 100, 60, clock, false);

        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.0.0.10").getStatus()).isEqualTo(200);
        clock.advanceMillis(40_000L);
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.0.0.11").getStatus()).isEqualTo(200);
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.0.0.11").getStatus()).isEqualTo(200);

        // Expire 10.0.0.10 (t=100_000) while 10.0.0.11 (t=140_000) remains active
        clock.advanceMillis(20_001L); // now = 160_001, cutoff = 100_001
        int removed = filter.evictExpiredBuckets();

        assertThat(removed).isEqualTo(1);
        assertThat(filter.mapSize()).isEqualTo(1);
        assertThat(filter.trackedBucketCount()).isEqualTo(1);

        // Active bucket 10.0.0.11 MUST still enforce its limit of 2
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.0.0.11").getStatus()).isEqualTo(429);
    }

    @Test
    void enforcesMaxBucketsFailClosedAndReclaimsExpiredSlotsWhenCapacityReached() throws Exception {
        MutableClock clock = new MutableClock(500_000L);
        RateLimitFilter filter = new RateLimitFilter(objectMapper, true, 2, 2, 60, 3, 60, clock, false);

        // Fill capacity with 3 active IPs
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.1.0.1").getStatus()).isEqualTo(200);
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.1.0.2").getStatus()).isEqualTo(200);
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.1.0.3").getStatus()).isEqualTo(200);
        assertThat(filter.mapSize()).isEqualTo(3);
        assertThat(filter.trackedBucketCount()).isEqualTo(3);

        // New untracked IP fails closed with 429 (never silently bypassed or evicting active buckets)
        MockHttpServletResponse overflow = sendRequest(filter, "POST", "/api/users/login", "10.1.0.4");
        assertThat(overflow.getStatus()).isEqualTo(429);
        assertThat(filter.mapSize()).isEqualTo(3);

        // Existing tracked IP under its limit still succeeds
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.1.0.1").getStatus()).isEqualTo(200);
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.1.0.1").getStatus()).isEqualTo(429);

        // Once window passes, new IP triggers throttled expired-bucket cleanup and succeeds
        clock.advanceMillis(60_001L);
        assertThat(sendRequest(filter, "POST", "/api/users/login", "10.1.0.4").getStatus()).isEqualTo(200);
        assertThat(filter.mapSize()).isEqualTo(1);
        assertThat(filter.trackedBucketCount()).isEqualTo(1);
    }

    @Test
    void handlesConcurrentRequestsFromSameIpAndDifferentIpsWithinStrictCapacity() throws Exception {
        MutableClock clock = new MutableClock(900_000L);
        RateLimitFilter filter = new RateLimitFilter(objectMapper, true, 5, 5, 60, 20, 60, clock, false);

        ExecutorService pool = Executors.newFixedThreadPool(16);
        try {
            // 1. Same IP burst: 40 concurrent requests, limit 5 -> strictly 5 allowed, 35 rejected
            CountDownLatch sameStart = new CountDownLatch(1);
            AtomicInteger sameAllowed = new AtomicInteger();
            AtomicInteger sameBlocked = new AtomicInteger();
            List<Callable<Void>> sameTasks = new ArrayList<>();
            for (int i = 0; i < 40; i++) {
                sameTasks.add(() -> {
                    sameStart.await();
                    int code = sendRequest(filter, "POST", "/api/users/login", "192.0.2.1").getStatus();
                    if (code == 200) {
                        sameAllowed.incrementAndGet();
                    } else if (code == 429) {
                        sameBlocked.incrementAndGet();
                    }
                    return null;
                });
            }
            List<Future<Void>> sameFutures = new ArrayList<>();
            for (Callable<Void> task : sameTasks) {
                sameFutures.add(pool.submit(task));
            }
            sameStart.countDown();
            for (Future<Void> f : sameFutures) {
                f.get(5, TimeUnit.SECONDS);
            }
            assertThat(sameAllowed.get()).isEqualTo(5);
            assertThat(sameBlocked.get()).isEqualTo(35);

            // 2. Distinct IP burst + concurrent cleanup: map size MUST never exceed maxBuckets (20)
            CountDownLatch diffStart = new CountDownLatch(1);
            List<Future<Integer>> diffFutures = new ArrayList<>();
            for (int i = 0; i < 60; i++) {
                String ip = "198.51.100." + i;
                diffFutures.add(pool.submit(() -> {
                    diffStart.await();
                    return sendRequest(filter, "POST", "/api/users/login", ip).getStatus();
                }));
            }
            Future<Integer> cleanupFuture = pool.submit(() -> {
                diffStart.await();
                return filter.evictExpiredBuckets();
            });
            diffStart.countDown();

            int allowedDistinct = 0;
            int blockedDistinct = 0;
            for (Future<Integer> f : diffFutures) {
                int status = f.get(5, TimeUnit.SECONDS);
                if (status == 200) {
                    allowedDistinct++;
                } else if (status == 429) {
                    blockedDistinct++;
                }
            }
            cleanupFuture.get(5, TimeUnit.SECONDS);

            // 192.0.2.1 already occupied 1 bucket; at most 19 new buckets can fit
            assertThat(allowedDistinct).isEqualTo(19);
            assertThat(blockedDistinct).isEqualTo(41);
            assertThat(filter.mapSize()).isLessThanOrEqualTo(20);
            assertThat(filter.trackedBucketCount()).isEqualTo(filter.mapSize());
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void validatesConfigurationAndShutsDownSchedulerCleanly() {
        MutableClock clock = new MutableClock(1_000L);
        assertThatThrownBy(() -> new RateLimitFilter(objectMapper, true, 30, 10, 60, 0, 60, clock, false))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("max-buckets");
        assertThatThrownBy(() -> new RateLimitFilter(objectMapper, true, 30, 10, 60, -5, 60, clock, false))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("max-buckets");
        assertThatThrownBy(() -> new RateLimitFilter(objectMapper, true, 30, 10, 60, 100, 0, clock, false))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("cleanup-interval-seconds");

        RateLimitFilter scheduled = new RateLimitFilter(objectMapper, true, 30, 10, 60, 100, 60, clock, true);
        assertThat(scheduled.isSchedulerActive()).isTrue();
        scheduled.destroy();
        assertThat(scheduled.isSchedulerActive()).isFalse();
    }
}
