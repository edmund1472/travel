package travelplanner.security;

/**
 * The signed-in user for the current request, read from the JWT.
 * Controllers get it with {@code @AuthenticationPrincipal AuthUser user}; it is null for guests.
 */
public record AuthUser(Long id, String email) {
}
