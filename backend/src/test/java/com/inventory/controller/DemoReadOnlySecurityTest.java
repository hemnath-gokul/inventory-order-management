package com.inventory.controller;

import com.inventory.config.ClientAddress;
import com.inventory.config.ClockConfig;
import com.inventory.config.CorsConfig;
import com.inventory.config.RestAccessDeniedHandler;
import com.inventory.config.RestAuthenticationEntryPoint;
import com.inventory.config.SecurityConfig;
import com.inventory.config.SessionCookies;
import com.inventory.config.SessionProperties;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CategoryResponse;
import com.inventory.dto.DemoLoginStatusResponse;
import com.inventory.dto.LoginResponse;
import com.inventory.dto.PageResponse;
import com.inventory.dto.UserResponse;
import com.inventory.dto.UserSummaryResponse;
import com.inventory.service.AuthService;
import com.inventory.service.CategoryService;
import com.inventory.service.AuthSessionService;
import com.inventory.service.CustomUserDetailsService;
import com.inventory.service.JwtService;
import com.inventory.service.UserService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The demo account must be able to look at everything and change nothing.
 */
@WebMvcTest({CategoryController.class, AuthController.class, UserController.class})
@Import({SecurityConfig.class, CorsConfig.class, RestAuthenticationEntryPoint.class, RestAccessDeniedHandler.class,
        SessionProperties.class, SessionCookies.class, ClientAddress.class, ClockConfig.class})
class DemoReadOnlySecurityTest {

    private static final String CATEGORY_JSON = "{\"name\":\"Snacks\",\"description\":\"Chips\"}";

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private CategoryService categoryService;

    @MockitoBean
    private AuthService authService;

    @MockitoBean
    private UserService userService;

    @MockitoBean
    private JwtService jwtService;

    @MockitoBean
    private AuthSessionService authSessionService;

    @MockitoBean
    private CustomUserDetailsService customUserDetailsService;

    @Test
    @WithMockUser(username = "demo@stockledger.app", roles = "DEMO")
    void demoUserCanReadCatalog() throws Exception {
        when(categoryService.list(any(), any(), any())).thenReturn(new PageResponse<>(List.of(), 0, 20, 0, 0));

        mockMvc.perform(get("/api/categories")).andExpect(status().isOk());
    }

    @Test
    @WithMockUser(username = "demo@stockledger.app", roles = "DEMO")
    void demoUserGets403OnEveryWriteMethod() throws Exception {
        mockMvc.perform(post("/api/categories").contentType(MediaType.APPLICATION_JSON).content(CATEGORY_JSON))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
        mockMvc.perform(put("/api/categories/1").contentType(MediaType.APPLICATION_JSON).content(CATEGORY_JSON))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/categories/1")).andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/users/1/status").contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":false}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/auth/change-password").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"x\",\"newPassword\":\"Password123\"}"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(categoryService, userService);
    }

    @Test
    @WithMockUser(username = "admin@inventory.local", roles = "ADMIN")
    void adminCanStillWrite() throws Exception {
        when(categoryService.create(any(CategoryRequest.class))).thenReturn(
                new CategoryResponse(1L, "Snacks", "Chips", true, LocalDateTime.now(), LocalDateTime.now()));

        mockMvc.perform(post("/api/categories").contentType(MediaType.APPLICATION_JSON).content(CATEGORY_JSON))
                .andExpect(status().isCreated());
    }

    @Test
    @WithMockUser(username = "demo@stockledger.app", roles = "DEMO")
    void demoUserSeesUsersWithMaskedEmails() throws Exception {
        UserResponse owner = new UserResponse(1L, "Store Owner", "owner@example.com", "ROLE_ADMIN", true,
                LocalDateTime.now(), LocalDateTime.now());
        when(userService.listUsers(any(), any())).thenReturn(new PageResponse<>(List.of(owner), 0, 20, 1, 1));

        mockMvc.perform(get("/api/users"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].email").value("o****@example.com"))
                .andExpect(jsonPath("$.content[0].fullName").value("Store Owner"));
    }

    @Test
    @WithMockUser(username = "admin@inventory.local", roles = "ADMIN")
    void adminSeesRealEmails() throws Exception {
        UserResponse owner = new UserResponse(1L, "Store Owner", "owner@example.com", "ROLE_ADMIN", true,
                LocalDateTime.now(), LocalDateTime.now());
        when(userService.listUsers(any(), any())).thenReturn(new PageResponse<>(List.of(owner), 0, 20, 1, 1));

        mockMvc.perform(get("/api/users"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].email").value("owner@example.com"));
    }

    @Test
    @WithMockUser(username = "staff@inventory.local", roles = "EMPLOYEE")
    void employeeStillCannotListUsers() throws Exception {
        mockMvc.perform(get("/api/users")).andExpect(status().isForbidden());
    }

    @Test
    void demoLoginEndpointsArePublic() throws Exception {
        when(authService.demoStatus()).thenReturn(new DemoLoginStatusResponse(true));
        when(authService.demoLogin(anyString())).thenReturn(new LoginResponse("jwt-token", "Bearer", 3600000L,
                new UserSummaryResponse(9L, "Demo Recruiter", "demo@stockledger.app", "ROLE_DEMO")));

        mockMvc.perform(get("/api/auth/demo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true));
        mockMvc.perform(post("/api/auth/demo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").value("jwt-token"))
                .andExpect(jsonPath("$.user.role").value("ROLE_DEMO"));
    }

    @Test
    void anonymousWriteIsStillUnauthorized() throws Exception {
        mockMvc.perform(post("/api/categories").contentType(MediaType.APPLICATION_JSON).content(CATEGORY_JSON))
                .andExpect(status().isUnauthorized());
    }
}
