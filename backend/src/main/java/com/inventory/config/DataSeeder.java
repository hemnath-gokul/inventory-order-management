package com.inventory.config;

import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.CustomerRequest;
import com.inventory.dto.OrderItemRequest;
import com.inventory.dto.OrderResponse;
import com.inventory.dto.SupplierRequest;
import com.inventory.repository.CategoryRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.service.CategoryService;
import com.inventory.service.CustomerService;
import com.inventory.service.InventoryService;
import com.inventory.service.OrderService;
import com.inventory.service.ProductService;
import com.inventory.service.SupplierService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Random;

@Slf4j
@Component
@Order(2)
@Profile("dev")
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
public class DataSeeder implements CommandLineRunner {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.BASIC_ISO_DATE;

    private final AdminProperties adminProperties;
    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;
    private final CategoryService categoryService;
    private final SupplierService supplierService;
    private final ProductService productService;
    private final CustomerService customerService;
    private final OrderService orderService;
    private final InventoryService inventoryService;
    private final JdbcTemplate jdbcTemplate;

    @Override
    public void run(String... args) {
        if (categoryRepository.count() > 0 || productRepository.count() > 0) {
            return;
        }

        String adminEmail = adminProperties.getEmail().trim().toLowerCase(Locale.ROOT);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                adminEmail, null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));

        try {
            seedDemoData(adminEmail);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    private void seedDemoData(String adminEmail) {
        List<Long> categoryIds = seedCategories();
        List<Long> supplierIds = seedSuppliers();
        List<Long> productIds = seedProducts(categoryIds, supplierIds);
        List<Long> customerIds = seedCustomers();
        seedHistoricalOrders(adminEmail, productIds, customerIds);

        // Put a few products in LOW and OUT_OF_STOCK states for dashboard & low-stock demos.
        inventoryService.adjustStock(productIds.get(36), 4, null, "Demo low-stock showcase", adminEmail);
        inventoryService.adjustStock(productIds.get(37), 2, null, "Demo low-stock showcase", adminEmail);
        inventoryService.adjustStock(productIds.get(38), 0, null, "Demo out-of-stock showcase", adminEmail);
        inventoryService.adjustStock(productIds.get(39), 0, null, "Demo out-of-stock showcase", adminEmail);

        log.info("Seeded dev catalog & historical data: 5 categories, 6 suppliers, 40 products, 15 customers, 150 orders");
    }

    private List<Long> seedCategories() {
        List<CategoryRequest> categories = List.of(
                new CategoryRequest("Electronics", "Monitors, laptops, and input peripherals"),
                new CategoryRequest("Office Supplies", "Paper, pens, binders, and desk essentials"),
                new CategoryRequest("Furniture", "Ergonomic chairs, desks, and storage"),
                new CategoryRequest("Networking", "Routers, switches, cables, and access points"),
                new CategoryRequest("Accessories", "Adapters, hubs, sleeves, and stands")
        );
        return categories.stream()
                .map(req -> categoryService.create(req).id())
                .toList();
    }

    private List<Long> seedSuppliers() {
        List<SupplierRequest> suppliers = List.of(
                new SupplierRequest("Apex Tech Distributors", "Elena Vance", "sales@apextech.example", "555-0101", "San Jose, CA"),
                new SupplierRequest("Northstar Office Goods", "Marcus Cole", "orders@northstar.example", "555-0102", "Chicago, IL"),
                new SupplierRequest("ErgoCraft Seating", "Nadia Lin", "supply@ergocraft.example", "555-0103", "Portland, OR"),
                new SupplierRequest("PacketFlow Systems", "Tariq Hassan", "b2b@packetflow.example", "555-0104", "Austin, TX"),
                new SupplierRequest("PrimeGear Accessories", "Claire Bennett", "fulfillment@primegear.example", "555-0105", "Seattle, WA"),
                new SupplierRequest("Horizon Wholesale", "David Park", "accounts@horizon.example", "555-0106", "Denver, CO")
        );
        return suppliers.stream()
                .map(req -> supplierService.create(req).id())
                .toList();
    }

    private List<Long> seedProducts(List<Long> categoryIds, List<Long> supplierIds) {
        String[] prefixes = {"ELEC", "OFF", "FURN", "NET", "ACC"};
        String[][] namesByCategory = {
                {"27-inch 4K Monitor", "Mechanical Keyboard", "Wireless Mouse", "USB-C Webcam", "Noise-Canceling Headset", "1080p Portable Display", "Drawing Tablet", "Presenter Remote"},
                {"A4 Copy Paper Box", "Gel Pen Pack (12)", "Heavy-Duty Stapler", "Whiteboard Marker Set", "Archival Binder (6-Pack)", "Desk Organizer Tray", "Thermal Label Roll", "Sticky Notes Cube"},
                {"Ergonomic Mesh Chair", "Standing Desk Frame", "Under-Desk Drawer", "Monitor Arm Dual", "Acoustic Desk Divider", "Conference Table 6ft", "Footrest Cushion", "Filing Cabinet 3-Drawer"},
                {"Wi-Fi 6E Router", "24-Port Gigabit Switch", "Cat6A Ethernet 50ft", "PoE+ Injector", "Mesh Access Point", "SFP+ Fiber Transceiver", "Patch Panel 24-Port", "Cable Tester Kit"},
                {"USB-C 8-in-1 Hub", "Laptop Stand Aluminum", "Neoprene 15in Sleeve", "65W GaN Charger", "DisplayPort to HDMI", "Surge Protector 8-Outlet", "Webcam Privacy Cover", "Microfiber Cleaning Kit"}
        };

        List<Long> productIds = new ArrayList<>();
        for (int c = 0; c < categoryIds.size(); c++) {
            for (int i = 0; i < 8; i++) {
                String sku = String.format("%s-%03d", prefixes[c], (i + 1) * 10);
                BigDecimal cost = BigDecimal.valueOf(8 + (c * 15L) + (i * 9L)).setScale(2, RoundingMode.HALF_UP);
                BigDecimal price = cost.multiply(new BigDecimal("1.65")).setScale(2, RoundingMode.HALF_UP);
                Long supplierId = supplierIds.get((c + i) % supplierIds.size());

                Long id = productService.create(new CreateProductRequest(
                        sku,
                        namesByCategory[c][i],
                        "Demo catalog item for " + prefixes[c],
                        categoryIds.get(c),
                        supplierId,
                        price,
                        cost,
                        250,
                        10
                )).id();
                productIds.add(id);
            }
        }
        return productIds;
    }

    private List<Long> seedCustomers() {
        List<Long> ids = new ArrayList<>();
        for (int i = 1; i <= 15; i++) {
            ids.add(customerService.create(new CustomerRequest(
                    "Demo Customer " + i,
                    "customer" + i + "@demo.example",
                    String.format("555-02%02d", i),
                    i + "00 Market Street"
            )).id());
        }
        return ids;
    }

    private void seedHistoricalOrders(String adminEmail, List<Long> productIds, List<Long> customerIds) {
        Random random = new Random(42L);
        LocalDate today = LocalDate.now();
        int totalOrders = 150;

        for (int i = 0; i < totalOrders; i++) {
            int daysAgo = (i < 5) ? 0 : (i * 90) / totalOrders;
            LocalDate orderDate = today.minusDays(daysAgo);
            LocalDateTime historicalTs = orderDate.atTime(9 + random.nextInt(9), random.nextInt(60));

            Long customerId = (i % 6 == 0) ? null : customerIds.get(random.nextInt(customerIds.size()));
            int itemCount = 1 + random.nextInt(3);
            List<OrderItemRequest> items = new ArrayList<>();
            List<Long> chosen = new ArrayList<>();
            while (items.size() < itemCount) {
                Long pid = productIds.get(random.nextInt(36)); // Keep showcase low/out-of-stock products out of random orders
                if (!chosen.contains(pid)) {
                    chosen.add(pid);
                    items.add(new OrderItemRequest(pid, 1 + random.nextInt(3)));
                }
            }

            BigDecimal discount = (i % 5 == 0) ? new BigDecimal("5.00") : BigDecimal.ZERO;
            OrderResponse created = orderService.createOrder(
                    new CreateOrderRequest(customerId, items, discount, "Seeded historical order"),
                    adminEmail);

            if (daysAgo > 3) {
                if (i % 15 == 0) {
                    orderService.cancelOrder(created.id(), adminEmail, true);
                } else {
                    orderService.completeOrder(created.id(), adminEmail, true);
                }
            } else if (i % 2 == 0) {
                orderService.completeOrder(created.id(), adminEmail, true);
            }

            String backdatedOrderNumber = String.format("ORD-%s-%04d", orderDate.format(DATE_FMT), created.id());
            Timestamp ts = Timestamp.valueOf(historicalTs);
            jdbcTemplate.update(
                    "UPDATE orders SET order_number = ?, created_at = ?, updated_at = ? WHERE id = ?",
                    backdatedOrderNumber, ts, ts, created.id());
            jdbcTemplate.update(
                    "UPDATE stock_movements SET created_at = ?, reason = ? WHERE reference_type = 'ORDER' AND reference_id = ?",
                    ts, "Order " + backdatedOrderNumber, created.id());
        }
    }
}
