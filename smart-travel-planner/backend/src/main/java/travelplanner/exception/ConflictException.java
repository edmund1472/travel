package travelplanner.exception;

/** The request clashes with existing state, e.g. adding a flight that's already in the itinerary. Mapped to 409. */
public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
