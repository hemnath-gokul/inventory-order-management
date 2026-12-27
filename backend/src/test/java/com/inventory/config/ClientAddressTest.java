package com.inventory.config;

import com.inventory.MovableClock;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.web.MockHttpServletRequest;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** The table in specs/001-refresh-tokens/architecture.md, section 16 (D13, FR-016). */
@ExtendWith(OutputCaptureExtension.class)
class ClientAddressTest {

    private static final String SECRET = "unit-test-proxy-secret-0123456789abcdef";
    private static final String PREVIOUS = "unit-test-older-secret-0123456789abcdef";
    private static final String CALLER = "10.0.0.7";
    private static final String VISITOR = "203.0.113.9";

    private final MovableClock clock = new MovableClock();
    private final ClientAddress addresses = new ClientAddress(SECRET, PREVIOUS, clock);

    @Test
    void visitorCounts_withTheCurrentOrThePreviousSecret() {
        assertThat(addresses.of(request(SECRET, VISITOR))).isEqualTo(VISITOR);
        assertThat(addresses.of(request(PREVIOUS, VISITOR))).isEqualTo(VISITOR);
    }

    @Test
    void inventedAddressIsIgnored_withoutOrWithAWrongSecret() {
        assertThat(addresses.of(request(null, VISITOR))).isEqualTo(CALLER);
        assertThat(addresses.of(request("", VISITOR))).isEqualTo(CALLER);
        assertThat(addresses.of(request(SECRET + "x", VISITOR))).isEqualTo(CALLER);

        MockHttpServletRequest twoSecrets = request("wrong", VISITOR);
        twoSecrets.addHeader(ClientAddress.SECRET_HEADER, SECRET);
        assertThat(addresses.of(twoSecrets)).isEqualTo(CALLER);
    }

    @Test
    void afterTheChangeTheOldSecretStopsWorking() {
        ClientAddress changed = new ClientAddress(SECRET, "", clock);

        assertThat(changed.of(request(SECRET, VISITOR))).isEqualTo(VISITOR);
        assertThat(changed.of(request(PREVIOUS, VISITOR))).isEqualTo(CALLER);
    }

    @Test
    void withoutASecretEverythingIsAsBefore() {
        ClientAddress off = new ClientAddress("", "", clock);

        assertThat(off.of(request("", VISITOR))).isEqualTo(CALLER);
        assertThat(off.of(request(SECRET, VISITOR))).isEqualTo(CALLER);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "shop.example", "localhost", "203.0.113", "203.0.113.256", "203.0.113.9, 10.1.1.1",
            "203.0.113.9:443", "[2001:db8::1]", "fe80::1%eth0", "::::", "abc", "1:2"})
    void anythingButOneAddressIsIgnored(String value) {
        assertThat(addresses.of(request(SECRET, value))).isEqualTo(CALLER);
    }

    @Test
    void twoAddressHeadersOrNoneAreIgnored() {
        MockHttpServletRequest two = request(SECRET, VISITOR);
        two.addHeader(ClientAddress.ADDRESS_HEADER, "198.51.100.2");

        assertThat(addresses.of(two)).isEqualTo(CALLER);
        assertThat(addresses.of(request(SECRET, null))).isEqualTo(CALLER);
    }

    @ParameterizedTest
    @CsvSource({"2001:db8::1, 2001:DB8:0:0:0:0:0:1", "::ffff:203.0.113.9, 203.0.113.9"})
    void oneAddressInTwoSpellingsIsOneVisitor(String one, String other) {
        assertThat(addresses.of(request(SECRET, one))).isEqualTo(addresses.of(request(SECRET, other)));
    }

    @Test
    void warnsOncePerMinute_withoutTheSecretOrTheAddress(CapturedOutput output) {
        for (int i = 0; i < 50; i++) {
            addresses.of(request("wrong-secret-value", VISITOR));
        }
        clock.advance(Duration.ofSeconds(60));
        addresses.of(request("wrong-secret-value", VISITOR));

        assertThat(output.getAll().split("wrong proxy secret", -1)).hasSize(3);
        assertThat(output).doesNotContain(SECRET, PREVIOUS, "wrong-secret-value", VISITOR);
    }

    @Test
    void aWeakSettingStopsTheStart() {
        assertThatThrownBy(() -> new ClientAddress("short", "", clock)).hasMessageContaining("PROXY_SHARED_SECRET");
        assertThatThrownBy(() -> new ClientAddress(SECRET, "short", clock))
                .hasMessageContaining("PROXY_SHARED_SECRET_PREVIOUS").hasMessageNotContaining("short ");
        assertThatThrownBy(() -> new ClientAddress("", PREVIOUS, clock)).isInstanceOf(IllegalStateException.class);
    }

    private static MockHttpServletRequest request(String secret, String address) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr(CALLER);
        if (secret != null) {
            request.addHeader(ClientAddress.SECRET_HEADER, secret);
        }
        if (address != null) {
            request.addHeader(ClientAddress.ADDRESS_HEADER, address);
        }
        return request;
    }
}
