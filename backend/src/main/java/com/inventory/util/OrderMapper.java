package com.inventory.util;

import com.inventory.dto.CustomerResponse;
import com.inventory.dto.OrderItemResponse;
import com.inventory.dto.OrderResponse;
import com.inventory.dto.OrderSummaryResponse;
import com.inventory.entity.Customer;
import com.inventory.entity.Order;
import com.inventory.entity.OrderItem;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class OrderMapper {

    public CustomerResponse toCustomerResponse(Customer customer) {
        return new CustomerResponse(
                customer.getId(),
                customer.getName(),
                customer.getEmail(),
                customer.getPhone(),
                customer.getAddress(),
                Boolean.TRUE.equals(customer.getActive()),
                customer.getCreatedAt(),
                customer.getUpdatedAt());
    }

    public OrderSummaryResponse toOrderSummaryResponse(Order order) {
        Customer customer = order.getCustomer();
        return new OrderSummaryResponse(
                order.getId(),
                order.getOrderNumber(),
                customer != null ? customer.getId() : null,
                customer != null ? customer.getName() : null,
                order.getStatus(),
                order.getSubtotal(),
                order.getDiscount(),
                order.getTax(),
                order.getTotal(),
                order.getCreatedBy().getEmail(),
                order.getCreatedAt());
    }

    public OrderResponse toOrderResponse(Order order) {
        Customer customer = order.getCustomer();
        List<OrderItemResponse> itemResponses = order.getItems().stream()
                .map(this::toOrderItemResponse)
                .toList();

        return new OrderResponse(
                order.getId(),
                order.getOrderNumber(),
                customer != null ? customer.getId() : null,
                customer != null ? customer.getName() : null,
                order.getStatus(),
                order.getSubtotal(),
                order.getDiscount(),
                order.getTax(),
                order.getTotal(),
                order.getNotes(),
                order.getCreatedBy().getId(),
                order.getCreatedBy().getEmail(),
                itemResponses,
                order.getCreatedAt(),
                order.getUpdatedAt());
    }

    private OrderItemResponse toOrderItemResponse(OrderItem item) {
        return new OrderItemResponse(
                item.getId(),
                item.getProduct().getId(),
                item.getProductNameSnapshot(),
                item.getSkuSnapshot(),
                item.getUnitPrice(),
                item.getQuantity(),
                item.getLineTotal());
    }
}
