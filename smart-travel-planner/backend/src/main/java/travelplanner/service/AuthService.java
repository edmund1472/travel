package travelplanner.service;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import travelplanner.dto.AuthResponse;
import travelplanner.dto.LoginRequest;
import travelplanner.dto.RegisterRequest;
import travelplanner.dto.UserResponse;
import travelplanner.model.User;
import travelplanner.repository.UserRepository;
import travelplanner.security.JwtService;

import java.util.Locale;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    public AuthResponse register(RegisterRequest request) {
        String email = normalize(request.email());
        if (userRepository.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with that email already exists.");
        }
        User user = userRepository.save(new User(email, passwordEncoder.encode(request.password())));
        return issueToken(user);
    }

    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(normalize(request.email())).orElse(null);
        // BCrypt re-hashes the attempt with the salt stored inside the saved hash and compares the two.
        // The same message for "no such user" and "wrong password" avoids revealing which emails exist.
        if (user == null || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Incorrect email or password.");
        }
        return issueToken(user);
    }

    private AuthResponse issueToken(User user) {
        return new AuthResponse(jwtService.createToken(user), new UserResponse(user.getId(), user.getEmail()));
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
