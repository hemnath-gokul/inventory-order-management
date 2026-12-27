package com.inventory;

import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.CreatePurchaseOrderItemRequest;
import com.inventory.dto.CreatePurchaseOrderRequest;
import com.inventory.dto.CreateUserRequest;
import com.inventory.dto.LoginRequest;
import com.inventory.dto.OrderItemRequest;
import com.inventory.dto.SupplierRequest;
import com.inventory.dto.UpdateUserRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

/**
 * Cost and purchase amounts are for administrators and the read-only demo. Employees get the same
 * answers without those amounts, so they can still receive deliveries and see what to reorder.
 */
@SpringBootTest(properties = {"app.demo.enabled=true", "app.demo.email=demo@stockledger.test"})
@AutoConfigureMockMvc
@Transactional
class AmountVisibilityIntegrationTest extends AbstractMySqlIntegrationTest {

    /** Unusual amounts, so finding one of them anywhere in an answer can only mean that it leaked. */
    private static final String UNIT_COST = "43.21";
    private static final String LINE_COST = "302.47";
    private static final Pattern HIDDEN_FIELD =
            Pattern.compile("(?i).*(cost|profit|margin|valuation|inventoryvalue).*");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping addresses;

    private String admin;
    private String employee;
    private long categoryId;
    private long supplierId;
    private long productId;
    private long customerId;
    private long purchaseOrderId;
    private long orderId;

    @BeforeEach
    void setUp() throws Exception {
        TestDataHelper.clearDomainTables(jdbcTemplate);
        admin = login("admin@inventory.local", "Admin1234");
        createUser("amounts.staff@inventory.local", "EMPLOYEE");
        employee = login("amounts.staff@inventory.local", "Employee1");

        categoryId = create("/api/categories", new CategoryRequest("Amounts", null));
        supplierId = create("/api/suppliers",
                new SupplierRequest("Amounts Supplier", "Sam", "sam@amounts.example", "555-0111", "Pune"));
        customerId = create("/api/customers",
                Map.of("name", "Amounts Customer", "email", "customer@amounts.example"));
        productId = create("/api/products", new CreateProductRequest(
                "AMT-01", "Cable", null, categoryId, supplierId,
                new BigDecimal("80.00"), new BigDecimal(UNIT_COST), 3, 5));
        purchaseOrderId = create("/api/purchase-orders", new CreatePurchaseOrderRequest(
                supplierId, LocalDate.now().plusDays(7), "Restock",
                List.of(new CreatePurchaseOrderItemRequest(productId, 7, new BigDecimal(UNIT_COST)))));
        call(patch("/api/purchase-orders/" + purchaseOrderId + "/order"), admin);
        orderId = objectMapper.readTree(call(json(post("/api/orders"), new CreateOrderRequest(
                customerId, List.of(new OrderItemRequest(productId, 1)), BigDecimal.ZERO, null)), employee)
                .getContentAsString()).get("id").asLong();
    }

    @Test
    void employeeGetsProductsWithoutCost() throws Exception {
        for (JsonNode product : List.of(
                read("/api/products", employee).at("/content/0"),
                read("/api/products/" + productId, employee))) {
            assertThat(product.get("sku").asString()).isEqualTo("AMT-01");
            assertThat(product.get("unitPrice").decimalValue()).isEqualByComparingTo("80.00");
            assertThat(product.get("quantity").asInt()).isEqualTo(2);
            assertHidden(product, "costPrice");
        }
    }

    @Test
    void employeeGetsReorderSuggestionsWithQuantitiesOnly() throws Exception {
        JsonNode suggestion = read("/api/suppliers/" + supplierId + "/reorder-suggestions", employee).get(0);

        assertThat(suggestion.get("suggestedOrderQuantity").asInt()).isPositive();
        assertThat(suggestion.get("reorderLevel").asInt()).isEqualTo(5);
        assertHidden(suggestion, "costPrice");
    }

    @Test
    void employeeGetsPurchaseOrdersWithQuantitiesOnly() throws Exception {
        JsonNode summary = read("/api/purchase-orders", employee).at("/content/0");
        assertThat(summary.get("itemCount").asInt()).isEqualTo(1);
        assertHidden(summary, "totalCost");

        JsonNode detail = read("/api/purchase-orders/" + purchaseOrderId, employee);
        assertThat(detail.at("/items/0/quantityOrdered").asInt()).isEqualTo(7);
        assertHidden(detail, "totalCost");
        assertHidden(detail.at("/items/0"), "unitCost");
        assertHidden(detail.at("/items/0"), "lineTotal");
    }

