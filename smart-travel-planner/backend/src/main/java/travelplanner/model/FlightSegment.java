package travelplanner.model;

import java.util.List;

/** One plane ride within an itinerary. A nonstop flight has one segment, a one-stop flight has two. */
public record FlightSegment(
        String airline,
        String airlineLogo,
        String flightNumber,
        String departureAirport,
        String departureAirportName,
        String departureTime,
        String arrivalAirport,
        String arrivalAirportName,
        String arrivalTime,
        String duration,
        String airplane,
        String travelClass,
        String legroom,
        boolean overnight,
        boolean oftenDelayed,
        List<String> amenities
) {
}
