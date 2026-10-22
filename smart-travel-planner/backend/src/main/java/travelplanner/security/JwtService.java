package travelplanner.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import travelplanner.model.User;

import javax.crypto.SecretKey;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;

/**
 * Creates and verifies JWTs. A token is "header.payload.signature": the payload says who the user is
 * and when the token expires, and the signature (HMAC-SHA256 with our secret key) proves the server
 * issued it and nobody changed the payload since.
 */
@Service
public class JwtService {

    private static final Logger log = LoggerFactory.getLogger(JwtService.class);

    private final SecretKey key;
    private final Duration lifetime;

    public JwtService(
            @Value("${jwt.secret:}") String secret,
            @Value("${jwt.lifetime:7d}") Duration lifetime
    ) {
        if (secret.isBlank()) {
            // Fine for local development; set JWT_SECRET in .env so logins survive restarts.
            log.warn("JWT_SECRET is not set: using a random key, so everyone is signed out when the server restarts.");
            this.key = Jwts.SIG.HS256.key().build();
        } else {
            this.key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(secret));
        }
        this.lifetime = lifetime;
    }

    public String createToken(User user) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(String.valueOf(user.getId()))
                .claim("email", user.getEmail())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(lifetime)))
                .signWith(key)
                .compact();
    }

    /**
     * Returns the user a token belongs to.
     *
     * @throws JwtException if the signature is wrong, the token was edited, or it has expired
     */
    public AuthUser parse(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();
        return new AuthUser(Long.valueOf(claims.getSubject()), claims.get("email", String.class));
    }
}
