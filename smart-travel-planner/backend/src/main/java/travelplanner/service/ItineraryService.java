package travelplanner.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import travelplanner.dto.ItineraryDtos.ItineraryFlightResponse;
import travelplanner.dto.ItineraryDtos.ItineraryResponse;
import travelplanner.exception.ConflictException;
import travelplanner.exception.NotFoundException;
import travelplanner.model.FlightResult;
import travelplanner.model.Itinerary;
import travelplanner.model.ItineraryFlight;
import travelplanner.repository.ItineraryRepository;

import java.util.Comparator;
import java.util.List;

@Service
@Transactional
public class ItineraryService {

    private final ItineraryRepository itineraryRepository;
    private final ObjectMapper objectMapper;

    public ItineraryService(ItineraryRepository itineraryRepository, ObjectMapper objectMapper) {
        this.itineraryRepository = itineraryRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public List<ItineraryResponse> findAll() {
        return itineraryRepository.findAllByOrderByCreatedAtDesc().stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public ItineraryResponse findById(Long id) {
        return toResponse(getOrThrow(id));
    }

    public ItineraryResponse create(String name) {
        Itinerary itinerary = new Itinerary();
        itinerary.setName(name.trim());
        return toResponse(itineraryRepository.save(itinerary));
    }

    public ItineraryResponse rename(Long id, String name) {
        Itinerary itinerary = getOrThrow(id);
        itinerary.setName(name.trim());
        return toResponse(itinerary);
    }

    public void delete(Long id) {
        itineraryRepository.delete(getOrThrow(id));
    }

    public ItineraryResponse addFlight(Long id, FlightResult flight) {
        Itinerary itinerary = getOrThrow(id);

        boolean alreadyAdded = itinerary.getFlights().stream().anyMatch(f -> f.getFlightKey().equals(flight.id()));
        if (alreadyAdded) {
            throw new ConflictException("This flight is already in \"" + itinerary.getName() + "\".");
        }

        itinerary.addFlight(new ItineraryFlight(flight.id(), flight.departureTime(), objectMapper.writeValueAsString(flight)));
        // Flush so the new row gets its id. @OrderBy only applies when loading, so sort the in-memory list too.
        itineraryRepository.saveAndFlush(itinerary);
        itinerary.getFlights().sort(Comparator.comparing(ItineraryFlight::getDepartureTime));
        return toResponse(itinerary);
    }

    public ItineraryResponse removeFlight(Long id, Long itineraryFlightId) {
        Itinerary itinerary = getOrThrow(id);
        boolean removed = itinerary.getFlights().removeIf(f -> f.getId().equals(itineraryFlightId));
        if (!removed) {
            throw new NotFoundException("That flight isn't in this itinerary.");
        }
        return toResponse(itinerary);
    }

    private Itinerary getOrThrow(Long id) {
        return itineraryRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Itinerary " + id + " doesn't exist."));
    }

    private ItineraryResponse toResponse(Itinerary itinerary) {
        List<ItineraryFlightResponse> flights = itinerary.getFlights().stream()
                .map(f -> new ItineraryFlightResponse(f.getId(), f.getAddedAt(), readFlight(f)))
                .toList();
        return new ItineraryResponse(itinerary.getId(), itinerary.getName(), itinerary.getCreatedAt(), flights);
    }

    private FlightResult readFlight(ItineraryFlight flight) {
        return objectMapper.readValue(flight.getFlightJson(), FlightResult.class);
    }
}
