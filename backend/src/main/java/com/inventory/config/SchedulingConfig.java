package com.inventory.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Enables scheduled jobs. Each job carries its own on/off property
 * (for example {@code app.inventory.low-stock-job.enabled}).
 */
@Configuration
@EnableScheduling
public class SchedulingConfig {
}