    @Test
    void employeeStillReceivesADelivery_andTheAnswerHasNoAmounts() throws Exception {
        MockHttpServletResponse response = call(json(
                post("/api/purchase-orders/" + purchaseOrderId + "/receive"),
                Map.of("items", List.of(Map.of("productId", productId, "quantity", 4)))), employee);

        assertThat(response.getStatus()).isEqualTo(200);
        JsonNode detail = objectMapper.readTree(response.getContentAsString());
        assertThat(detail.at("/items/0/quantityReceived").asInt()).isEqualTo(4);
        assertThat(detail.at("/items/0/remainingQuantity").asInt()).isEqualTo(3);
        assertHidden(detail, "totalCost");
        assertHidden(detail.at("/items/0"), "unitCost");
        assertHidden(detail.at("/items/0"), "lineTotal");
        assertThat(read("/api/products/" + productId, employee).get("quantity").asInt()).isEqualTo(6);
    }

    /** The order of the rows would give the ranking away, even without the amounts. */
    @ParameterizedTest
    @ValueSource(strings = {"/api/products", "/api/reports/low-stock"})
    void onlyViewersOfCostMaySortByIt(String address) throws Exception {
        MockHttpServletResponse refused = call(get(address).param("sort", "costPrice,desc"), employee);
        MockHttpServletResponse unknown = call(get(address).param("sort", "nonsense,desc"), employee);

        assertThat(refused.getStatus()).isEqualTo(400);
        assertThat(message(refused).replace("costPrice", "nonsense")).isEqualTo(message(unknown));
        assertThat(call(get(address).param("sort", "unitPrice,desc"), employee).getStatus()).isEqualTo(200);
        assertThat(call(get(address).param("sort", "costPrice,desc"), admin).getStatus()).isEqualTo(200);
        assertThat(call(get(address).param("sort", "costPrice,desc"), demo()).getStatus()).isEqualTo(200);
    }

    @Test
    void administratorAndDemoKeepEveryAmount() throws Exception {
        for (String viewer : List.of(admin, demo())) {
            assertAmount(read("/api/products", viewer).at("/content/0/costPrice"), UNIT_COST);
            assertAmount(read("/api/products/" + productId, viewer).get("costPrice"), UNIT_COST);
            assertAmount(read("/api/suppliers/" + supplierId + "/reorder-suggestions", viewer).at("/0/costPrice"),
                    UNIT_COST);
            assertAmount(read("/api/purchase-orders", viewer).at("/content/0/totalCost"), LINE_COST);
            JsonNode detail = read("/api/purchase-orders/" + purchaseOrderId, viewer);
            assertAmount(detail.get("totalCost"), LINE_COST);
            assertAmount(detail.at("/items/0/unitCost"), UNIT_COST);
            assertAmount(detail.at("/items/0/lineTotal"), LINE_COST);
        }
    }

    @Test
    void demoStillCannotReceiveADelivery() throws Exception {
        assertThat(call(json(post("/api/purchase-orders/" + purchaseOrderId + "/receive"),
                Map.of("items", List.of(Map.of("productId", productId, "quantity", 1)))), demo()).getStatus())
                .isEqualTo(403);
    }

    @Test
    void amountsDisappearWithTheNextRequestAfterARoleChange() throws Exception {
        long userId = createUser("amounts.second@inventory.local", "ADMIN");
        String token = login("amounts.second@inventory.local", "Employee1");
        assertAmount(read("/api/products/" + productId, token).get("costPrice"), UNIT_COST);

        assertThat(call(json(put("/api/users/" + userId),
                new UpdateUserRequest("Second", "EMPLOYEE", true)), admin).getStatus()).isEqualTo(200);

        assertHidden(read("/api/products/" + productId, token), "costPrice");
        assertThat(call(get("/api/reports/inventory-valuation"), token).getStatus()).isEqualTo(403);
    }

