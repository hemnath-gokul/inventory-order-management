package com.inventory.config;

import com.inventory.entity.Role;
import com.inventory.entity.RoleName;
import com.inventory.entity.User;
import com.inventory.repository.RoleRepository;
import com.inventory.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DemoAccountInitializerTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private PasswordEncoder passwordEncoder;

    private DemoAccountProperties properties;
    private DemoAccountInitializer initializer;

    @BeforeEach
    void setUp() {
        properties = new DemoAccountProperties();
        properties.setEmail("Demo@StockLedger.app");
        initializer = new DemoAccountInitializer(properties, userRepository, roleRepository, passwordEncoder);
    }

    @Test
    void doesNothingWhenDisabled() {
        initializer.run();

        verifyNoInteractions(userRepository, roleRepository, passwordEncoder);
    }

    @Test
    void createsDemoUserWithRandomPasswordWhenNoneConfigured() {
        properties.setEnabled(true);
        Role demoRole = Role.builder().id(3L).name(RoleName.ROLE_DEMO).build();
        when(roleRepository.findByName(RoleName.ROLE_DEMO)).thenReturn(Optional.of(demoRole));
        when(userRepository.findByEmailIgnoreCase("demo@stockledger.app")).thenReturn(Optional.empty());
        when(passwordEncoder.encode(anyString())).thenReturn("hashed");

        initializer.run();

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(saved.capture());
        assertThat(saved.getValue().getEmail()).isEqualTo("demo@stockledger.app");
        assertThat(saved.getValue().getRole().getName()).isEqualTo(RoleName.ROLE_DEMO);
        assertThat(saved.getValue().getEnabled()).isTrue();
    }

    @Test
    void refusesToTakeOverARealAccount() {
        properties.setEnabled(true);
        when(roleRepository.findByName(RoleName.ROLE_DEMO))
                .thenReturn(Optional.of(Role.builder().id(3L).name(RoleName.ROLE_DEMO).build()));
        User admin = User.builder().id(1L).email("demo@stockledger.app")
                .role(Role.builder().id(1L).name(RoleName.ROLE_ADMIN).build()).enabled(true).build();
        when(userRepository.findByEmailIgnoreCase("demo@stockledger.app")).thenReturn(Optional.of(admin));

        initializer.run();

        verify(userRepository, never()).save(any());
        assertThat(admin.getRole().getName()).isEqualTo(RoleName.ROLE_ADMIN);
    }

    @Test
    void rejectsWeakConfiguredPassword() {
        properties.setEnabled(true);
        properties.setPassword("short");

        assertThatThrownBy(() -> initializer.run()).isInstanceOf(IllegalStateException.class);
    }
}
