package travelplanner.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import travelplanner.model.FlightResult;

import java.time.LocalDateTime;
import java.util.List;

/**
 * What the itinerary API sends and receives. Kept separate from the JPA entities so the
 * database layout (e.g. the JSON snapshot column) can change without breaking the frontend.
 */
public final class ItineraryDtos {

    private ItineraryDtos() {
    }

    public record ItineraryNameRequest(
            @NotBlank @Size(max = 80) String name
    ) {
    }

    public record ItineraryResponse(
            Long id,
            String name,
            LocalDateTime createdAt,
            List<ItineraryFlightResponse> flights
    ) {
    }

    public record ItineraryFlightResponse(
            Long id,
            LocalDateTime addedAt,
            FlightResult flight
    ) {
    }
}
