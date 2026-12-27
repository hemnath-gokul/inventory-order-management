package com.inventory;

import com.inventory.config.LoginRateLimiter;
import com.inventory.config.SessionCookies;
import com.inventory.service.JwtService;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.net.URI;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** The routes of a browser: cookie rules, CSRF, Origin, sign-out and every ending of a session (US1, US2, US4). */
@TestPropertySource(properties = {"app.cors.allowed-origins=https://shop.test",
        "app.proxy.shared-secret=integration-test-proxy-secret-0123456789"})
class BrowserSessionIntegrationTest extends AbstractSessionTest {

    private static final String PASSWORD = "Password1";
    private static final String ORIGIN = "https://shop.test";

    @Autowired MockMvc mockMvc;
    @Autowired JwtService jwtService;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired LoginRateLimiter loginRateLimiter;

    @BeforeEach
    void setPassword() {
        jdbc.update("UPDATE users SET password_hash = ? WHERE id = ?", passwordEncoder.encode(PASSWORD), userId);
        jdbc.update("DELETE FROM login_attempts");
    }

    @Test
    void signInRenewSignOut() throws Exception {
        Browser browser = new Browser();
        MockHttpServletResponse signIn = browser.signIn();
        assertThat(signIn.getStatus()).isEqualTo(200);
        assertThat(signIn.getHeader(HttpHeaders.CACHE_CONTROL)).contains("no-store");
        assertThat(signIn.getHeaders(HttpHeaders.SET_COOKIE)).filteredOn(c -> c.startsWith(SessionCookies.REFRESH))
                .singleElement().asString().contains("Path=/", "Secure", "HttpOnly", "SameSite=Strict", "Max-Age=604800")
                .doesNotContain("Domain");
        assertThat(signIn.getContentAsString()).doesNotContain(browser.cookies.get(SessionCookies.REFRESH));
        assertThat((Integer) JsonPath.read(signIn.getContentAsString(), "$.expiresIn")).isEqualTo(900_000);
        String firstToken = browser.accessToken;
        assertThat(status(firstToken)).isEqualTo(200);

        CLOCK.advance(Duration.ofMinutes(15));
        assertThat(status(firstToken)).isEqualTo(401);
        String cookieBefore = browser.cookies.get(SessionCookies.REFRESH);
        MockHttpServletResponse renewed = browser.send("/api/auth/refresh", null);
        assertThat(renewed.getStatus()).isEqualTo(200);
        assertThat(browser.cookies.get(SessionCookies.REFRESH)).isNotEqualTo(cookieBefore);
        String secondToken = browser.accessToken;
        assertThat(jwtService.extractSessionId(secondToken)).isEqualTo(jwtService.extractSessionId(firstToken));
        assertThat(status(secondToken)).isEqualTo(200);

        String lastCookie = browser.cookies.get(SessionCookies.REFRESH);
        assertThat(browser.send("/api/auth/logout", null).getStatus()).isEqualTo(204);
        assertThat(browser.cookies).doesNotContainKey(SessionCookies.REFRESH);
        assertThat(status(secondToken)).isEqualTo(401);
        browser.cookies.put(SessionCookies.REFRESH, lastCookie);
        MockHttpServletResponse late = browser.send("/api/auth/refresh", null);
        assertThat(late.getStatus()).isEqualTo(401);
        assertThat(browser.cookies).doesNotContainKey(SessionCookies.REFRESH);
        assertThat(browser.send("/api/auth/logout", null).getStatus()).isEqualTo(204);
    }

