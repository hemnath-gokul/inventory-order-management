package com.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.CreateUserRequest;
import com.inventory.dto.LoginRequest;
import com.inventory.dto.SupplierRequest;
import com.inventory.dto.UpdateProductRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class CatalogIntegrationTest extends AbstractMySqlIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void unauthenticatedRequests_return401() throws Exception {
        mockMvc.perform(get("/api/categories"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/suppliers"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/products"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void employeeCanReadButCannotMutateCatalog_returns200And403() throws Exception {
        String adminToken = loginAndGetToken("admin@inventory.local", "Admin1234");

        mockMvc.perform(post("/api/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateUserRequest(
                                "Catalog Viewer",
                                "catalog.emp@inventory.local",
                                "Employee1",
                                "EMPLOYEE"))))
                .andExpect(status().isCreated());

        String employeeToken = loginAndGetToken("catalog.emp@inventory.local", "Employee1");

        mockMvc.perform(get("/api/categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + employeeToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/suppliers")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + employeeToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/products")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + employeeToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CategoryRequest("Blocked", null))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/suppliers")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new SupplierRequest("Blocked Sup", null, null, null, null))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/products")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateProductRequest(
                                "BLK-001", "Blocked Prod", null, 1L, null,
                                new BigDecimal("10.00"), null, 1, 5))))
                .andExpect(status().isForbidden());
    }

    @Test
    void adminCrudDuplicatesSoftDeleteGuardsAndQuantityPreservation() throws Exception {
        String adminToken = loginAndGetToken("admin@inventory.local", "Admin1234");

        // Create category (201) + duplicate category name (409)
        MvcResult catResult = mockMvc.perform(post("/api/categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new CategoryRequest("Peripherals", "Input devices"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Peripherals"))
                .andReturn();
        long categoryId = objectMapper.readTree(catResult.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(post("/api/categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new CategoryRequest("peripherals", "Duplicate"))))
                .andExpect(status().isConflict());

        // Create supplier (201)
        MvcResult supResult = mockMvc.perform(post("/api/suppliers")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                new SupplierRequest("Keychron Global", "Alex", "alex@keychron.example", "555-0100", "Austin, TX"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Keychron Global"))
                .andReturn();
        long supplierId = objectMapper.readTree(supResult.getResponse().getContentAsString()).get("id").asLong();

        // Create product (201) + duplicate SKU (409)
        CreateProductRequest createProduct = new CreateProductRequest(
                "peri-kb-01",
                "Wireless Keyboard",
                "75% mechanical",
                categoryId,
                supplierId,
                new BigDecimal("129.99"),
                new BigDecimal("70.00"),
                15,
                5);

        MvcResult prodResult = mockMvc.perform(post("/api/products")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createProduct)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sku").value("PERI-KB-01"))
                .andExpect(jsonPath("$.quantity").value(15))
                .andReturn();
        long productId = objectMapper.readTree(prodResult.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(post("/api/products")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createProduct)))
                .andExpect(status().isConflict());

        // PUT product preserves quantity
        UpdateProductRequest updateProduct = new UpdateProductRequest(
                "PERI-KB-01",
                "Wireless Keyboard Pro",
                "Updated aluminum body",
                categoryId,
                supplierId,
                new BigDecimal("149.99"),
                new BigDecimal("80.00"),
                20);

        mockMvc.perform(put("/api/products/" + productId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateProduct)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Wireless Keyboard Pro"))
                .andExpect(jsonPath("$.quantity").value(15))
                .andExpect(jsonPath("$.lowStock").value(true));

        // Deleting category or supplier with active product returns 409
        mockMvc.perform(delete("/api/categories/" + categoryId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isConflict());

        mockMvc.perform(delete("/api/suppliers/" + supplierId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isConflict());

        // Soft delete product (204), then category & supplier can be soft deleted (204)
        mockMvc.perform(delete("/api/products/" + productId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/categories/" + categoryId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/suppliers/" + supplierId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isNoContent());
    }

    private String loginAndGetToken(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(email, password))))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        return body.get("accessToken").asText();
    }
}
