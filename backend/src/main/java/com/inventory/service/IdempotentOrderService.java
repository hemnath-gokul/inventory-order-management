package com.inventory.service;

import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateOrderResult;
import com.inventory.dto.OrderResponse;
import com.inventory.exception.BadRequestException;
import com.inventory.util.OrderRequestFingerprint;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Makes POST /api/orders safe to retry. See ARCHITECTURE_DECISIONS.md, ADR-002.
 *
 * <p>This class is deliberately NOT @Transactional. Each call into {@link OrderService} runs in its
 * own transaction, so when the create transaction fails on the unique key (a concurrent duplicate),
 * it is rolled back completely (no stock is removed) and a fresh transaction can read the order that
 * the winning request committed.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class IdempotentOrderService {

    public static final String IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";
    static final String IDEMPOTENCY_CONSTRAINT = "uk_orders_created_by_idempotency_key";
    private static final int MAX_KEY_LENGTH = 100;
    private static final Pattern KEY_PATTERN = Pattern.compile("^[A-Za-z0-9_.:-]+$");

    private final OrderService orderService;

    public CreateOrderResult createOrder(CreateOrderRequest request, String actingUserEmail, String rawKey) {
        if (rawKey == null) {
            return new CreateOrderResult(orderService.createOrder(request, actingUserEmail), false);
        }

        String key = validateKey(rawKey);
        String fingerprint = OrderRequestFingerprint.of(request);

        // Fast path: a plain retry after the first request already committed.
        Optional<OrderResponse> existing = orderService.findOrderByIdempotencyKey(actingUserEmail, key, fingerprint);
        if (existing.isPresent()) {
            log.info("Idempotent replay: key={} orderNumber={} actor={}",
                    key, existing.get().orderNumber(), actingUserEmail);
            return new CreateOrderResult(existing.get(), true);
        }

        try {
            return new CreateOrderResult(
                    orderService.createOrder(request, actingUserEmail, key, fingerprint), false);
        } catch (DataIntegrityViolationException ex) {
            // Race: another request with the same key committed between our lookup and our insert.
            if (!isIdempotencyKeyConflict(ex)) {
                throw ex;
            }
            OrderResponse winner = orderService.findOrderByIdempotencyKey(actingUserEmail, key, fingerprint)
                    .orElseThrow(() -> ex);
            log.info("Idempotent replay after concurrent insert: key={} orderNumber={} actor={}",
                    key, winner.orderNumber(), actingUserEmail);
            return new CreateOrderResult(winner, true);
        }
    }

    private static String validateKey(String rawKey) {
        String key = rawKey.trim();
        if (key.isEmpty() || key.length() > MAX_KEY_LENGTH || !KEY_PATTERN.matcher(key).matches()) {
            throw new BadRequestException(IDEMPOTENCY_KEY_HEADER
                    + " must be 1-100 characters of letters, digits, '-', '_', '.' or ':' (a UUID works well)");
        }
        return key;
    }

    private static boolean isIdempotencyKeyConflict(DataIntegrityViolationException ex) {
        Throwable cause = ex.getMostSpecificCause();
        String message = cause != null ? cause.getMessage() : ex.getMessage();
        return message != null && message.toLowerCase(Locale.ROOT).contains(IDEMPOTENCY_CONSTRAINT);
    }
}
