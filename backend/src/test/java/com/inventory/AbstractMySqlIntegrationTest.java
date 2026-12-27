package com.inventory;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.mysql.MySQLContainer;

/**
 * Shared MySQL 8 Testcontainers base class so integration and repository tests
 * run cleanly in CI and on fresh clones without requiring a pre-started host DB.
 */
public abstract class AbstractMySqlIntegrationTest {

    @SuppressWarnings("resource")
    protected static final MySQLContainer MYSQL_CONTAINER = new MySQLContainer(
            // The live server runs 9.7: mvnw verify -Dtest.mysql.image=mysql:9
            System.getProperty("test.mysql.image", "mysql:8.0"))
            .withDatabaseName("inventory_test_db")
            .withUsername("inventory_test")
            .withPassword("inventory_test_pass");

    static {
        MYSQL_CONTAINER.start();
    }

    @DynamicPropertySource
    static void registerDatasourceProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", MYSQL_CONTAINER::getJdbcUrl);
        registry.add("spring.datasource.username", MYSQL_CONTAINER::getUsername);
        registry.add("spring.datasource.password", MYSQL_CONTAINER::getPassword);
    }
}
