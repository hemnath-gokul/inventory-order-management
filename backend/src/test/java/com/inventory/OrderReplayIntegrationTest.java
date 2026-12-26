package com.inventory;

import com.inventory.config.JwtProperties;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateOrderResult;
import com.inventory.dto.OrderItemRequest;
import com.inventory.dto.OrderResponse;
import com.inventory.entity.OrderStatus;
import com.inventory.exception.IdempotencyKeyReuseException;
import com.inventory.exception.InsufficientStockException;
import com.inventory.service.IdempotentOrderService;
import com.inventory.service.InventoryService;
import com.inventory.service.JwtService;
import com.inventory.service.OrderService;
import com.inventory.util.OrderRequestFingerprint;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * BUG-007: a repeat of an order gets the saved order, also when it arrives while the first request is
 * still running and the stock is enough for one order only.
 *
 * <p>Uses real transactions. The tests with {@link FirstRequest} have a fixed order of events: the repeat
 * is known to wait for the stock before the first request finishes, so they do not depend on luck.
 */
@SpringBootTest
@AutoConfigureMockMvc
class OrderReplayIntegrationTest extends AbstractMySqlIntegrationTest {

    private static final int ROUNDS = 20;
    private static final int STOCK = 20;
    private static final int ORDERED = 15;
    private static final int WAIT_SECONDS = 20;
    private static final String PRIYA = "priya@replay.test";
    private static final String ARUN = "arun@replay.test";
    private static final String DEMO = "demo@replay.test";

    @Autowired
    private IdempotentOrderService idempotentOrderService;

    @Autowired
    private OrderService orderService;

    @Autowired
    private InventoryService inventoryService;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private JwtProperties jwtProperties;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private final ExecutorService pool = Executors.newFixedThreadPool(10);
    private String key;

    @BeforeEach
    void setUp() {
        clear();
        key = "replay-" + UUID.randomUUID();
        jdbcTemplate.update("INSERT INTO categories (name, active) VALUES ('Replay', TRUE)");
        addUser(PRIYA, "ROLE_EMPLOYEE");
        addUser(ARUN, "ROLE_EMPLOYEE");
        addUser(DEMO, "ROLE_DEMO");
    }

    @AfterEach
    void tearDown() {
        pool.shutdownNow();
        clear();
    }

    // Requests at the same moment

    @Test
    void twoAtOnce_stockForOne_bothGetTheSameOrder() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            key = "round-" + UUID.randomUUID();
            long rice = newProduct(STOCK);
            CreateOrderRequest request = order(rice, ORDERED);

            List<Answer> answers = atOnce(Collections.nCopies(2, () -> send(request, PRIYA, key)));

