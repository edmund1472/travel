package travelplanner.controller;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import travelplanner.model.FlightSearch;
import travelplanner.repository.FlightSearchRepository;
import travelplanner.repository.UserRepository;
import travelplanner.security.AuthUser;

import java.util.List;
import java.util.Objects;

/**
 * Saved searches belong to whoever saved them. Signed-in users only see their own; guests
 * (user == null) share the pool of searches saved without an account.
 */
@RestController
@RequestMapping("/api/flight-searches")
public class SavedFlightSearchController {

    private final FlightSearchRepository flightSearchRepository;
    private final UserRepository userRepository;

    public SavedFlightSearchController(FlightSearchRepository flightSearchRepository, UserRepository userRepository) {
        this.flightSearchRepository = flightSearchRepository;
        this.userRepository = userRepository;
    }

    @GetMapping
    public List<FlightSearch> getAllSearches(@AuthenticationPrincipal AuthUser user) {
        return user == null
                ? flightSearchRepository.findByOwnerIsNullOrderByCreatedAtDesc()
                : flightSearchRepository.findByOwnerIdOrderByCreatedAtDesc(user.id());
    }

    @PostMapping
    public FlightSearch createSearch(@Valid @RequestBody FlightSearch flightSearch, @AuthenticationPrincipal AuthUser user) {
        // A reference is enough to fill owner_id; it doesn't load the user row.
        flightSearch.setOwner(user == null ? null : userRepository.getReferenceById(user.id()));
        return flightSearchRepository.save(flightSearch);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteSearch(@PathVariable Long id, @AuthenticationPrincipal AuthUser user) {
        Long callerId = user == null ? null : user.id();
        // Someone else's search answers 404, not 403, so its existence isn't revealed.
        return flightSearchRepository.findById(id)
                .filter(search -> Objects.equals(ownerId(search), callerId))
                .map(search -> {
                    flightSearchRepository.delete(search);
                    return ResponseEntity.noContent().<Void>build();
                })
                .orElse(ResponseEntity.notFound().build());
    }

    private static Long ownerId(FlightSearch search) {
        return search.getOwner() == null ? null : search.getOwner().getId();
    }
}
