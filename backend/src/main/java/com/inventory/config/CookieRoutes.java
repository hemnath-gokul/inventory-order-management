package com.inventory.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * Checks the {@code Origin} of the routes that use the session cookie. Together with the CSRF token it stops
 * another website from signing somebody in or out. A missing Origin is refused too: browsers always send it here.
 */
public class CookieRoutes extends OncePerRequestFilter {

    // Like the controller, these also match a path with encoded letters. Comparing the text would miss it.
    private static final RequestMatcher SIGN_OUT = post("/api/auth/logout");
    private static final RequestMatcher ALL =
            new OrRequestMatcher(post("/api/auth/session"), post("/api/auth/refresh"), SIGN_OUT);

    private final List<String> allowedOrigins;
    private final RestAccessDeniedHandler refuse;

    CookieRoutes(List<String> allowedOrigins, RestAccessDeniedHandler refuse) {
        this.allowedOrigins = allowedOrigins.stream().map(String::trim).toList();
        this.refuse = refuse;
    }

    /** A sign-out with only a bearer token comes from a script. Other websites cannot send that header. */
    static boolean needsProtection(HttpServletRequest request) {
        if (!ALL.matches(request)) {
            return false;
        }
        boolean onlyBearer = request.getHeader(HttpHeaders.AUTHORIZATION) != null
                && SessionCookies.readRefresh(request) == null;
        return !(onlyBearer && SIGN_OUT.matches(request));
    }

    private static RequestMatcher post(String path) {
        return PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.POST, path);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (needsProtection(request) && !allowedOrigins.contains(request.getHeader(HttpHeaders.ORIGIN))) {
            refuse.handle(request, response, new OriginNotAllowedException());
            return;
        }
        chain.doFilter(request, response);
    }

    static class OriginNotAllowedException extends AccessDeniedException {
        OriginNotAllowedException() {
            super("The Origin of this request is not allowed");
        }
    }
}