            assertOneOrder(answers);
            assertTakenOnce(rice, STOCK - ORDERED);
        }
    }

    @Test
    void tenAtOnce_stockForOne_oneIsCreatedAndNineAreReplayed() throws Exception {
        long rice = newProduct(STOCK);
        CreateOrderRequest request = order(rice, ORDERED);

        List<Answer> answers = atOnce(Collections.nCopies(10, () -> send(request, PRIYA, key)));

        assertOneOrder(answers);
        assertTakenOnce(rice, STOCK - ORDERED);
    }

    @Test
    void bothAtOnce_stockTooSmall_bothAreRefusedAndNothingIsSaved() throws Exception {
        long rice = newProduct(ORDERED - 1);
        CreateOrderRequest request = order(rice, ORDERED);

        List<Answer> answers = atOnce(Collections.nCopies(2, () -> send(request, PRIYA, key)));

        assertThat(answers).allSatisfy(answer ->
                assertThat(answer.refusal()).isInstanceOf(InsufficientStockException.class));
        assertThat(ordersWithKey()).isZero();
        assertThat(stock(rice)).isEqualTo(ORDERED - 1);
        assertThat(movements(rice)).isZero();
    }

    @Test
    void sameKeyOtherProducts_atOnce_oneIsSavedAndTheOtherIsRefusedAsKeyReuse() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            key = "round-" + UUID.randomUUID();
            long rice = newProduct(STOCK);
            long sugar = newProduct(STOCK);

            List<Answer> answers = atOnce(List.of(
                    () -> send(order(rice, 1), PRIYA, key),
                    () -> send(order(sugar, 1), PRIYA, key)));

            assertThat(answers).filteredOn(answer -> answer.refusal() == null).hasSize(1);
            assertThat(answers).extracting(Answer::refusal).filteredOn(Objects::nonNull)
                    .singleElement().isInstanceOf(IdempotencyKeyReuseException.class);
            assertThat(ordersWithKey()).isEqualTo(1);
            assertThat(stock(rice) + stock(sugar)).isEqualTo(2 * STOCK - 1);
            assertThat(movements(rice) + movements(sugar)).isEqualTo(1);
        }
    }

    @Test
    void sameKeyTwoUsers_stockForBoth_eachGetsTheirOwnOrder() throws Exception {
        long rice = newProduct(2 * ORDERED);
        CreateOrderRequest request = order(rice, ORDERED);

        List<Answer> answers = atOnce(List.of(
                () -> send(request, PRIYA, key), () -> send(request, ARUN, key)));

        assertThat(answers).allSatisfy(answer -> {
            assertThat(answer.refusal()).isNull();
            assertThat(answer.result().replayed()).isFalse();
        });
        long priyasOrder = answers.get(0).orderId();
        long arunsOrder = answers.get(1).orderId();
        assertThat(priyasOrder).isNotEqualTo(arunsOrder);
        assertThat(send(request, PRIYA, key).orderId()).isEqualTo(priyasOrder);
        assertThat(send(request, ARUN, key).orderId()).isEqualTo(arunsOrder);
        assertThat(stock(rice)).isZero();
    }

    @Test
    void twoProductsInOppositeOrder_twoKeys_noDeadlockAndNoOversell() throws Exception {
        for (int round = 0; round < ROUNDS; round++) {
            long rice = newProduct(STOCK);
            long sugar = newProduct(STOCK);
            String oneKey = "one-" + UUID.randomUUID();
            String otherKey = "other-" + UUID.randomUUID();
            CreateOrderRequest one = order(rice, ORDERED, sugar, ORDERED);
            CreateOrderRequest other = order(sugar, ORDERED, rice, ORDERED);

            // Each order twice, so that new orders, repeats and real refusals meet.
            List<Answer> answers = atOnce(List.of(
                    () -> send(one, PRIYA, oneKey), () -> send(other, PRIYA, otherKey),
                    () -> send(one, PRIYA, oneKey), () -> send(other, PRIYA, otherKey)));

            assertThat(answers).extracting(Answer::refusal).filteredOn(Objects::nonNull)
                    .hasSize(2).allMatch(InsufficientStockException.class::isInstance);
            assertThat(answers).filteredOn(answer -> answer.refusal() == null)
                    .extracting(Answer::orderId).hasSize(2).containsOnly(
                            jdbcTemplate.queryForObject("SELECT MAX(id) FROM orders", Long.class));
            assertTakenOnce(rice, STOCK - ORDERED);
            assertTakenOnce(sugar, STOCK - ORDERED);
        }
    }

    // Fixed order of events: the first request has taken the stock, the repeat waits, then the first one ends

    @Test
    void repeatWaitsForTheFirst_firstIsSaved_repeatGetsTheSavedOrder() throws Exception {
        assertThat(jdbcTemplate.queryForObject("SELECT @@transaction_isolation", String.class))
                .isEqualTo("REPEATABLE-READ");
        long rice = newProduct(STOCK);
        CreateOrderRequest request = order(rice, ORDERED);
        FirstRequest first = new FirstRequest(request);

        Future<Answer> repeat = pool.submit(() -> send(request, PRIYA, key));
        waitUntilItWaitsForALock(repeat);
        OrderResponse saved = first.finish(true);

        Answer answer = repeat.get(WAIT_SECONDS, TimeUnit.SECONDS);
        assertThat(answer.refusal()).isNull();
        assertThat(answer.result().replayed()).isTrue();
        assertThat(answer.orderId()).isEqualTo(saved.id());
        assertTakenOnce(rice, STOCK - ORDERED);
    }

    @Test
    void repeatWaitsForTheFirst_firstIsRolledBack_repeatCreatesTheOrder() throws Exception {
        long rice = newProduct(STOCK);
        CreateOrderRequest request = order(rice, ORDERED);
        FirstRequest first = new FirstRequest(request);

        Future<Answer> repeat = pool.submit(() -> send(request, PRIYA, key));
        waitUntilItWaitsForALock(repeat);
        first.finish(false);

        Answer answer = repeat.get(WAIT_SECONDS, TimeUnit.SECONDS);
        assertThat(answer.refusal()).isNull();
        assertThat(answer.result().replayed()).isFalse();
        assertThat(ordersWithKey()).isEqualTo(1);
        assertTakenOnce(rice, STOCK - ORDERED);
    }

    @Test
    void otherContentWaitsForTheFirst_isRefusedAsKeyReuse_notAsMissingStock() throws Exception {
        long rice = newProduct(STOCK);
        FirstRequest first = new FirstRequest(order(rice, ORDERED));

        Future<Answer> other = pool.submit(() -> send(order(rice, ORDERED + 1), PRIYA, key));
        waitUntilItWaitsForALock(other);
        first.finish(true);

        assertThat(other.get(WAIT_SECONDS, TimeUnit.SECONDS).refusal())
                .isInstanceOf(IdempotencyKeyReuseException.class);
        assertThat(ordersWithKey()).isEqualTo(1);
        assertTakenOnce(rice, STOCK - ORDERED);
    }

    @Test
    void otherUserWithTheSameKeyWaits_isRefusedAndSeesNothingOfTheFirstOrder() throws Exception {
        long rice = newProduct(STOCK);
        CreateOrderRequest request = order(rice, ORDERED);
        FirstRequest first = new FirstRequest(request);

        Future<Answer> other = pool.submit(() -> send(request, ARUN, key));
        waitUntilItWaitsForALock(other);
        OrderResponse saved = first.finish(true);

        assertThat(other.get(WAIT_SECONDS, TimeUnit.SECONDS).refusal())
                .isInstanceOf(InsufficientStockException.class)
                .hasMessageNotContaining(saved.orderNumber());
        assertThat(ordersWithKey()).isEqualTo(1);
        assertTakenOnce(rice, STOCK - ORDERED);
    }

    /** Why the second lookup needs its own transaction: an older one keeps its picture of the data (OR-07). */
    @Test
    void lookupInsideAnOlderTransaction_doesNotSeeTheSavedOrder() {
        CreateOrderRequest request = order(newProduct(STOCK), ORDERED);
        String fingerprint = OrderRequestFingerprint.of(request);

        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            assertThat(orderService.findOrderByIdempotencyKey(PRIYA, key, fingerprint)).isEmpty();
            assertThat(inBackground(() -> send(request, PRIYA, key)).refusal()).isNull();
            assertThat(orderService.findOrderByIdempotencyKey(PRIYA, key, fingerprint)).isEmpty();
        });

        assertThat(orderService.findOrderByIdempotencyKey(PRIYA, key, fingerprint)).isPresent();
    }

    // One request after the other

    @Test
    void repeatAfterACancellation_showsTheCancelledOrderAndTakesNothing() {
        long rice = newProduct(STOCK);
        CreateOrderRequest request = order(rice, ORDERED);
        long orderId = send(request, PRIYA, key).orderId();
        orderService.cancelOrder(orderId, PRIYA, false);
        long movementsBefore = movements(rice);

        Answer repeat = send(request, PRIYA, key);

        assertThat(repeat.result().replayed()).isTrue();
        assertThat(repeat.orderId()).isEqualTo(orderId);
        assertThat(repeat.result().order().status()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(stock(rice)).isEqualTo(STOCK);
        assertThat(movements(rice)).isEqualTo(movementsBefore);
    }

    @Test
    void refusedOrder_keepsItsKeyFree_andWorksAfterNewStock() {
        long rice = newProduct(ORDERED - 1);
        CreateOrderRequest request = order(rice, ORDERED);
        assertThat(send(request, PRIYA, key).refusal()).isInstanceOf(InsufficientStockException.class);

        inventoryService.adjustStock(rice, STOCK, null, "Delivery", PRIYA);
        Answer again = send(request, PRIYA, key);

        assertThat(again.refusal()).isNull();
        assertThat(again.result().replayed()).isFalse();
        assertThat(stock(rice)).isEqualTo(STOCK - ORDERED);
    }

    // Over HTTP

    @Test
    void http_repeatThatWaited_gets201WithTheReplayHeaderAndTheSameOrder() throws Exception {
        long rice = newProduct(STOCK);
        CreateOrderRequest request = order(rice, ORDERED);
        String token = token(PRIYA, "ROLE_EMPLOYEE");
        FirstRequest first = new FirstRequest(request);

        Future<MvcResult> repeat = pool.submit(() -> mockMvc.perform(orderRequest(request, token)).andReturn());
        waitUntilItWaitsForALock(repeat);
        OrderResponse saved = first.finish(true);

        var response = repeat.get(WAIT_SECONDS, TimeUnit.SECONDS).getResponse();
        assertThat(response.getStatus()).as(response.getContentAsString()).isEqualTo(201);
        assertThat(response.getHeader("Idempotent-Replayed")).isEqualTo("true");
        var body = objectMapper.readTree(response.getContentAsString());
        assertThat(body.get("id").asLong()).isEqualTo(saved.id());
        assertThat(body.get("orderNumber").asString()).isEqualTo(saved.orderNumber());
        assertTakenOnce(rice, STOCK - ORDERED);
    }

    @Test
    void http_expiredToken_thenTheSameKeyWithANewToken_givesOneOrder() throws Exception {
        long rice = newProduct(STOCK);
        CreateOrderRequest request = order(rice, ORDERED);

        mockMvc.perform(orderRequest(request, expiredToken())).andExpect(status().isUnauthorized());
        assertThat(ordersWithKey()).isZero();
        mockMvc.perform(orderRequest(request, token(PRIYA, "ROLE_EMPLOYEE")))
                .andExpect(status().isCreated())
                .andExpect(header().doesNotExist("Idempotent-Replayed"));
        mockMvc.perform(orderRequest(request, token(PRIYA, "ROLE_EMPLOYEE")))
                .andExpect(status().isCreated())
                .andExpect(header().string("Idempotent-Replayed", "true"));

        assertThat(ordersWithKey()).isEqualTo(1);
        assertTakenOnce(rice, STOCK - ORDERED);
    }

    @Test
    void http_demoAndSignedOutVisitors_withAKnownKey_seeNothing() throws Exception {
        CreateOrderRequest request = order(newProduct(STOCK), ORDERED);
        String orderNumber = send(request, PRIYA, key).result().order().orderNumber();

        mockMvc.perform(orderRequest(request, token(DEMO, "ROLE_DEMO")))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Idempotent-Replayed"))
                .andExpect(jsonPath("$.orderNumber").doesNotExist())
                .andExpect(content().string(not(containsString(orderNumber))));
        mockMvc.perform(orderRequest(request, null))
                .andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist("Idempotent-Replayed"))
                .andExpect(content().string(not(containsString(orderNumber))));
        assertThat(ordersWithKey()).isEqualTo(1);
    }

    /** What one request got: an order, or the reason why not. */
    private record Answer(CreateOrderResult result, Exception refusal) {
        long orderId() {
            return result.order().id();
        }
    }

    /** The first request, stopped after it took the stock and before its transaction ends. */
    private final class FirstRequest {
        private final CountDownLatch mayFinish = new CountDownLatch(1);
        private final Future<OrderResponse> response;
        private volatile boolean save;

        FirstRequest(CreateOrderRequest request) throws Exception {
            CountDownLatch stockTaken = new CountDownLatch(1);
            response = pool.submit(() -> new TransactionTemplate(transactionManager).execute(status -> {
                OrderResponse order = orderService.createOrder(
                        request, PRIYA, key, OrderRequestFingerprint.of(request));
                stockTaken.countDown();
                await(mayFinish);
                if (!save) {
                    status.setRollbackOnly();
                }
                return order;
            }));
            await(stockTaken);
        }

        OrderResponse finish(boolean saveOrder) throws Exception {
            save = saveOrder;
            mayFinish.countDown();
            return response.get(WAIT_SECONDS, TimeUnit.SECONDS);
        }
    }

    private Answer send(CreateOrderRequest request, String user, String orderKey) {
        try {
            return new Answer(idempotentOrderService.createOrder(request, user, orderKey), null);
        } catch (RuntimeException ex) {
            return new Answer(null, ex);
        }
    }

    private List<Answer> atOnce(List<Callable<Answer>> requests) throws Exception {
        CyclicBarrier together = new CyclicBarrier(requests.size());
        List<Callable<Answer>> waiting = new ArrayList<>();
        for (Callable<Answer> request : requests) {
            waiting.add(() -> {
                together.await(WAIT_SECONDS, TimeUnit.SECONDS);
                return request.call();
            });
        }
        List<Answer> answers = new ArrayList<>();
        for (Future<Answer> answer : pool.invokeAll(waiting)) {
            answers.add(answer.get());
        }
        return answers;
    }

    private Answer inBackground(Callable<Answer> request) {
        try {
            return pool.submit(request).get(WAIT_SECONDS, TimeUnit.SECONDS);
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static void await(CountDownLatch latch) {
        try {
            assertThat(latch.await(WAIT_SECONDS, TimeUnit.SECONDS)).isTrue();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(ex);
        }
    }

    /** Asks MySQL as its administrator, because the user of the application may not see other transactions. */
    private void waitUntilItWaitsForALock(Future<?> request) throws Exception {
        long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(WAIT_SECONDS);
        try (Connection root = DriverManager.getConnection(
                MYSQL_CONTAINER.getJdbcUrl(), "root", MYSQL_CONTAINER.getPassword());
             Statement statement = root.createStatement()) {
            while (System.nanoTime() < end) {
                assertThat(request.isDone()).as("the request ended without waiting").isFalse();
                try (ResultSet waiting = statement.executeQuery(
                        "SELECT COUNT(DISTINCT requesting_engine_transaction_id) FROM performance_schema.data_lock_waits")) {
                    waiting.next();
                    if (waiting.getInt(1) == 1) {
                        return;
                    }
                }
                Thread.sleep(50);
            }
        }
        throw new AssertionError("The request did not wait for a lock");
    }

    private void assertOneOrder(List<Answer> answers) {
        assertThat(answers).extracting(Answer::refusal).containsOnlyNulls();
        assertThat(answers).extracting(Answer::orderId).containsOnly(answers.getFirst().orderId());
        assertThat(answers).filteredOn(answer -> !answer.result().replayed()).hasSize(1);
        assertThat(ordersWithKey()).isEqualTo(1);
    }

    private void assertTakenOnce(long productId, int stockLeft) {
        assertThat(stock(productId)).isEqualTo(stockLeft);
        assertThat(movements(productId)).isEqualTo(1);
        assertThat(number("SELECT COUNT(*) FROM order_items WHERE product_id = ?", productId)).isEqualTo(1);
    }

    private MockHttpServletRequestBuilder orderRequest(CreateOrderRequest request, String token) {
        MockHttpServletRequestBuilder builder = post("/api/orders")
                .header("Idempotency-Key", key)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request));
        return token == null ? builder : builder.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    private String token(String email, String role) {
        return jwtService.generateToken(email, role);
    }

    private String expiredToken() {
        long normal = jwtProperties.getExpirationMs();
        try {
            jwtProperties.setExpirationMs(-60_000L);
            return token(PRIYA, "ROLE_EMPLOYEE");
        } finally {
            jwtProperties.setExpirationMs(normal);
        }
    }

    /** Pairs of product id and quantity. */
    private static CreateOrderRequest order(long... productsAndQuantities) {
        List<OrderItemRequest> items = new ArrayList<>();
        for (int i = 0; i < productsAndQuantities.length; i += 2) {
            items.add(new OrderItemRequest(productsAndQuantities[i], (int) productsAndQuantities[i + 1]));
        }
        return new CreateOrderRequest(null, items, null, null);
    }

    private long newProduct(int quantity) {
        String sku = "REPLAY-" + UUID.randomUUID().toString().substring(0, 18);
        jdbcTemplate.update("INSERT INTO products (sku, name, category_id, unit_price, quantity, reorder_level) "
                + "SELECT ?, ?, id, 5.00, ?, 0 FROM categories", sku, sku, quantity);
        return number("SELECT id FROM products WHERE sku = ?", sku);
    }

    private void addUser(String email, String role) {
        jdbcTemplate.update("INSERT INTO users (full_name, email, password_hash, role_id) "
                + "SELECT 'Replay Test', ?, 'no sign-in', id FROM roles WHERE name = ?", email, role);
    }

    private void clear() {
        TestDataHelper.clearDomainTables(jdbcTemplate);
        Arrays.asList(PRIYA, ARUN, DEMO).forEach(email ->
                jdbcTemplate.update("DELETE FROM users WHERE email = ?", email));
    }

    private long ordersWithKey() {
        return number("SELECT COUNT(*) FROM orders WHERE idempotency_key = ?", key);
    }

    private long stock(long productId) {
        return number("SELECT quantity FROM products WHERE id = ?", productId);
    }

    private long movements(long productId) {
        return number("SELECT COUNT(*) FROM stock_movements WHERE product_id = ?", productId);
    }

    private long number(String sql, Object argument) {
        return jdbcTemplate.queryForObject(sql, Long.class, argument);
    }
}
