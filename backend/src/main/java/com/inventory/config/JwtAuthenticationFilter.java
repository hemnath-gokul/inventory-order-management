package com.inventory.config;

import com.inventory.entity.RoleName;
import com.inventory.service.AuthSessionService;
import com.inventory.service.CustomUserDetailsService;
import com.inventory.service.JwtService;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

import java.io.IOException;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtService jwtService;
    private final CustomUserDetailsService userDetailsService;
    private final AuthSessionService authSessionService;
    private final SessionProperties sessionProperties;
    private final HandlerExceptionResolver exceptionResolver;

    public JwtAuthenticationFilter(
            JwtService jwtService,
            CustomUserDetailsService userDetailsService,
            AuthSessionService authSessionService,
            SessionProperties sessionProperties,
            @Qualifier("handlerExceptionResolver") HandlerExceptionResolver exceptionResolver) {
        this.jwtService = jwtService;
        this.userDetailsService = userDetailsService;
        this.authSessionService = authSessionService;
        this.sessionProperties = sessionProperties;
        this.exceptionResolver = exceptionResolver;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith(BEARER_PREFIX)) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = authHeader.substring(BEARER_PREFIX.length()).trim();
        if (token.isEmpty()) {
            filterChain.doFilter(request, response);
            return;
        }

        try {
            String email = jwtService.extractUsername(token);
            if (email != null && SecurityContextHolder.getContext().getAuthentication() == null) {
                Long sessionId = jwtService.extractSessionId(token);
                UserDetails userDetails = sessionId == null
                        ? userDetailsService.loadUserByUsername(email)
                        : authSessionService.findUserOfOpenSession(sessionId);
                if (userDetails.isEnabled() && jwtService.isTokenValid(token, userDetails)
                        && (sessionId != null || isAllowedWithoutSession(userDetails))) {
                    UsernamePasswordAuthenticationToken authentication =
                            new UsernamePasswordAuthenticationToken(
                                    userDetails,
                                    null,
                                    userDetails.getAuthorities());
                    // The sign-out needs the session. Nothing else uses the details.
                    authentication.setDetails(sessionId != null
                            ? sessionId : new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            }
        } catch (JwtException | IllegalArgumentException | UsernameNotFoundException ex) {
            SecurityContextHolder.clearContext();
        } catch (CannotCreateTransactionException | DataAccessResourceFailureException ex) {
            // Answer 503. Letting this escape becomes 401, which signs the user out for no reason.
            exceptionResolver.resolveException(request, response, null, ex);
            return;
        }

        filterChain.doFilter(request, response);
    }

    /** With sessions on, only the read-only demo works without one. Tokens from before need a new sign-in. */
    private boolean isAllowedWithoutSession(UserDetails user) {
        return !sessionProperties.isEnabled() || user.getAuthorities().stream()
                .anyMatch(authority -> RoleName.ROLE_DEMO.name().equals(authority.getAuthority()));
    }
}
