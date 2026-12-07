package travelplanner.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import travelplanner.security.ApiErrorWriter;
import travelplanner.security.JwtAuthFilter;
import travelplanner.security.JwtService;

/**
 * Decides which endpoints need a signed-in user and plugs the JWT filter into Spring Security.
 */
@Configuration
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, JwtService jwtService, ApiErrorWriter errors)
            throws Exception {
        http
                // CSRF attacks rely on the browser sending cookies automatically. We use a bearer token
                // that our own JavaScript adds to each request, so there is nothing for CSRF to abuse.
                .csrf(AbstractHttpConfigurer::disable)
                // Uses the CorsConfigurationSource bean from CorsConfig.
                .cors(Customizer.withDefaults())
                // Turn off Spring's built-in login page and browser password popup; we have our own API.
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                // Stateless: no server-side session. Every request proves who it is with its JWT.
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/auth/register", "/api/auth/login", "/api/health", "/error").permitAll()
                        // Open to guests too; the controllers decide whose data to return.
                        .requestMatchers("/api/flights/**", "/api/flight-searches/**").permitAll()
                        // Itineraries aren't tied to accounts yet, so guests and users share them.
                        .requestMatchers("/api/itineraries/**", "/api/searches/**").permitAll()
                        .anyRequest().authenticated())
                .exceptionHandling(ex -> ex.authenticationEntryPoint((request, response, e) ->
                        errors.write(response, HttpStatus.UNAUTHORIZED, "Please sign in to continue.")))
                .addFilterBefore(new JwtAuthFilter(jwtService, errors), UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    /**
     * BCrypt hashes passwords with a random salt and a deliberately slow work factor (2^10 rounds),
     * so a leaked database can't be reversed into passwords or cracked quickly.
     */
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
