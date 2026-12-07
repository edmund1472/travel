package travelplanner.dto;

/**
 * The public view of a user. It deliberately leaves out the password hash.
 */
public record UserResponse(Long id, String email) {
}
