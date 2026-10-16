package travelplanner.model;

import jakarta.validation.constraints.NotBlank;

import java.util.List;

/**
 * One bookable option from a search: the summary fields drive the results list,
 * {@code segments} and {@code layovers} drive the details page.
 */
public record FlightResult(
        @NotBlank String id,
        String flightNumbers,
        String airline,
        String airlineLogo,
        String departure,
        String arrival,
        @NotBlank String departureTime,
        String arrivalTime,
        String duration,
        int stops,
        double price,
        List<FlightSegment> segments,
        List<Layover> layovers,
        Integer emissionsKg,
        Integer typicalEmissionsKg,
        String bookingUrl
) {
}
