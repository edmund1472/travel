package travelplanner.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.LocalDateTime;

/**
 * A flight saved into an itinerary. Search results aren't stored anywhere else, so the whole
 * {@link FlightResult} is kept as a JSON snapshot: the price and times stay as they were when picked.
 */
@Entity
@Table(
        name = "itinerary_flights",
        uniqueConstraints = @UniqueConstraint(columnNames = {"itinerary_id", "flight_key"})
)
public class ItineraryFlight {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "itinerary_id")
    private Itinerary itinerary;

    /** {@link FlightResult#id()}, used to stop the same flight being added twice. */
    @Column(name = "flight_key", nullable = false)
    private String flightKey;

    /** Copied out of the snapshot so the database can sort an itinerary's flights chronologically. */
    @Column(nullable = false)
    private String departureTime;

    @Column(nullable = false, columnDefinition = "text")
    private String flightJson;

    @Column(nullable = false)
    private LocalDateTime addedAt;

    protected ItineraryFlight() {
        // for JPA
    }

    public ItineraryFlight(String flightKey, String departureTime, String flightJson) {
        this.flightKey = flightKey;
        this.departureTime = departureTime;
        this.flightJson = flightJson;
    }

    @PrePersist
    public void prePersist() {
        if (addedAt == null) {
            addedAt = LocalDateTime.now();
        }
    }

    public Long getId() {
        return id;
    }

    void setItinerary(Itinerary itinerary) {
        this.itinerary = itinerary;
    }

    public String getFlightKey() {
        return flightKey;
    }

    public String getDepartureTime() {
        return departureTime;
    }

    public String getFlightJson() {
        return flightJson;
    }

    public LocalDateTime getAddedAt() {
        return addedAt;
    }
}
