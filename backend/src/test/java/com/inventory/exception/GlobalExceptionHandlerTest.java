package com.inventory.exception;

import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Cases no real endpoint can produce on demand, through a small controller used only here. */
class GlobalExceptionHandlerTest {

    @Test
    void missingRequiredParameter_returns400AndNamesIt() throws Exception {
        whenServerThrows(() -> null, "/test/required")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Missing required parameter 'from'."));
    }

    @Test
    void failuresInTheServer_stay500AndShowNoDetails() throws Exception {
        expectHidden(() -> new IllegalStateException("secret detail"));
        expectHidden(() -> new NullPointerException("secret detail"));
        expectHidden(() -> new DataIntegrityViolationException("secret detail"));
    }

    @Test
    void mistakeInTheServerCode_isNotBlamedOnTheCaller() throws Exception {
        whenServerThrows(() -> null, "/test/not-in-the-address").andExpect(status().isInternalServerError());
    }

    @Test
    void databaseDown_stays503() throws Exception {
        whenServerThrows(() -> new DataAccessResourceFailureException("secret detail"), "/test/fail")
                .andExpect(status().isServiceUnavailable())
                .andExpect(content().string(not(containsString("secret"))));
    }

    @Test
    void conflict_stays409() throws Exception {
        whenServerThrows(() -> new ObjectOptimisticLockingFailureException("secret detail", null), "/test/fail")
                .andExpect(status().isConflict())
                .andExpect(content().string(not(containsString("secret"))));
    }

    private static void expectHidden(Supplier<RuntimeException> failure) throws Exception {
        whenServerThrows(failure, "/test/fail")
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.message").value("An unexpected error occurred"))
                .andExpect(content().string(not(containsString("secret"))));
    }

    private static ResultActions whenServerThrows(Supplier<RuntimeException> failure, String address) throws Exception {
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new TestController(failure))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        return mockMvc.perform(get(address));
    }

    @RestController
    record TestController(Supplier<RuntimeException> failure) {

        @GetMapping("/test/fail")
        String fail() {
            throw failure.get();
        }

        @GetMapping("/test/required")
        String required(@RequestParam("from") String from) {
            return from;
        }

        @GetMapping("/test/not-in-the-address")
        String wrongMapping(@PathVariable("id") String id) {
            return id;
        }
    }
}
