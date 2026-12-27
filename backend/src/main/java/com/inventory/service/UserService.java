package com.inventory.service;

import com.inventory.dto.CreateUserRequest;
import com.inventory.dto.PageResponse;
import com.inventory.dto.ResetPasswordRequest;
import com.inventory.dto.UpdateUserRequest;
import com.inventory.dto.UpdateUserStatusRequest;
import com.inventory.dto.UserResponse;
import com.inventory.entity.Role;
import com.inventory.entity.RoleName;
import com.inventory.entity.User;
import com.inventory.exception.BadRequestException;
import com.inventory.exception.DuplicateResourceException;
import com.inventory.exception.ResourceNotFoundException;
import com.inventory.repository.RoleRepository;
import com.inventory.repository.UserRepository;
import com.inventory.util.QueryUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class UserService {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id", "fullName", "email", "enabled", "createdAt", "updatedAt");

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthSessionService authSessionService;

    @Transactional
    public UserResponse createUser(CreateUserRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new DuplicateResourceException("A user with email '" + normalizedEmail + "' already exists");
        }

        Role role = findRole(RoleName.fromInput(request.role()));

        User user = User.builder()
                .fullName(request.fullName().trim())
                .email(normalizedEmail)
                .passwordHash(passwordEncoder.encode(request.password()))
                .role(role)
                .enabled(true)
                .build();

        return toUserResponse(userRepository.save(user));
    }

    @Transactional(readOnly = true)
    public PageResponse<UserResponse> listUsers(String search, Pageable pageable) {
        String normalizedSearch = QueryUtils.trimToNull(search);
        Pageable safePageable = QueryUtils.sanitizePageable(pageable, ALLOWED_SORT_FIELDS, "id");
        Page<UserResponse> page = userRepository.searchUsers(normalizedSearch, safePageable)
                .map(UserService::toUserResponse);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public UserResponse getUserById(Long id) {
        return toUserResponse(findUserById(id));
    }

    @Transactional
    public UserResponse updateUser(Long id, UpdateUserRequest request, String actingAdminEmail) {
        User user = findUserById(id);
        ensureNotDemoAccount(user);
        RoleName targetRoleName = RoleName.fromInput(request.role());
        validateAdminTransition(user, targetRoleName, request.enabled(), actingAdminEmail);

        if (user.getRole().getName() != targetRoleName) {
            user.setRole(findRole(targetRoleName));
        }
        user.setFullName(request.fullName().trim());
        user.setEnabled(request.enabled());

        return saveAndEndSessionsIfDisabled(user);
    }

    @Transactional
    public UserResponse updateUserStatus(Long id, UpdateUserStatusRequest request, String actingAdminEmail) {
        User user = findUserById(id);
        ensureNotDemoAccount(user);
        validateAdminTransition(user, user.getRole().getName(), request.enabled(), actingAdminEmail);

        user.setEnabled(request.enabled());
        return saveAndEndSessionsIfDisabled(user);
    }

    /** The sessions stay ended when the account is enabled again. */
    private UserResponse saveAndEndSessionsIfDisabled(User user) {
        // Written first, so a sign-in at the same moment sees the change (AuthSessionService.endAllOf).
        User saved = userRepository.saveAndFlush(user);
        if (!Boolean.TRUE.equals(saved.getEnabled())) {
            authSessionService.endAllOf(saved.getId(), SessionEndReason.ACCOUNT_DISABLED);
        }
        return toUserResponse(saved);
    }

    @Transactional
    public void resetPassword(Long id, ResetPasswordRequest request) {
        User user = findUserById(id);
        ensureNotDemoAccount(user);
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.saveAndFlush(user);
        authSessionService.endAllOf(user.getId(), SessionEndReason.ADMIN_RESET);
    }

    /** The demo account is configured through DEMO_* environment variables, not through the Users screen. */
    private void ensureNotDemoAccount(User user) {
        if (user.getRole().getName() == RoleName.ROLE_DEMO) {
            throw new BadRequestException("The demo account is managed by the server and cannot be edited");
        }
    }

    private void validateAdminTransition(
            User targetUser,
            RoleName targetRoleName,
            boolean targetEnabled,
            String actingAdminEmail) {
        boolean isSelf = targetUser.getEmail().equalsIgnoreCase(actingAdminEmail);
        boolean currentlyAdmin = targetUser.getRole().getName() == RoleName.ROLE_ADMIN;
        boolean currentlyActiveAdmin = currentlyAdmin && Boolean.TRUE.equals(targetUser.getEnabled());
        boolean willLoseAdminAccess = targetRoleName != RoleName.ROLE_ADMIN || !targetEnabled;

        if (isSelf && !targetEnabled) {
            throw new BadRequestException("You cannot disable your own account");
        }
        if (isSelf && currentlyAdmin && targetRoleName != RoleName.ROLE_ADMIN) {
            throw new BadRequestException("You cannot demote your own account");
        }
        if (currentlyActiveAdmin && willLoseAdminAccess
                && userRepository.countByRoleNameAndEnabledTrue(RoleName.ROLE_ADMIN) <= 1) {
            throw new BadRequestException("Cannot disable or demote the last remaining active admin");
        }
    }

    private User findUserById(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", id));
    }

    private Role findRole(RoleName roleName) {
        return roleRepository.findByName(roleName)
                .orElseThrow(() -> new ResourceNotFoundException("Role", "name", roleName.name()));
    }

    public static UserResponse toUserResponse(User user) {
        return new UserResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole().getName().name(),
                Boolean.TRUE.equals(user.getEnabled()),
                user.getCreatedAt(),
                user.getUpdatedAt());
    }
}
