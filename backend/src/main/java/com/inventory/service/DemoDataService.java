package com.inventory.service;

import com.inventory.config.BusinessClock;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CreateOrderRequest;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.CreatePurchaseOrderItemRequest;
import com.inventory.dto.CreatePurchaseOrderRequest;
import com.inventory.dto.CustomerRequest;
import com.inventory.dto.DemoDataStatusResponse;
import com.inventory.dto.DemoDataSummaryResponse;
import com.inventory.dto.OrderItemRequest;
import com.inventory.dto.OrderResponse;
import com.inventory.dto.PurchaseOrderResponse;
import com.inventory.dto.ReceivePurchaseOrderItemRequest;
import com.inventory.dto.ReceivePurchaseOrderRequest;
import com.inventory.dto.SupplierRequest;
import com.inventory.entity.Category;
import com.inventory.entity.Customer;
import com.inventory.entity.Supplier;
import com.inventory.exception.ConflictException;
import com.inventory.repository.CategoryRepository;
import com.inventory.repository.CustomerRepository;
import com.inventory.repository.ProductRepository;
import com.inventory.repository.SupplierRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Loads a realistic sample data set for an Indian retail store (INR prices, Indian suppliers and customers)
 * so the dashboard, charts, reports and purchase-order screens have something to show.
 *
 * <p>Everything goes through the normal services so the stock ledger, low-stock alerts and order snapshots
 * stay consistent. Timestamps are then back-dated across the last ~90 days. The load is idempotent: it is
 * refused once the sample marker SKU exists. Existing categories, suppliers and customers with the same
 * name or email are reused rather than duplicated.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class DemoDataService {

    /** SKU of the first sample product; its presence means the sample data has already been loaded. */
    public static final String MARKER_SKU = "IN-GRO-001";

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.BASIC_ISO_DATE;
    private static final int TOTAL_ORDERS = 180;
    private static final int HISTORY_DAYS = 90;
    private static final int SHOWCASE_LOW_STOCK_COUNT = 4;

    private final CategoryRepository categoryRepository;
    private final SupplierRepository supplierRepository;
    private final CustomerRepository customerRepository;
    private final ProductRepository productRepository;
    private final CategoryService categoryService;
    private final SupplierService supplierService;
    private final ProductService productService;
    private final CustomerService customerService;
    private final OrderService orderService;
    private final PurchaseOrderService purchaseOrderService;
    private final InventoryService inventoryService;
    private final JdbcTemplate jdbcTemplate;
    private final BusinessClock businessClock;

    private final AtomicBoolean loading = new AtomicBoolean(false);

    record CategorySeed(String name, String description, String supplierName) {
    }

    record ProductSeed(String sku, String name, String description, int categoryIndex,
                       String price, String cost, int quantity, int reorderLevel) {
    }

    private static final List<CategorySeed> CATEGORIES = List.of(
            new CategorySeed("Groceries & Staples", "Rice, atta, dal, oil, spices and everyday staples", "Sharma Agro Traders"),
            new CategorySeed("Beverages", "Tea, coffee, juices and soft drinks", "Nilgiri Beverages Pvt Ltd"),
            new CategorySeed("Personal Care", "Soaps, shampoos, oral care and skin care", "Ganga Personal Care Distributors"),
            new CategorySeed("Home & Kitchen", "Cookware, storage, cleaning and kitchen essentials", "Rajasthan Home Essentials"),
            new CategorySeed("Electronics & Accessories", "Mobile accessories, small appliances and lighting", "Bengaluru Electronics Hub"),
            new CategorySeed("Stationery", "Notebooks, pens, files and office supplies", "Deccan Stationery Mart")
    );

    private static final List<SupplierRequest> SUPPLIERS = List.of(
            new SupplierRequest("Sharma Agro Traders", "Rakesh Sharma", "orders@sharmaagro.example", "+91 98110 23456", "Azadpur Mandi, New Delhi, Delhi 110033"),
            new SupplierRequest("Nilgiri Beverages Pvt Ltd", "Lakshmi Narayanan", "sales@nilgiribev.example", "+91 94430 56789", "RS Puram, Coimbatore, Tamil Nadu 641002"),
            new SupplierRequest("Ganga Personal Care Distributors", "Amit Verma", "supply@gangacare.example", "+91 99350 11223", "Hazratganj, Lucknow, Uttar Pradesh 226001"),
            new SupplierRequest("Rajasthan Home Essentials", "Pooja Agarwal", "b2b@rajhome.example", "+91 98290 44556", "MI Road, Jaipur, Rajasthan 302001"),
            new SupplierRequest("Bengaluru Electronics Hub", "Karthik Reddy", "trade@blrelectronics.example", "+91 98450 77889", "SP Road, Bengaluru, Karnataka 560002"),
            new SupplierRequest("Deccan Stationery Mart", "Sneha Kulkarni", "orders@deccanstationery.example", "+91 98220 99001", "Laxmi Road, Pune, Maharashtra 411030")
    );

    private static final List<ProductSeed> PRODUCTS = List.of(
            // Groceries & Staples
            new ProductSeed("IN-GRO-001", "India Gate Basmati Rice 5kg", "Aged long-grain basmati rice", 0, "689.00", "560.00", 120, 20),
            new ProductSeed("IN-GRO-002", "Aashirvaad Whole Wheat Atta 10kg", "Chakki-fresh whole wheat flour", 0, "499.00", "415.00", 140, 25),
            new ProductSeed("IN-GRO-003", "Tata Sampann Toor Dal 1kg", "Unpolished toor dal", 0, "185.00", "148.00", 200, 30),
            new ProductSeed("IN-GRO-004", "Fortune Sunflower Oil 1L", "Refined sunflower oil", 0, "155.00", "128.00", 220, 30),
            new ProductSeed("IN-GRO-005", "MDH Garam Masala 100g", "Blended whole spices", 0, "92.00", "70.00", 180, 25),
            new ProductSeed("IN-GRO-006", "Tata Salt 1kg", "Iodised vacuum-evaporated salt", 0, "28.00", "22.00", 300, 40),
            new ProductSeed("IN-GRO-007", "Amul Pure Ghee 1L", "Cow ghee, pouch", 0, "650.00", "560.00", 90, 15),
            // Beverages
            new ProductSeed("IN-BEV-001", "Tata Tea Gold 500g", "Premium Assam blend tea", 1, "320.00", "262.00", 160, 20),
            new ProductSeed("IN-BEV-002", "Bru Instant Coffee 200g", "Coffee-chicory instant blend", 1, "395.00", "318.00", 110, 15),
            new ProductSeed("IN-BEV-003", "Real Mixed Fruit Juice 1L", "Mixed fruit juice, tetra pack", 1, "125.00", "96.00", 180, 25),
            new ProductSeed("IN-BEV-004", "Paper Boat Aamras 250ml", "Mango drink", 1, "40.00", "29.00", 260, 40),
            new ProductSeed("IN-BEV-005", "Bournvita Health Drink 500g", "Chocolate malt drink", 1, "245.00", "198.00", 120, 20),
            new ProductSeed("IN-BEV-006", "Thums Up 2L", "Carbonated soft drink", 1, "99.00", "76.00", 200, 30),
            // Personal Care
            new ProductSeed("IN-PER-001", "Dabur Red Toothpaste 200g", "Ayurvedic toothpaste", 2, "115.00", "88.00", 200, 25),
            new ProductSeed("IN-PER-002", "Mysore Sandal Soap 125g (Pack of 3)", "Pure sandalwood oil soap", 2, "210.00", "165.00", 150, 20),
            new ProductSeed("IN-PER-003", "Parachute Coconut Oil 500ml", "Pure coconut oil", 2, "235.00", "190.00", 160, 20),
            new ProductSeed("IN-PER-004", "Himalaya Neem Face Wash 150ml", "Purifying neem face wash", 2, "199.00", "152.00", 140, 20),
            new ProductSeed("IN-PER-005", "Clinic Plus Shampoo 340ml", "Strong and long shampoo", 2, "245.00", "190.00", 130, 20),
            new ProductSeed("IN-PER-006", "Nivea Soft Cream 100ml", "Light moisturising cream", 2, "189.00", "148.00", 140, 20),
            // Home & Kitchen
            new ProductSeed("IN-HOM-001", "Prestige Pressure Cooker 3L", "Aluminium inner-lid cooker", 3, "1650.00", "1290.00", 40, 8),
            new ProductSeed("IN-HOM-002", "Milton Thermosteel Flask 1L", "Hot and cold vacuum flask", 3, "1099.00", "820.00", 50, 10),
            new ProductSeed("IN-HOM-003", "Borosil Glass Container Set (3)", "Microwave-safe storage set", 3, "799.00", "610.00", 45, 10),
            new ProductSeed("IN-HOM-004", "Vim Dishwash Gel 750ml", "Lemon dishwash liquid", 3, "175.00", "135.00", 180, 25),
            new ProductSeed("IN-HOM-005", "Steel Tawa 28cm", "Heavy-gauge roti tawa", 3, "549.00", "400.00", 60, 10),
            new ProductSeed("IN-HOM-006", "Harpic Toilet Cleaner 1L", "Disinfectant toilet cleaner", 3, "210.00", "165.00", 150, 20),
            // Electronics & Accessories
            new ProductSeed("IN-ELE-001", "boAt Airdopes 141", "True wireless earbuds", 4, "1299.00", "950.00", 60, 10),
            new ProductSeed("IN-ELE-002", "Mi 20000mAh Power Bank", "Fast-charging power bank", 4, "2199.00", "1720.00", 40, 8),
            new ProductSeed("IN-ELE-003", "Philips 9W LED Bulb (Pack of 4)", "Cool daylight B22 bulbs", 4, "399.00", "290.00", 120, 15),
            new ProductSeed("IN-ELE-004", "Bajaj Majesty Electric Iron", "1000W dry iron", 4, "899.00", "690.00", 35, 8),
            new ProductSeed("IN-ELE-005", "USB-C Fast Charger 25W", "Type-C wall charger", 4, "799.00", "560.00", 70, 10),
            new ProductSeed("IN-ELE-006", "Havells Extension Board 4+1", "Surge-protected extension board", 4, "649.00", "480.00", 50, 10),
            // Stationery
            new ProductSeed("IN-STA-001", "Classmate Notebook 172pg (Pack of 6)", "Single-line long notebooks", 5, "330.00", "250.00", 150, 20),
            new ProductSeed("IN-STA-002", "Reynolds Trimax Pen (Pack of 5)", "Liquid ink rollerball pens", 5, "250.00", "185.00", 120, 20),
            new ProductSeed("IN-STA-003", "JK Copier A4 Paper 500 Sheets", "75 GSM copier paper", 5, "299.00", "238.00", 100, 15),
            // Showcase items kept low / out of stock for the low-stock widgets and reorder suggestions
            new ProductSeed("IN-STA-004", "Fevicol MR 200g", "White adhesive", 5, "65.00", "48.00", 60, 15),
            new ProductSeed("IN-GRO-008", "Saffola Gold Oil 5L", "Blended edible oil", 0, "1050.00", "880.00", 40, 10),
            new ProductSeed("IN-PER-007", "Dettol Handwash Refill 750ml", "Original germ-protection handwash", 2, "149.00", "112.00", 50, 15),
            new ProductSeed("IN-BEV-007", "Nescafe Classic 100g", "Instant coffee jar", 1, "340.00", "275.00", 40, 10)
    );

    private static final String[][] CUSTOMERS = {
            {"Aarav Mehta", "aarav.mehta@demo.example", "+91 98200 11001", "Andheri West, Mumbai, Maharashtra"},
            {"Priya Iyer", "priya.iyer@demo.example", "+91 98400 11002", "T. Nagar, Chennai, Tamil Nadu"},
            {"Rohan Gupta", "rohan.gupta@demo.example", "+91 98100 11003", "Lajpat Nagar, New Delhi, Delhi"},
            {"Ananya Reddy", "ananya.reddy@demo.example", "+91 98480 11004", "Banjara Hills, Hyderabad, Telangana"},
            {"Vikram Singh", "vikram.singh@demo.example", "+91 98290 11005", "Vaishali Nagar, Jaipur, Rajasthan"},
            {"Sneha Patil", "sneha.patil@demo.example", "+91 98220 11006", "Kothrud, Pune, Maharashtra"},
            {"Arjun Nair", "arjun.nair@demo.example", "+91 98470 11007", "Kakkanad, Kochi, Kerala"},
            {"Kavya Joshi", "kavya.joshi@demo.example", "+91 98250 11008", "Navrangpura, Ahmedabad, Gujarat"},
            {"Siddharth Das", "siddharth.das@demo.example", "+91 98300 11009", "Salt Lake, Kolkata, West Bengal"},
            {"Meera Krishnan", "meera.krishnan@demo.example", "+91 98450 11010", "Indiranagar, Bengaluru, Karnataka"},
            {"Rahul Chauhan", "rahul.chauhan@demo.example", "+91 98150 11011", "Sector 17, Chandigarh"},
            {"Divya Menon", "divya.menon@demo.example", "+91 98950 11012", "Pattom, Thiruvananthapuram, Kerala"},
            {"Harsh Vardhan", "harsh.vardhan@demo.example", "+91 98390 11013", "Gomti Nagar, Lucknow, Uttar Pradesh"},
            {"Ishita Banerjee", "ishita.banerjee@demo.example", "+91 98310 11014", "Ballygunge, Kolkata, West Bengal"},
            {"Manoj Kumar", "manoj.kumar@demo.example", "+91 98940 11015", "Anna Nagar, Madurai, Tamil Nadu"},
            {"Fatima Shaikh", "fatima.shaikh@demo.example", "+91 98670 11016", "Bandra East, Mumbai, Maharashtra"}
    };

    public DemoDataStatusResponse status() {
        return new DemoDataStatusResponse(productRepository.existsBySkuIgnoreCase(MARKER_SKU), loading.get());
    }

    /**
     * Loads the sample data. Must run with an authenticated ADMIN in the security context, because the catalog
     * services record the acting user.
     */
    public DemoDataSummaryResponse load(String adminEmail) {
        if (!loading.compareAndSet(false, true)) {
            throw new ConflictException("Sample data is already being loaded");
        }
        try {
            if (productRepository.existsBySkuIgnoreCase(MARKER_SKU)) {
                throw new ConflictException("Sample data has already been loaded");
            }
            return doLoad(adminEmail);
        } finally {
            loading.set(false);
        }
    }

    private DemoDataSummaryResponse doLoad(String adminEmail) {
        LocalDate today = businessClock.today();
        List<Long> supplierIds = seedSuppliers();
        List<Long> categoryIds = seedCategories();
        List<Long> categorySupplierIds = CATEGORIES.stream()
                .map(c -> supplierIds.get(indexOfSupplier(c.supplierName())))
                .toList();
        List<Long> productIds = seedProducts(categoryIds, categorySupplierIds, today.minusDays(HISTORY_DAYS + 2));
        List<Long> customerIds = seedCustomers();

        int purchaseOrders = seedPurchaseOrders(adminEmail, productIds, categorySupplierIds, today);
        int orders = seedOrders(adminEmail, productIds, customerIds, today);
        seedLowStockShowcase(adminEmail, productIds);

        DemoDataSummaryResponse summary = new DemoDataSummaryResponse(
                categoryIds.size(), supplierIds.size(), productIds.size(), customerIds.size(), orders, purchaseOrders);
        log.info("Sample data loaded: {}", summary);
        return summary;
    }

    private static int indexOfSupplier(String name) {
        for (int i = 0; i < SUPPLIERS.size(); i++) {
            if (SUPPLIERS.get(i).name().equals(name)) {
                return i;
            }
        }
        throw new IllegalStateException("Unknown sample supplier " + name);
    }

    private List<Long> seedSuppliers() {
        return SUPPLIERS.stream()
                .map(req -> supplierRepository.findFirstByNameIgnoreCase(req.name())
                        .map(Supplier::getId)
                        .orElseGet(() -> supplierService.create(req).id()))
                .toList();
    }

    private List<Long> seedCategories() {
        return CATEGORIES.stream()
                .map(c -> categoryRepository.findFirstByNameIgnoreCase(c.name())
                        .map(Category::getId)
                        .orElseGet(() -> categoryService.create(new CategoryRequest(c.name(), c.description())).id()))
                .toList();
    }

    private List<Long> seedProducts(List<Long> categoryIds, List<Long> categorySupplierIds, LocalDate stockedOn) {
        List<Long> ids = new ArrayList<>();
        for (ProductSeed p : PRODUCTS) {
            Long id = productService.create(new CreateProductRequest(
                    p.sku(), p.name(), p.description(),
                    categoryIds.get(p.categoryIndex()),
                    categorySupplierIds.get(p.categoryIndex()),
                    new BigDecimal(p.price()), new BigDecimal(p.cost()),
                    p.quantity(), p.reorderLevel()
            )).id();
            ids.add(id);
        }
        Timestamp ts = storedAt(stockedOn, 10, 0);
        for (Long id : ids) {
            jdbcTemplate.update(
                    "UPDATE stock_movements SET created_at = ? WHERE product_id = ? AND reference_type = 'MANUAL'",
                    ts, id);
        }
        return ids;
    }

    private List<Long> seedCustomers() {
        List<Long> ids = new ArrayList<>();
        for (String[] c : CUSTOMERS) {
            ids.add(customerRepository.findFirstByEmailIgnoreCase(c[1])
                    .map(Customer::getId)
                    .orElseGet(() -> customerService.create(new CustomerRequest(c[0], c[1], c[2], c[3])).id()));
        }
        return ids;
    }

    /** Restocking history: received, partially received, ordered and draft purchase orders. */
    private int seedPurchaseOrders(String adminEmail, List<Long> productIds,
                                   List<Long> categorySupplierIds, LocalDate today) {
        // {category index, days ago, outcome}: R = fully received, P = partially received, O = ordered, D = draft
        Object[][] plan = {
                {0, 75, 'R'}, {2, 62, 'R'}, {1, 48, 'R'}, {4, 35, 'R'},
                {3, 21, 'R'}, {5, 12, 'P'}, {0, 5, 'O'}, {4, 2, 'O'}, {2, 0, 'D'}
        };
        int created = 0;
        for (Object[] step : plan) {
            int categoryIndex = (Integer) step[0];
            int daysAgo = (Integer) step[1];
            char outcome = (Character) step[2];

            List<CreatePurchaseOrderItemRequest> items = new ArrayList<>();
            for (int i = 0; i < PRODUCTS.size() - SHOWCASE_LOW_STOCK_COUNT && items.size() < 4; i++) {
                ProductSeed p = PRODUCTS.get(i);
                if (p.categoryIndex() == categoryIndex) {
                    int qty = Math.max(10, p.reorderLevel() * 2);
                    items.add(new CreatePurchaseOrderItemRequest(productIds.get(i), qty, new BigDecimal(p.cost())));
                }
            }
            LocalDate createdOn = today.minusDays(daysAgo);
            PurchaseOrderResponse po = purchaseOrderService.createPurchaseOrder(new CreatePurchaseOrderRequest(
                    categorySupplierIds.get(categoryIndex),
                    createdOn.plusDays(7),
                    outcome == 'D' ? "Draft restock for next week" : "Sample restock order",
                    items), adminEmail);

            if (outcome != 'D') {
                purchaseOrderService.submitPurchaseOrder(po.id());
            }
            if (outcome == 'R' || outcome == 'P') {
                List<ReceivePurchaseOrderItemRequest> receive = po.items().stream()
                        .map(item -> new ReceivePurchaseOrderItemRequest(item.productId(),
                                outcome == 'R' ? item.quantityOrdered() : Math.max(1, item.quantityOrdered() / 2)))
                        .toList();
                purchaseOrderService.receivePurchaseOrder(po.id(), new ReceivePurchaseOrderRequest(receive), adminEmail);
            }

            String poNumber = String.format("PO-%s-%04d", createdOn.format(DATE_FMT), po.id());
            Timestamp createdTs = storedAt(createdOn, 11, 30);
            Timestamp receivedTs = storedAt(createdOn.plusDays(Math.min(4, daysAgo)), 15, 0);
            jdbcTemplate.update(
                    "UPDATE purchase_orders SET po_number = ?, created_at = ?, updated_at = ? WHERE id = ?",
                    poNumber, createdTs, outcome == 'R' || outcome == 'P' ? receivedTs : createdTs, po.id());
            jdbcTemplate.update(
                    "UPDATE stock_movements SET created_at = ?, reason = ? "
                            + "WHERE reference_type = 'PURCHASE_ORDER' AND reference_id = ?",
                    receivedTs, "PO " + poNumber, po.id());
            created++;
        }
        return created;
    }

    private int seedOrders(String adminEmail, List<Long> productIds, List<Long> customerIds, LocalDate today) {
        Random random = new Random(91L);
        int sellable = productIds.size() - SHOWCASE_LOW_STOCK_COUNT;

        for (int i = 0; i < TOTAL_ORDERS; i++) {
            // Spread orders over ~90 days, with a few today so the "today" KPIs are populated.
            int daysAgo = i < 6 ? 0 : HISTORY_DAYS - ((i - 6) * HISTORY_DAYS) / (TOTAL_ORDERS - 6);
            daysAgo = Math.max(0, Math.min(HISTORY_DAYS, daysAgo));
            LocalDate orderDate = today.minusDays(daysAgo);
            LocalDateTime orderTs = businessClock.toUtc(
                    orderDate.atTime(9 + random.nextInt(12), random.nextInt(60)));
            if (daysAgo == 0 && orderTs.isAfter(businessClock.nowUtc())) {
                LocalDateTime recent = businessClock.nowUtc().minusMinutes(5L + i);
                LocalDateTime dayStart = businessClock.startOfDayUtc(orderDate);
                orderTs = recent.isBefore(dayStart) ? dayStart : recent;
            }

            Long customerId = (i % 5 == 0) ? null : customerIds.get(random.nextInt(customerIds.size()));
            int itemCount = 1 + random.nextInt(4);
            Set<Long> chosen = new LinkedHashSet<>();
            List<OrderItemRequest> items = new ArrayList<>();
            while (items.size() < itemCount) {
                int idx = random.nextInt(sellable);
                // Weight everyday staples higher than big-ticket items.
                if (new BigDecimal(PRODUCTS.get(idx).price()).compareTo(new BigDecimal("1000")) > 0
                        && random.nextInt(3) != 0) {
                    continue;
                }
                Long pid = productIds.get(idx);
                if (chosen.add(pid)) {
                    items.add(new OrderItemRequest(pid, 1 + random.nextInt(3)));
                }
            }

            BigDecimal discount = (i % 7 == 0) ? new BigDecimal("20.00") : BigDecimal.ZERO;
            OrderResponse created = orderService.createOrder(
                    new CreateOrderRequest(customerId, items, discount, "Sample order"), adminEmail);

            if (daysAgo > 2) {
                if (i % 17 == 0) {
                    orderService.cancelOrder(created.id(), adminEmail, true);
                } else {
                    orderService.completeOrder(created.id(), adminEmail, true);
                }
            } else if (i % 3 != 0) {
                orderService.completeOrder(created.id(), adminEmail, true);
            }

            String orderNumber = String.format("ORD-%s-%04d", orderDate.format(DATE_FMT), created.id());
            Timestamp ts = Timestamp.valueOf(orderTs);
            jdbcTemplate.update(
                    "UPDATE orders SET order_number = ?, created_at = ?, updated_at = ? WHERE id = ?",
                    orderNumber, ts, ts, created.id());
            jdbcTemplate.update(
                    "UPDATE stock_movements SET created_at = ?, reason = ? WHERE reference_type = 'ORDER' AND reference_id = ?",
                    ts, "Order " + orderNumber, created.id());
        }
        return TOTAL_ORDERS;
    }

    /** Sample times are business hours in the store, saved as UTC like every other timestamp. */
    private Timestamp storedAt(LocalDate businessDate, int hour, int minute) {
        return Timestamp.valueOf(businessClock.toUtc(businessDate.atTime(hour, minute)));
    }

    private void seedLowStockShowcase(String adminEmail, List<Long> productIds) {
        int n = productIds.size();
        inventoryService.adjustStock(productIds.get(n - 4), 6, null, "Stock count correction", adminEmail);
        inventoryService.adjustStock(productIds.get(n - 3), 3, null, "Stock count correction", adminEmail);
        inventoryService.adjustStock(productIds.get(n - 2), 0, null, "Damaged in transit", adminEmail);
        inventoryService.adjustStock(productIds.get(n - 1), 0, null, "Sold out", adminEmail);
    }
}
