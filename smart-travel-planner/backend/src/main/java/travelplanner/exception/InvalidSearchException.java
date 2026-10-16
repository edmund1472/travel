package travelplanner.exception;

/**
 * The search request is well-formed but doesn't make sense (e.g. same origin and destination).
 * Mapped to 400 Bad Request.
 */
public class InvalidSearchException extends RuntimeException {

    public InvalidSearchException(String message) {
        super(message);
    }
}
