package travelplanner.controller;

import jakarta.validation.constraints.FutureOrPresent;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import travelplanner.model.FlightResult;
import travelplanner.service.FlightService;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/flights")
public class FlightSearchController {

    private static final String AIRPORT_CODE = "^[A-Za-z]{3}$";
    private static final String AIRPORT_CODE_MESSAGE = "must be a 3-letter airport code";

    private final FlightService flightService;

    public FlightSearchController(FlightService flightService) {
        this.flightService = flightService;
    }

    @GetMapping(
            value = "/search",
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    public List<FlightResult> searchFlights(
            @RequestParam @NotBlank @Pattern(regexp = AIRPORT_CODE, message = AIRPORT_CODE_MESSAGE) String departure,
            @RequestParam @NotBlank @Pattern(regexp = AIRPORT_CODE, message = AIRPORT_CODE_MESSAGE) String arrival,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            @FutureOrPresent(message = "can't be in the past") LocalDate date
    ) {
        return flightService.searchFlights(
                departure,
                arrival,
                date
        );
    }
}
