package travelplanner.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import travelplanner.model.Itinerary;

import java.util.List;

public interface ItineraryRepository extends JpaRepository<Itinerary, Long> {

    // Loads every itinerary's flights in the same query instead of one extra query per itinerary.
    @EntityGraph(attributePaths = "flights")
    List<Itinerary> findAllByOrderByCreatedAtDesc();
}
