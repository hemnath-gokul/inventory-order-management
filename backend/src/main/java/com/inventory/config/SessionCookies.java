package com.inventory.config;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.util.Arrays;

/**
 * The two cookies of a signed-in browser. No script can read them, and other websites cannot make the browser
 * send them. The name prefix makes the browser enforce these rules (RFC 10017).
 */
@Component
@RequiredArgsConstructor
public class SessionCookies {

    public static final String REFRESH = "__Host-Http-stockledger_refresh";
    public static final String CSRF = "__Host-Http-stockledger_csrf";
    private static final String SAME_SITE = "Strict";

    private final Clock clock;

    public static CookieCsrfTokenRepository csrfRepository() {
        CookieCsrfTokenRepository repository = new CookieCsrfTokenRepository();
        repository.setCookieName(CSRF);
        repository.setCookiePath("/");
        repository.setCookieCustomizer(cookie -> cookie.httpOnly(true).secure(true).sameSite(SAME_SITE));
        return repository;
    }

    public static String readRefresh(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        return cookies == null ? null : Arrays.stream(cookies)
                .filter(cookie -> REFRESH.equals(cookie.getName()))
                .map(Cookie::getValue).findFirst().orElse(null);
    }

    public void writeRefresh(HttpServletResponse response, String token, long endsAtEpoch) {
        write(response, token, Duration.ofSeconds(endsAtEpoch - clock.instant().getEpochSecond()));
    }

    public void clearRefresh(HttpServletResponse response) {
        write(response, "", Duration.ZERO);
    }

    private static void write(HttpServletResponse response, String value, Duration maxAge) {
        response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from(REFRESH, value)
                .path("/").httpOnly(true).secure(true).sameSite(SAME_SITE).maxAge(maxAge).build().toString());
    }
}
