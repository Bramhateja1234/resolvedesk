package com.vcube.customer_support.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final RateLimitFilter rateLimitFilter;
    private final RestAuthenticationEntryPoint authenticationEntryPoint;
    private final RestAccessDeniedHandler accessDeniedHandler;

    public SecurityConfig(
            JwtAuthenticationFilter jwtAuthenticationFilter,
            RateLimitFilter rateLimitFilter,
            RestAuthenticationEntryPoint authenticationEntryPoint,
            RestAccessDeniedHandler accessDeniedHandler) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.rateLimitFilter = rateLimitFilter;
        this.authenticationEntryPoint = authenticationEntryPoint;
        this.accessDeniedHandler = accessDeniedHandler;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(authenticationEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/**").permitAll()
                        .requestMatchers("/actuator/**").hasRole("ADMIN")
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/bootstrap/status").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/bootstrap/admin").permitAll()
                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/users/register",
                                "/api/users/login",
                                "/api/users/forgot-password",
                                "/api/users/reset-password"
                        ).permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/categories/paged", "/api/categories/summary").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/categories", "/api/categories/**").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/categories").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/categories/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PATCH, "/api/categories/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/categories/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/users/me", "/api/users/me/**").authenticated()
                        .requestMatchers(HttpMethod.PUT, "/api/users/me", "/api/users/me/**").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/users/change-password").authenticated()
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/users/agents").hasAnyRole("AGENT", "ADMIN")
                        .requestMatchers("/api/customers/agent", "/api/customers/agent/**").hasRole("AGENT")
                        .requestMatchers(HttpMethod.GET, "/api/reports/agent/**").hasRole("AGENT")
                        .requestMatchers(HttpMethod.GET, "/api/users", "/api/users/paged", "/api/users/summary", "/api/users/export", "/api/users/*").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PATCH, "/api/users/*/status").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/users/*/role").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/tickets").hasAnyRole("CUSTOMER", "ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/tickets/export").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/tickets/agent/my-tickets", "/api/tickets/agent/unassigned", "/api/tickets/agent/unassigned/*/preview", "/api/tickets/agent/*/workspace").hasRole("AGENT")
                        .requestMatchers(HttpMethod.POST, "/api/tickets/agent/*/claim").hasRole("AGENT")
                        .requestMatchers(HttpMethod.GET, "/api/tickets", "/api/tickets/paged", "/api/tickets/queue")
                        .hasAnyRole("AGENT", "ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/tickets/my", "/api/tickets/my/paged", "/api/tickets/user/**", "/api/tickets/**")
                        .authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/tickets/*/claim").hasAnyRole("AGENT", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/tickets/*/reassign").hasAnyRole("AGENT", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/tickets/*/close", "/api/tickets/*/reopen").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/tickets/*/feedback").hasRole("CUSTOMER")
                        .requestMatchers(HttpMethod.PUT, "/api/tickets/*/status").authenticated()
                        .requestMatchers(HttpMethod.PUT, "/api/tickets/*/priority", "/api/tickets/*/classification")
                        .hasAnyRole("AGENT", "ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/tickets/*/summary").hasAnyRole("AGENT", "ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/tickets/*/summary/regenerate", "/api/tickets/*/suggested-response")
                        .hasAnyRole("AGENT", "ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/tickets/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/kb/summary").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/kb/agent/articles", "/api/kb/agent/articles/**").hasRole("AGENT")
                        .requestMatchers(HttpMethod.GET, "/api/kb/**").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/kb").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/kb/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PATCH, "/api/kb/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/kb/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/assignments").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/assignments", "/api/assignments/paged").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/assignments/**").hasAnyRole("AGENT", "ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/assignments/*/status").hasAnyRole("AGENT", "ADMIN")
                        .requestMatchers("/api/comments/**").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/audit-logs/**").hasRole("ADMIN")
                        .requestMatchers("/api/audit-logs/**").denyAll()
                        .requestMatchers(HttpMethod.GET, "/api/notifications/admin/**").hasRole("ADMIN")
                        .requestMatchers("/api/notifications/agent", "/api/notifications/agent/**").hasRole("AGENT")
                        .requestMatchers("/api/notifications/**").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/dashboard/statistics").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/dashboard/agent", "/api/dashboard/agent/unassigned-summary").hasRole("AGENT")
                        .requestMatchers(HttpMethod.GET, "/api/dashboard/agent-workload").hasAnyRole("AGENT", "ADMIN")
                        .requestMatchers(
                                HttpMethod.GET,
                                "/api/dashboard/admin-overview",
                                "/api/dashboard/admin-analytics",
                                "/api/dashboard/admin-analytics/export",
                                "/api/dashboard/admin-reports",
                                "/api/dashboard/admin-reports/export"
                        ).hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/ai/insights").hasAnyRole("AGENT", "ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/ai/metrics").hasRole("ADMIN")
                        .requestMatchers("/api/ai/**").authenticated()
                        .anyRequest().authenticated())
                .addFilterBefore(rateLimitFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}
