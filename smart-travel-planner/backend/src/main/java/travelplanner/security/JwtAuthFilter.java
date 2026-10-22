package travelplanner.security;

import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * Runs once per request, before any controller. If the request carries "Authorization: Bearer <jwt>",
 * it verifies the token and records the user in the SecurityContext for the rest of the request.
 * Requests without a token continue as guests; requests with a bad or expired token are rejected,
 * so a signed-in user is never silently treated as a guest.
 */
public class JwtAuthFilter extends OncePerRequestFilter {

    private static final String BEARER = "Bearer ";

    private final JwtService jwtService;
    private final ApiErrorWriter errors;

    public JwtAuthFilter(JwtService jwtService, ApiErrorWriter errors) {
        this.jwtService = jwtService;
        this.errors = errors;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith(BEARER)) {
            chain.doFilter(request, response);
            return;
        }

        AuthUser user;
        try {
            user = jwtService.parse(header.substring(BEARER.length()));
        } catch (JwtException | IllegalArgumentException e) {
            errors.write(response, HttpStatus.UNAUTHORIZED, "Your session has expired. Please sign in again.");
            return;
        }

        // No password or roles needed here: the valid signature already proves who this is.
        var authentication = new UsernamePasswordAuthenticationToken(user, null, List.of());
        SecurityContextHolder.getContext().setAuthentication(authentication);
        chain.doFilter(request, response);
    }
}
