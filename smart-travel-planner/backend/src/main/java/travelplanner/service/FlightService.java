package travelplanner.service;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import travelplanner.exception.InvalidSearchException;
import travelplanner.exception.UpstreamServiceException;
import travelplanner.model.FlightResult;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.net.SocketTimeoutException;
import java.net.http.HttpTimeoutException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

@Service
public class FlightService {

    private static final Logger log = LoggerFactory.getLogger(FlightService.class);

    private static final String UPSTREAM_FAILED = "The flight search provider is unavailable right now. Please try again.";

    // Text SerpAPI puts in "error" when the route simply has no flights.
    private static final String NO_RESULTS_MARKER = "hasn't returned any results";

    // Google Flights rejects metro/city codes, but accepts a comma-separated list of airports.
    private static final Map<String, String> METRO_AREAS = Map.of(
            "NYC", "JFK,EWR,LGA",
            "LON", "LHR,LGW,STN,LTN,LCY",
            "WAS", "IAD,DCA,BWI",
            "CHI", "ORD,MDW",
            "TYO", "HND,NRT",
            "PAR", "CDG,ORY",
            "SEL", "ICN,GMP",
            "MIL", "MXP,LIN,BGY",
            "OSA", "KIX,ITM",
            "ROM", "FCO,CIA"
    );

    private static String toAirportIds(String code) {
        String upper = code.trim().toUpperCase();
        return METRO_AREAS.getOrDefault(upper, upper);
    }

    private final RestClient restClient;
    private final String apiKey;
    private final ObjectMapper objectMapper;

    public FlightService(
            RestClient.Builder restClientBuilder,
            @Value("${serpapi.api-key}") String apiKey,
            ObjectMapper objectMapper
    ) {
        this.restClient = restClientBuilder
                .baseUrl("https://serpapi.com")
                .build();

        this.apiKey = apiKey;
        this.objectMapper = objectMapper;
    }

    public List<FlightResult> searchFlights(
            String departure,
            String arrival,
            LocalDate date
    ) {

        // Also catches overlaps like NYC -> JFK, since NYC expands to JFK,EWR,LGA.
        List<String> arrivalAirports = List.of(toAirportIds(arrival).split(","));
        if (Arrays.stream(toAirportIds(departure).split(",")).anyMatch(arrivalAirports::contains)) {
            throw new InvalidSearchException("Departure and arrival airports must be different.");
        }

        String response = fetchFromSerpApi(departure, arrival, date);

        JsonNode root;
        try {
            root = objectMapper.readTree(response);
        } catch (JacksonException e) {
            log.error("SerpAPI returned unparseable JSON for {} -> {} on {}", departure, arrival, date, e);
            throw new UpstreamServiceException(UPSTREAM_FAILED);
        }

        // SerpAPI reports "no flights on this route" through the error field too. That's a
        // legitimate empty result, not a failure, so only other errors become a 502.
        if (root.has("error")) {
            String error = root.get("error").asText();
            if (error.contains(NO_RESULTS_MARKER)) {
                return List.of();
            }
            log.error("SerpAPI returned an error for {} -> {} on {}: {}", departure, arrival, date, error);
            throw new UpstreamServiceException(UPSTREAM_FAILED);
        }

        List<FlightResult> results = new ArrayList<>();
        parseFlightGroup(root.get("best_flights"), results);
        parseFlightGroup(root.get("other_flights"), results);
        return results;
    }

    private String fetchFromSerpApi(String departure, String arrival, LocalDate date) {
        try {
            return restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/search.json")
                            .queryParam("engine", "google_flights")
                            .queryParam("departure_id", toAirportIds(departure))
                            .queryParam("arrival_id", toAirportIds(arrival))
                            .queryParam("outbound_date", date.toString())
                            .queryParam("type", "2")
                            .queryParam("currency", "USD")
                            .queryParam("api_key", apiKey)
                            .build())
                    .retrieve()
                    .body(String.class);

        } catch (RestClientResponseException e) {
            // SerpAPI answered with 4xx/5xx: bad key (401), out of credits (429), outage (5xx)...
            log.error("SerpAPI responded {} for {} -> {} on {}: {}",
                    e.getStatusCode(), departure, arrival, date, e.getResponseBodyAsString());
            throw new UpstreamServiceException(UPSTREAM_FAILED, false, e);

        } catch (ResourceAccessException e) {
            // Network-level failure. Don't log e.getMessage(): it contains the request URL, api_key included.
            Throwable cause = e.getMostSpecificCause();
            boolean timeout = cause instanceof SocketTimeoutException || cause instanceof HttpTimeoutException;
            log.error("Couldn't reach SerpAPI for {} -> {} on {}: {}",
                    departure, arrival, date, cause.getClass().getSimpleName());
            throw new UpstreamServiceException(
                    timeout ? "The flight search provider took too long to respond. Please try again." : UPSTREAM_FAILED,
                    timeout, e);
        }
    }

    private void parseFlightGroup(
            JsonNode flightGroup,
            List<FlightResult> results
    ) {

        if (flightGroup == null || !flightGroup.isArray()) {
            return;
        }

        for (JsonNode itinerary : flightGroup) {

            JsonNode flights = itinerary.get("flights");

            if (flights == null || !flights.isArray() || flights.isEmpty()) {
                continue;
            }

            JsonNode firstFlight = flights.get(0);
            JsonNode lastFlight = flights.get(flights.size() - 1);

            String id = firstFlight
                    .path("flight_number")
                    .asText();

            String airline = firstFlight
                    .path("airline")
                    .asText();

            String airlineLogo = firstFlight
                    .path("airline_logo")
                    .asText();

            String departure = firstFlight
                    .path("departure_airport")
                    .path("id")
                    .asText();

            String arrival = lastFlight
                    .path("arrival_airport")
                    .path("id")
                    .asText();

            String departureTime = firstFlight
                    .path("departure_airport")
                    .path("time")
                    .asText();

            String arrivalTime = lastFlight
                    .path("arrival_airport")
                    .path("time")
                    .asText();

            int totalDuration = itinerary
                    .path("total_duration")
                    .asInt();

            String duration = formatDuration(totalDuration);

            int stops = flights.size() - 1;

            double price = itinerary
                    .path("price")
                    .asDouble();

            FlightResult result = new FlightResult(
                    id,
                    airline,
                    airlineLogo,
                    departure,
                    arrival,
                    departureTime,
                    arrivalTime,
                    duration,
                    stops,
                    price
            );

            results.add(result);
        }
    }

    private String formatDuration(int minutes) {

        int hours = minutes / 60;
        int remainingMinutes = minutes % 60;

        return hours + "h " + remainingMinutes + "m";
    }
}