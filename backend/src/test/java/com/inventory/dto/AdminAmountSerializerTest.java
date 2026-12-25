package com.inventory.dto;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class AdminAmountSerializerTest {

    private static final String VISIBLE = "\"unitCost\":45.00,\"lineTotal\":450.00";
    private static final String HIDDEN = "\"unitCost\":null,\"lineTotal\":null";

    private final ObjectMapper mapper = new ObjectMapper();

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @ParameterizedTest
    @ValueSource(strings = {"ROLE_ADMIN", "ROLE_DEMO"})
    void writesTheAmountUnchangedForViewersOfAdminFigures(String role) throws Exception {
        assertThat(writeAs(role)).contains(VISIBLE);
    }

    @ParameterizedTest
    @ValueSource(strings = {"ROLE_EMPLOYEE", "ROLE_SOMETHING_NEW", "ADMIN"})
    void writesNullForEveryOtherRole(String role) throws Exception {
        assertThat(writeAs(role)).contains(HIDDEN);
    }

    @Test
    void writesNullWhenNobodyIsSignedIn() throws Exception {
        assertThat(write(new BigDecimal("45.00"))).contains(HIDDEN);
    }

    @Test
    void anUnknownAmountStaysNullForAdministrators() throws Exception {
        signIn("ROLE_ADMIN");
        assertThat(write(null)).contains("\"unitCost\":null");
    }

    private String writeAs(String role) throws Exception {
        signIn(role);
        return write(new BigDecimal("45.00"));
    }

    private static void signIn(String role) {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("viewer", null, role));
    }

    private String write(BigDecimal unitCost) throws Exception {
        return mapper.writeValueAsString(new PurchaseOrderItemResponse(
                1L, 2L, "SKU", "Cable", 10, 0, 10, unitCost, new BigDecimal("450.00")));
    }
}
