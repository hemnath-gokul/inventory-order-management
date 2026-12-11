package com.inventory.service;

import com.inventory.dto.CustomerRequest;
import com.inventory.dto.CustomerResponse;
import com.inventory.dto.PageResponse;
import com.inventory.entity.Customer;
import com.inventory.exception.DuplicateResourceException;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.repository.CustomerRepository;
import com.inventory.util.OrderMapper;
import com.inventory.util.QueryUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class CustomerService {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id", "name", "email", "active", "createdAt", "updatedAt");

    private final CustomerRepository customerRepository;
    private final OrderMapper orderMapper;

    @Transactional
    public CustomerResponse create(CustomerRequest request) {
        String email = normalizeEmail(request.email());
        if (email != null && customerRepository.existsByEmailIgnoreCase(email)) {
            throw new DuplicateResourceException("A customer with email '" + email + "' already exists");
        }

        Customer customer = Customer.builder()
                .name(request.name().trim())
                .email(email)
                .phone(QueryUtils.trimToNull(request.phone()))
                .address(QueryUtils.trimToNull(request.address()))
                .active(true)
                .build();

        return orderMapper.toCustomerResponse(customerRepository.save(customer));
    }

    @Transactional(readOnly = true)
    public PageResponse<CustomerResponse> list(String search, Boolean active, Pageable pageable) {
        Pageable safePageable = QueryUtils.sanitizePageable(pageable, ALLOWED_SORT_FIELDS, "name");
        Page<CustomerResponse> page = customerRepository
                .searchCustomers(QueryUtils.trimToNull(search), active, safePageable)
                .map(orderMapper::toCustomerResponse);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public CustomerResponse getById(Long id) {
        return orderMapper.toCustomerResponse(findById(id));
    }

    @Transactional
    public CustomerResponse update(Long id, CustomerRequest request) {
        Customer customer = findById(id);
        String email = normalizeEmail(request.email());
        if (email != null && customerRepository.existsByEmailIgnoreCaseAndIdNot(email, id)) {
            throw new DuplicateResourceException("A customer with email '" + email + "' already exists");
        }

        customer.setName(request.name().trim());
        customer.setEmail(email);
        customer.setPhone(QueryUtils.trimToNull(request.phone()));
        customer.setAddress(QueryUtils.trimToNull(request.address()));

        return orderMapper.toCustomerResponse(customerRepository.save(customer));
    }

    @Transactional
    public void softDelete(Long id) {
        Customer customer = findById(id);
        customer.setActive(false);
        customerRepository.save(customer);
    }

    private Customer findById(Long id) {
        return customerRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Customer", "id", id));
    }

    private String normalizeEmail(String email) {
        String trimmed = QueryUtils.trimToNull(email);
        return trimmed != null ? trimmed.toLowerCase(Locale.ROOT) : null;
    }
}