    /** Walks through the real list of addresses, so a new answer with an amount cannot be forgotten. */
    @Test
    void noReadAddressGivesAnEmployeeAHiddenAmount() throws Exception {
        Set<String> answered = new TreeSet<>();
        for (var mapping : addresses.getHandlerMethods().keySet()) {
            if (!mapping.getMethodsCondition().getMethods().contains(RequestMethod.GET)) {
                continue;
            }
            for (String pattern : mapping.getPatternValues()) {
                if (!pattern.startsWith("/api/")) {
                    continue;
                }
                MockHttpServletRequestBuilder request = get(withIds(pattern));
                mapping.getParamsCondition().getExpressions()
                        .forEach(expression -> request.param(expression.getName(), expression.getValue()));
                MockHttpServletResponse response = call(request, employee);

                // The CSRF token does not exist while browser sessions are switched off.
                assertThat(response.getStatus()).as(pattern).isIn("/api/auth/csrf".equals(pattern)
                        ? List.of(404) : List.of(200, 403));
                if (response.getStatus() == 200) {
                    answered.add(pattern);
                    String body = response.getContentAsString();
                    assertThat(body).as(pattern).doesNotContain(UNIT_COST, LINE_COST);
                    assertNoHiddenField(pattern, objectMapper.readTree(body));
                }
            }
        }
        assertThat(answered).contains("/api/products", "/api/products/{id}", "/api/purchase-orders",
                "/api/purchase-orders/{id}", "/api/suppliers/{id}/reorder-suggestions", "/api/orders/{id}",
                "/api/inventory", "/api/inventory/{productId}/movements", "/api/dashboard/summary",
                "/api/reports/low-stock");
    }

    @Test
    void withoutSignInNothingIsAnswered() throws Exception {
        for (String address : List.of("/api/products", "/api/products/" + productId, "/api/purchase-orders",
                "/api/purchase-orders/" + purchaseOrderId, "/api/suppliers/" + supplierId + "/reorder-suggestions",
                "/api/reports/low-stock", "/api/dashboard/summary")) {
            assertThat(mockMvc.perform(get(address)).andReturn().getResponse().getStatus()).as(address).isEqualTo(401);
        }
    }

    private String withIds(String pattern) {
        long id = switch (pattern.split("/")[2]) {
            case "categories" -> categoryId;
            case "suppliers" -> supplierId;
            case "customers" -> customerId;
            case "purchase-orders" -> purchaseOrderId;
            case "orders" -> orderId;
            default -> productId;
        };
        return pattern.replaceAll("\\{[^}]+}", String.valueOf(id));
    }

    private static void assertNoHiddenField(String address, JsonNode node) {
        node.properties().forEach(field -> {
            if (HIDDEN_FIELD.matcher(field.getKey()).matches()) {
                assertThat(field.getValue().isNull()).as(address + " " + field.getKey()).isTrue();
            }
        });
        node.forEach(child -> assertNoHiddenField(address, child));
    }

    /** The field stays in the answer, so its shape is the same for every role. */
    private static void assertHidden(JsonNode node, String field) {
        assertThat(node.has(field)).as(field + " is present").isTrue();
        assertThat(node.get(field).isNull()).as(field + " is null").isTrue();
    }

    private static void assertAmount(JsonNode amount, String expected) {
        assertThat(amount.isNumber()).isTrue();
        assertThat(amount.decimalValue()).isEqualByComparingTo(expected);
    }

    private String message(MockHttpServletResponse response) throws Exception {
        return objectMapper.readTree(response.getContentAsString()).get("message").asString();
    }

    private JsonNode read(String address, String token) throws Exception {
        MockHttpServletResponse response = call(get(address), token);
        assertThat(response.getStatus()).as(address).isEqualTo(200);
        return objectMapper.readTree(response.getContentAsString());
    }

    private long create(String address, Object body) throws Exception {
        MockHttpServletResponse response = call(json(post(address), body), admin);
        assertThat(response.getStatus()).as(response.getContentAsString()).isEqualTo(201);
        return objectMapper.readTree(response.getContentAsString()).get("id").asLong();
    }

    private long createUser(String email, String role) throws Exception {
        return create("/api/users", new CreateUserRequest("Amounts User", email, "Employee1", role));
    }

    private MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, Object body) throws Exception {
        return request.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
    }

    private MockHttpServletResponse call(MockHttpServletRequestBuilder request, String token) throws Exception {
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token)).andReturn().getResponse();
    }

    private String demo() throws Exception {
        return token(post("/api/auth/demo"));
    }

    private String login(String email, String password) throws Exception {
        return token(json(post("/api/auth/login"), new LoginRequest(email, password)));
    }

    private String token(MockHttpServletRequestBuilder request) throws Exception {
        return objectMapper.readTree(mockMvc.perform(request).andReturn().getResponse().getContentAsString())
                .get("accessToken").asString();
    }
}
