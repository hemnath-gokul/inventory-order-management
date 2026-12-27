package com.inventory.config;

import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;

/**
 * The address of the visitor, for the login limit (decision D13). Requests that come through our website carry
 * Vercel's address header. It counts only together with a secret that our Vercel project adds, because anybody
 * can call this server directly and invent a header. In every other case the address from Railway counts.
 */
@Slf4j
@Component
public class ClientAddress {

    static final String SECRET_HEADER = "X-StockLedger-Proxy";
    static final String ADDRESS_HEADER = "X-Vercel-Forwarded-For";
    private static final int MIN_SECRET_LENGTH = 32;
    private static final long WARN_EVERY_SECONDS = 60;
    private static final Pattern IPV4 =
            Pattern.compile("((25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)(\\.(?!$)|$)){4}");
    /** Only these characters, so that Java never asks a name server. */
    private static final Pattern IPV6_CHARACTERS = Pattern.compile("(?=.*:)[0-9A-Fa-f:.]{2,45}");

    private final String secret;
    private final String previousSecret;
    private final Clock clock;
    private final AtomicLong lastWarning = new AtomicLong();

    public ClientAddress(@Value("${app.proxy.shared-secret:}") String secret,
            @Value("${app.proxy.previous-shared-secret:}") String previousSecret, Clock clock) {
        this.secret = secret.trim();
        this.previousSecret = previousSecret.trim();
        this.clock = clock;
        requireStrong("PROXY_SHARED_SECRET", this.secret);
        requireStrong("PROXY_SHARED_SECRET_PREVIOUS", this.previousSecret);
        if (this.secret.isEmpty() && !this.previousSecret.isEmpty()) {
            throw new IllegalStateException("PROXY_SHARED_SECRET_PREVIOUS needs PROXY_SHARED_SECRET");
        }
    }

    public String of(HttpServletRequest request) {
        List<String> given = Collections.list(request.getHeaders(SECRET_HEADER));
        if (secret.isEmpty() || given.isEmpty()) {
            return request.getRemoteAddr();
        }
        List<String> addresses = Collections.list(request.getHeaders(ADDRESS_HEADER));
        if (given.size() == 1 && isOurSecret(given.getFirst()) && addresses.size() == 1) {
            String address = normalize(addresses.getFirst().trim());
            if (address != null) {
                return address;
            }
        }
        warnSometimes();
        return request.getRemoteAddr();
    }

    private boolean isOurSecret(String given) {
        // Both are always compared, so the time tells nothing about which one is right.
        boolean current = same(given, secret);
        boolean previous = !previousSecret.isEmpty() & same(given, previousSecret);
        return current | previous;
    }

    private static boolean same(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    private static String normalize(String address) {
        if (IPV4.matcher(address).matches()) {
            return address;
        }
        if (!IPV6_CHARACTERS.matcher(address).matches()) {
            return null;
        }
        try {
            return InetAddress.getByName(address).getHostAddress();
        } catch (UnknownHostException ex) {
            return null;
        }
    }

    private void warnSometimes() {
        long now = clock.instant().getEpochSecond();
        long last = lastWarning.get();
        if (now - last >= WARN_EVERY_SECONDS && lastWarning.compareAndSet(last, now)) {
            log.warn("A request had a wrong proxy secret or no valid visitor address. The login limit uses the "
                    + "address of the caller. If this repeats, compare PROXY_SHARED_SECRET on Vercel and Railway");
        }
    }

    private static void requireStrong(String name, String value) {
        if (!value.isEmpty() && value.length() < MIN_SECRET_LENGTH) {
            throw new IllegalStateException(name + " must have at least " + MIN_SECRET_LENGTH + " characters");
        }
    }
}
