package com.inventory.service;

import com.inventory.dto.CreateUserRequest;
import com.inventory.dto.UpdateUserRequest;
import com.inventory.dto.UpdateUserStatusRequest;
import com.inventory.entity.Role;
import com.inventory.entity.RoleName;
import com.inventory.entity.User;
import com.inventory.exception.BadRequestException;
import com.inventory.exception.DuplicateResourceException;
import com.inventory.repository.RoleRepository;
import com.inventory.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private RoleRepository roleRepository;

    @Mock
    private AuthSessionService authSessionService;

    @Mock
    private PasswordEncoder passwordEncoder;

    @InjectMocks
    private UserService userService;

    @Test
    void updateUserStatus_throwsWhenDisablingLastRemainingActiveAdmin() {
        Role adminRole = Role.builder().id(1L).name(RoleName.ROLE_ADMIN).build();
        User soleAdmin = User.builder()
                .id(1L)
                .fullName("Sole Admin")
                .email("sole@inventory.local")
                .passwordHash("hashed")
                .role(adminRole)
                .enabled(true)
                .build();

        when(userRepository.findById(1L)).thenReturn(Optional.of(soleAdmin));
        when(userRepository.countByRoleNameAndEnabledTrue(RoleName.ROLE_ADMIN)).thenReturn(1L);

        assertThatThrownBy(() -> userService.updateUserStatus(
                1L,
                new UpdateUserStatusRequest(false),
                "other-admin@inventory.local"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("last remaining active admin");

        verify(userRepository, never()).saveAndFlush(soleAdmin);
    }

    @Test
    void updateUser_throwsWhenDemotingLastRemainingActiveAdmin() {
        Role adminRole = Role.builder().id(1L).name(RoleName.ROLE_ADMIN).build();
        User soleAdmin = User.builder()
                .id(1L)
                .fullName("Sole Admin")
                .email("sole@inventory.local")
                .passwordHash("hashed")
                .role(adminRole)
                .enabled(true)
                .build();

        when(userRepository.findById(1L)).thenReturn(Optional.of(soleAdmin));
        when(userRepository.countByRoleNameAndEnabledTrue(RoleName.ROLE_ADMIN)).thenReturn(1L);

        assertThatThrownBy(() -> userService.updateUser(
                1L,
                new UpdateUserRequest("Sole Admin", "EMPLOYEE", true),
                "other-admin@inventory.local"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("last remaining active admin");

        verify(userRepository, never()).saveAndFlush(soleAdmin);
    }

    @Test
    void updateUser_throwsWhenAdminDemotesSelf() {
        Role adminRole = Role.builder().id(1L).name(RoleName.ROLE_ADMIN).build();
        User admin = User.builder()
                .id(1L)
                .fullName("Acting Admin")
                .email("acting@inventory.local")
                .passwordHash("hashed")
                .role(adminRole)
                .enabled(true)
                .build();

        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));

        assertThatThrownBy(() -> userService.updateUser(
                1L,
                new UpdateUserRequest("Acting Admin", "EMPLOYEE", true),
                "acting@inventory.local"))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("demote your own account");
    }

    @Test
    void createUser_throwsWhenEmailAlreadyExists() {
        when(userRepository.existsByEmailIgnoreCase("existing@inventory.local")).thenReturn(true);

        assertThatThrownBy(() -> userService.createUser(
                new CreateUserRequest("Existing User", "existing@inventory.local", "Password123", "EMPLOYEE")))
                .isInstanceOf(DuplicateResourceException.class);
    }

    @Test
    void demoAccountCannotBeEditedFromUsersScreen() {
        User demo = User.builder()
                .id(9L)
                .fullName("Demo Recruiter")
                .email("demo@stockledger.app")
                .passwordHash("hashed")
                .role(Role.builder().id(3L).name(RoleName.ROLE_DEMO).build())
                .enabled(true)
                .build();
        when(userRepository.findById(9L)).thenReturn(Optional.of(demo));

        assertThatThrownBy(() -> userService.updateUserStatus(9L, new UpdateUserStatusRequest(false), "admin@x.com"))
                .isInstanceOf(BadRequestException.class);
        verify(userRepository, never()).saveAndFlush(demo);
    }

    @Test
    void demoRoleCannotBeAssignedToUsers() {
        assertThatThrownBy(() -> RoleName.fromInput("DEMO")).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> RoleName.fromInput("ROLE_DEMO")).isInstanceOf(BadRequestException.class);
    }
}