    @Test
    void theAccessTokenNeverOutlivesTheSession() throws Exception {
        Browser browser = new Browser();
        browser.signIn();
        for (int hour = 0; hour < 7 * 24 - 1; hour += 23) {
            CLOCK.advance(Duration.ofHours(Math.min(23, 7 * 24 - 1 - hour)));
            browser.send("/api/auth/refresh", null);
        }
        CLOCK.advance(Duration.ofMinutes(50));

        String body = browser.send("/api/auth/refresh", null).getContentAsString();

        assertThat((Integer) JsonPath.read(body, "$.expiresIn")).isEqualTo(600_000);
        CLOCK.advance(Duration.ofMinutes(10));
        assertThat(status(browser.accessToken)).isEqualTo(401);
        assertThat(browser.send("/api/auth/refresh", null).getStatus()).isEqualTo(401);
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/auth/session", "/api/auth/refresh", "/api/auth/logout",
            "/api/auth/%72efresh", "/api/auth/logou%74"})
    void withoutTokenOrWithAForeignOriginNothingHappens(String path) throws Exception {
        Browser browser = new Browser();
        browser.signIn();
        String body = path.endsWith("session") ? credentials(PASSWORD) : null;
        int sessionsBefore = openSessions();

        assertRefused(browser.sendAs(path, body, ORIGIN, null), "CSRF_TOKEN");
        assertRefused(browser.sendAs(path, body, ORIGIN, "wrong"), "CSRF_TOKEN");
        assertRefused(browser.sendAs(path, body, null, browser.csrf), "ORIGIN");
        assertThat(browser.sendAs(path, body, "https://evil.test", browser.csrf).getStatus()).isEqualTo(403);
        assertThat(browser.sendAs(path, body, "https://shop.test.evil.test", browser.csrf).getStatus()).isEqualTo(403);
        assertThat(browser.sendAs(path, body, "null", browser.csrf).getStatus()).isEqualTo(403);

        assertThat(openSessions()).isEqualTo(sessionsBefore);
        assertThat(status(browser.accessToken)).isEqualTo(200);
        assertThat(browser.send("/api/auth/refresh", null).getStatus()).isEqualTo(200);
    }

    @Test
    void theCsrfTokenChangesWithSignInAndSignOut() throws Exception {
        Browser browser = new Browser();
        browser.loadCsrf();
        String before = browser.cookies.get(SessionCookies.CSRF);
        browser.signIn();
        String signedIn = browser.cookies.get(SessionCookies.CSRF);
        browser.send("/api/auth/logout", null);

        assertThat(signedIn).isNotEqualTo(before);
        assertThat(browser.cookies.get(SessionCookies.CSRF)).isNotEqualTo(signedIn);
        // The new token arrived with the answer, so the next sign-in needs no extra request.
        assertThat(browser.send("/api/auth/session", credentials(PASSWORD)).getStatus()).isEqualTo(200);
    }

    /** Spring Security clears the CSRF cookie at every request with a bearer token, unless it is told not to. */
    @Test
    void ordinaryRequestsLeaveTheCookiesAlone() throws Exception {
        Browser browser = new Browser();
        browser.signIn();

        MockHttpServletResponse answer = perform(browser.withCookies(get("/api/auth/me"))
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + browser.accessToken));

        assertThat(answer.getStatus()).isEqualTo(200);
        assertThat(answer.getHeaders(HttpHeaders.SET_COOKIE)).isEmpty();
    }

    @Test
    void passwordChangeEndsEveryDevice_andResetAndDisableToo() throws Exception {
        Browser one = new Browser();
        Browser two = new Browser();
        one.signIn();
        two.signIn();
        String script = scriptToken(PASSWORD);

        MockHttpServletResponse changed = perform(post("/api/auth/change-password").contentType(MediaType.APPLICATION_JSON)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + one.accessToken)
                .cookie(new Cookie(SessionCookies.REFRESH, one.cookies.get(SessionCookies.REFRESH)))
                .content("{\"currentPassword\":\"" + PASSWORD + "\",\"newPassword\":\"Password2\"}"));
        assertThat(changed.getStatus()).isEqualTo(200);
        assertThat(changed.getCookie(SessionCookies.REFRESH).getMaxAge()).isZero();
        assertEnded(one, two, script);

        String admin = adminToken();
        one.signIn("Password2");
        script = scriptToken("Password2");
        assertThat(perform(post("/api/users/" + userId + "/reset-password").contentType(MediaType.APPLICATION_JSON)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + admin).content("{\"newPassword\":\"Password3\"}"))
                .getStatus()).isEqualTo(200);
        assertEnded(one, one, script);

        one.signIn("Password3");
        script = scriptToken("Password3");
        setEnabled(admin, false);
        setEnabled(admin, true);
        assertEnded(one, one, script);
        assertThat(jdbc.queryForList("SELECT DISTINCT revoke_reason FROM auth_sessions WHERE user_id = ?",
                String.class, userId)).containsExactlyInAnyOrder("PASSWORD_CHANGE", "ADMIN_RESET", "ACCOUNT_DISABLED");
        assertThat(status(admin)).isEqualTo(200);
    }

    @Test
    void aChangedRoleCountsAtOnce() throws Exception {
        Browser browser = new Browser();
        browser.signIn();
        assertThat(usersStatus(browser.accessToken)).isEqualTo(403);

        jdbc.update("UPDATE users SET role_id = (SELECT id FROM roles WHERE name = 'ROLE_ADMIN') WHERE id = ?", userId);

        assertThat(usersStatus(browser.accessToken)).isEqualTo(200);
    }

    @Test
    void oldTokensWithoutASessionStop_exceptForTheDemo() throws Exception {
        var user = new com.inventory.entity.User();
        user.setEmail(EMAIL);
        var role = new com.inventory.entity.Role();
        role.setName(com.inventory.entity.RoleName.ROLE_EMPLOYEE);
        user.setRole(role);

        assertThat(status(jwtService.generateToken(user))).isEqualTo(401);
        MockHttpServletResponse demo = perform(post("/api/auth/demo"));
        assertThat(demo.getHeaders(HttpHeaders.SET_COOKIE)).isEmpty();
        assertThat(status(JsonPath.read(demo.getContentAsString(), "$.accessToken"))).isEqualTo(200);
    }

    @Test
    void theDemoRouteNeverTouchesABrowserSession() throws Exception {
        Browser browser = new Browser();
        browser.signIn();

        MockHttpServletResponse demo = perform(post("/api/auth/demo")
                .cookie(new Cookie(SessionCookies.REFRESH, browser.cookies.get(SessionCookies.REFRESH))));

        assertThat(demo.getStatus()).isEqualTo(200);
        assertThat(demo.getHeaders(HttpHeaders.SET_COOKIE)).isEmpty();
        assertThat(status(browser.accessToken)).isEqualTo(200);
    }

    @Test
    void scriptNeedsNoCsrfToken_andItsSignOutWorksAtOnce() throws Exception {
        String token = scriptToken(PASSWORD);
        assertThat(status(token)).isEqualTo(200);

        assertThat(perform(post("/api/auth/logout").header(HttpHeaders.AUTHORIZATION, "Bearer " + token)).getStatus())
                .isEqualTo(204);

        assertThat(status(token)).isEqualTo(401);
    }

    @Test
    void bothSignInRoutesShareOneLimit_andVisitorsAreCountedApart() throws Exception {
        Browser browser = new Browser();
        browser.loadCsrf();
        int refused = 0;
        for (int i = 0; i < 40 && refused == 0; i++) {
            MockHttpServletRequestBuilder attempt = i % 2 == 0
                    ? post("/api/auth/login") : browser.request("/api/auth/session", ORIGIN, browser.csrf);
            if (perform(fromVisitor(attempt, "203.0.113.9").contentType(MediaType.APPLICATION_JSON)
                    .content(credentials("Wrong1234"))).getStatus() == 429) {
                refused = i;
            }
        }
        assertThat(refused).isPositive();
        assertThat(jdbc.queryForList("SELECT * FROM login_attempts").toString()).doesNotContain("Wrong1234");

        // Same account and same proxy, but another visitor.
        assertThat(perform(fromVisitor(post("/api/auth/login"), "198.51.100.2").contentType(MediaType.APPLICATION_JSON)
                .content(credentials(PASSWORD))).getStatus()).isEqualTo(200);
    }

    private static MockHttpServletRequestBuilder fromVisitor(MockHttpServletRequestBuilder request, String address) {
        return request.header("x-stockledger-proxy", "integration-test-proxy-secret-0123456789")
                .header("x-vercel-forwarded-for", address);
    }

    private void assertEnded(Browser one, Browser two, String script) throws Exception {
        assertThat(status(one.accessToken)).isEqualTo(401);
        assertThat(status(two.accessToken)).isEqualTo(401);
        assertThat(status(script)).isEqualTo(401);
        assertThat(two.send("/api/auth/refresh", null).getStatus()).isEqualTo(401);
        assertThat(openSessions()).isZero();
    }

    private static void assertRefused(MockHttpServletResponse response, String code) throws Exception {
        assertThat(response.getStatus()).isEqualTo(403);
        assertThat((String) JsonPath.read(response.getContentAsString(), "$.code")).isEqualTo(code);
        assertThat(response.getHeaders(HttpHeaders.SET_COOKIE)).noneMatch(c -> c.startsWith(SessionCookies.REFRESH));
    }

    private int openSessions() {
        return count("SELECT COUNT(*) FROM auth_sessions WHERE user_id = ? AND revoked_at_epoch IS NULL", userId);
    }

    private void setEnabled(String admin, boolean enabled) throws Exception {
        assertThat(perform(patch("/api/users/" + userId + "/status").contentType(MediaType.APPLICATION_JSON)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + admin).content("{\"enabled\":" + enabled + "}"))
                .getStatus()).isEqualTo(200);
    }

    private String adminToken() throws Exception {
        return tokenOf(perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"admin@inventory.local\",\"password\":\"Admin1234\"}")));
    }

    private String scriptToken(String password) throws Exception {
        return tokenOf(perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(credentials(password))));
    }

    private static String tokenOf(MockHttpServletResponse response) throws Exception {
        assertThat(response.getHeaders(HttpHeaders.SET_COOKIE)).isEmpty();
        return JsonPath.read(response.getContentAsString(), "$.accessToken");
    }

    private static String credentials(String password) {
        return "{\"email\":\"" + EMAIL + "\",\"password\":\"" + password + "\"}";
    }

    private int status(String accessToken) throws Exception {
        return perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)).getStatus();
    }

    private int usersStatus(String accessToken) throws Exception {
        return perform(get("/api/users").header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)).getStatus();
    }

    private MockHttpServletResponse perform(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request).andReturn().getResponse();
    }

    /** Keeps cookies and the CSRF token like the web app will. */
    private final class Browser {

        final Map<String, String> cookies = new HashMap<>();
        String csrf;
        String accessToken;

        void loadCsrf() throws Exception {
            MockHttpServletResponse response = perform(withCookies(get("/api/auth/csrf")));
            keep(response);
            csrf = JsonPath.read(response.getContentAsString(), "$.token");
            assertThat((String) JsonPath.read(response.getContentAsString(), "$.headerName")).isEqualTo("X-XSRF-TOKEN");
        }

        MockHttpServletResponse signIn() throws Exception {
            return signIn(PASSWORD);
        }

        MockHttpServletResponse signIn(String password) throws Exception {
            loadCsrf();
            return send("/api/auth/session", credentials(password));
        }

        MockHttpServletResponse send(String path, String body) throws Exception {
            return sendAs(path, body, ORIGIN, csrf);
        }

        MockHttpServletResponse sendAs(String path, String body, String origin, String token) throws Exception {
            MockHttpServletRequestBuilder request = request(path, origin, token);
            if (body != null) {
                request.contentType(MediaType.APPLICATION_JSON).content(body);
            }
            MockHttpServletResponse response = perform(request);
            keep(response);
            return response;
        }

        MockHttpServletRequestBuilder request(String path, String origin, String token) {
            // A ready address, so that an encoded letter stays encoded.
            MockHttpServletRequestBuilder request = withCookies(post(URI.create(path)));
            if (origin != null) {
                request.header(HttpHeaders.ORIGIN, origin);
            }
            if (token != null) {
                request.header("X-XSRF-TOKEN", token);
            }
            return request;
        }

        private MockHttpServletRequestBuilder withCookies(MockHttpServletRequestBuilder request) {
            cookies.forEach((name, value) -> request.cookie(new Cookie(name, value)));
            return request;
        }

        private void keep(MockHttpServletResponse response) throws Exception {
            for (Cookie cookie : response.getCookies()) {
                if (cookie.getMaxAge() == 0) {
                    cookies.remove(cookie.getName());
                } else {
                    cookies.put(cookie.getName(), cookie.getValue());
                }
            }
            if (response.getHeader("X-XSRF-TOKEN") != null) {
                csrf = response.getHeader("X-XSRF-TOKEN");
            }
            if (response.getStatus() == 200 && response.getContentAsString().contains("accessToken")) {
                accessToken = JsonPath.read(response.getContentAsString(), "$.accessToken");
            }
        }
    }
}
