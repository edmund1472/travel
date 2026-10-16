package travelplanner.model;

/** Time spent on the ground between two segments. */
public record Layover(
        String airport,
        String airportName,
        String duration,
        boolean overnight
) {
}
