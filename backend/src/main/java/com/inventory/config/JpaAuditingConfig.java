package com.inventory.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;

// Isolated from @SpringBootApplication so @WebMvcTest slices do not require a JPA metamodel.
@Configuration
@EnableJpaAuditing
public class JpaAuditingConfig {
}
