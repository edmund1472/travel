package travelplanner.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import travelplanner.dto.ItineraryDtos.ItineraryNameRequest;
import travelplanner.dto.ItineraryDtos.ItineraryResponse;
import travelplanner.model.FlightResult;
import travelplanner.service.ItineraryService;

import java.util.List;

@RestController
@RequestMapping("/api/itineraries")
public class ItineraryController {

    private final ItineraryService itineraryService;

    public ItineraryController(ItineraryService itineraryService) {
        this.itineraryService = itineraryService;
    }

    @GetMapping
    public List<ItineraryResponse> list() {
        return itineraryService.findAll();
    }

    @GetMapping("/{id}")
    public ItineraryResponse get(@PathVariable Long id) {
        return itineraryService.findById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ItineraryResponse create(@Valid @RequestBody ItineraryNameRequest request) {
        return itineraryService.create(request.name());
    }

    @PutMapping("/{id}")
    public ItineraryResponse rename(@PathVariable Long id, @Valid @RequestBody ItineraryNameRequest request) {
        return itineraryService.rename(id, request.name());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        itineraryService.delete(id);
    }

    @PostMapping("/{id}/flights")
    @ResponseStatus(HttpStatus.CREATED)
    public ItineraryResponse addFlight(@PathVariable Long id, @Valid @RequestBody FlightResult flight) {
        return itineraryService.addFlight(id, flight);
    }

    @DeleteMapping("/{id}/flights/{itineraryFlightId}")
    public ItineraryResponse removeFlight(@PathVariable Long id, @PathVariable Long itineraryFlightId) {
        return itineraryService.removeFlight(id, itineraryFlightId);
    }
}
