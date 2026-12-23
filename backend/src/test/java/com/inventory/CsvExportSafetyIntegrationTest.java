package com.inventory;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.LoginRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** BUG-002: text typed by users must not run as a formula when an export is opened in a spreadsheet. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class CsvExportSafetyIntegrationTest extends AbstractMySqlIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private String token;

    @BeforeEach
    void setUp() throws Exception {
        TestDataHelper.clearDomainTables(jdbcTemplate);
        String login = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("admin@inventory.local", "Admin1234"))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        token = objectMapper.readTree(login).get("accessToken").asText();
    }

    @Test
    void valuationExport_neutralizesFormulasAndKeepsNumbersAndOrdinaryText() throws Exception {
        long plain = create("/api/categories", new CategoryRequest("Plain", null));
        long formula = create("/api/categories", new CategoryRequest("=1+1", null));
        product("CSV-1", "A normal, \"quoted\" name", plain);
        product("CSV-2", "=HYPERLINK(\"http://example.invalid\",\"x\")", formula);
        product("CSV-3", "@SUM(A1)", plain);
        product("CSV-4", "Basmati Rice - 5kg", plain);

        String csv = mockMvc.perform(get("/api/reports/inventory-valuation/export")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        String numbers = ",3,60.00,100.00,180.00,300.00\n";
        assertThat(csv)
                .startsWith("Product ID,SKU,Name,Category,Quantity,Cost Price,Unit Price,Total Cost Value,Total Retail Value\n")
                .contains(",CSV-1,\"A normal, \"\"quoted\"\" name\",Plain" + numbers)
                .contains(",CSV-2,\"'=HYPERLINK(\"\"http://example.invalid\"\",\"\"x\"\")\",'=1+1" + numbers)
                .contains(",CSV-3,'@SUM(A1),Plain" + numbers)
                .contains(",CSV-4,Basmati Rice - 5kg,Plain" + numbers);
    }

    private void product(String sku, String name, long categoryId) throws Exception {
        create("/api/products", new CreateProductRequest(
                sku, name, null, categoryId, null, new BigDecimal("100.00"), new BigDecimal("60.00"), 3, 1));
    }

    private long create(String path, Object body) throws Exception {
        String response = mockMvc.perform(post(path)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asLong();
    }
}
