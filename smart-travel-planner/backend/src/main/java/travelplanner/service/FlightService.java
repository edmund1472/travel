package travelplanner.service;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import travelplanner.exception.InvalidSearchException;
import travelplanner.exception.UpstreamServiceException;
import travelplanner.model.FlightResult;
import travelplanner.model.FlightSegment;
import travelplanner.model.Layover;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.net.SocketTimeoutException;
import java.net.URLEncoder;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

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

    /** "NYC,BOS" -> "JFK,EWR,LGA,BOS": expands metro codes and drops duplicates. */
    private static String toAirportIds(String codes) {
        return Arrays.stream(codes.split(","))
                .map(code -> code.trim().toUpperCase())
                .filter(code -> !code.isEmpty())
                .flatMap(code -> Arrays.stream(METRO_AREAS.getOrDefault(code, code).split(",")))
                .distinct()
                .collect(Collectors.joining(","));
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

        if (apiKey == null || apiKey.isBlank()) {
            log.error("SERPAPI_API_KEY is not set; flight search is unavailable");
            throw new UpstreamServiceException("Flight search isn't configured on the server yet.");
        }

        // With several origins, one may also be the destination (JFK,LAX -> LAX). Drop it rather
        // than fail the whole search; only reject when nothing is left. Expanding first also
        // catches metro overlaps like NYC -> JFK.
        List<String> arrivalAirports = List.of(toAirportIds(arrival).split(","));
        String origins = Arrays.stream(toAirportIds(departure).split(","))
                .filter(airport -> !arrivalAirports.contains(airport))
                .collect(Collectors.joining(","));
        if (origins.isEmpty()) {
            throw new InvalidSearchException("You can't fly from and to the same airport.");
        }

        String response = fetchFromSerpApi(origins, arrival, date);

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
        String bookingUrl = bookingUrl(root, departure, arrival, date);
        parseFlightGroup(root.get("best_flights"), bookingUrl, results);
        parseFlightGroup(root.get("other_flights"), bookingUrl, results);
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
            String bookingUrl,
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

            List<FlightSegment> segments = new ArrayList<>();
            for (JsonNode flight : flights) {
                segments.add(parseSegment(flight));
            }

            List<Layover> layovers = new ArrayList<>();
            for (JsonNode layover : itinerary.path("layovers")) {
                layovers.add(new Layover(
                        layover.path("id").asText(),
                        layover.path("name").asText(),
                        formatDuration(layover.path("duration").asInt()),
                        layover.path("overnight").asBoolean(false)
                ));
            }

            FlightSegment first = segments.getFirst();
            FlightSegment last = segments.getLast();

            String flightNumbers = String.join(" · ", segments.stream().map(FlightSegment::flightNumber).toList());

            // Flight numbers plus departure time uniquely identify an itinerary within a search.
            String id = (String.join("-", segments.stream().map(FlightSegment::flightNumber).toList())
                    + "-" + first.departureTime()).replaceAll("[^A-Za-z0-9-]", "");

            JsonNode emissions = itinerary.path("carbon_emissions");

            results.add(new FlightResult(
                    id,
                    flightNumbers,
                    first.airline(),
                    first.airlineLogo(),
                    first.departureAirport(),
                    last.arrivalAirport(),
                    first.departureTime(),
                    last.arrivalTime(),
                    formatDuration(itinerary.path("total_duration").asInt()),
                    segments.size() - 1,
                    itinerary.path("price").asDouble(),
                    segments,
                    layovers,
                    gramsToKg(emissions.path("this_flight")),
                    gramsToKg(emissions.path("typical_for_this_route")),
                    bookingUrl
            ));
        }
    }

    private FlightSegment parseSegment(JsonNode flight) {

        List<String> amenities = new ArrayList<>();
        for (JsonNode extension : flight.path("extensions")) {
            amenities.add(extension.asText());
        }

        JsonNode from = flight.path("departure_airport");
        JsonNode to = flight.path("arrival_airport");

        return new FlightSegment(
                flight.path("airline").asText(),
                flight.path("airline_logo").asText(),
                flight.path("flight_number").asText(),
                from.path("id").asText(),
                from.path("name").asText(),
                from.path("time").asText(),
                to.path("id").asText(),
                to.path("name").asText(),
                to.path("time").asText(),
                formatDuration(flight.path("duration").asInt()),
                flight.path("airplane").asText(),
                flight.path("travel_class").asText(),
                flight.path("legroom").asText(),
                flight.path("overnight").asBoolean(false),
                flight.path("often_delayed_by_over_30_min").asBoolean(false),
                amenities
        );
    }

    /** SerpAPI only links to the whole search, not a single itinerary, so this opens Google Flights for the route. */
    private static String bookingUrl(JsonNode root, String departure, String arrival, LocalDate date) {
        String fromSerpApi = root.path("search_metadata").path("google_flights_url").asText("");
        if (!fromSerpApi.isBlank()) {
            return fromSerpApi;
        }
        String query = "Flights from " + departure + " to " + arrival + " on " + date + " one way";
        return "https://www.google.com/travel/flights?q=" + URLEncoder.encode(query, StandardCharsets.UTF_8);
    }

    private static Integer gramsToKg(JsonNode grams) {
        return grams.isNumber() ? Math.round(grams.asInt() / 1000f) : null;
    }

    private String formatDuration(int minutes) {

        int hours = minutes / 60;
        int remainingMinutes = minutes % 60;

        return hours + "h " + remainingMinutes + "m";
    }
}
