package travelplanner.dto;

/**
 * Returned after register or login. The frontend stores the token and sends it on later requests.
 */
public record AuthResponse(String token, UserResponse user) {
}
