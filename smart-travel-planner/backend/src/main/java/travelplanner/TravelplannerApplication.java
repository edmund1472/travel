package travelplanner;

import io.github.cdimascio.dotenv.Dotenv;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

// Users live in our own table, so skip Spring's default in-memory user with a generated password.
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class TravelplannerApplication {

    public static void main(String[] args) {

        Dotenv dotenv = Dotenv.configure()
                .directory("./")
                .ignoreIfMissing()
                .load();

        String dbPassword = dotenv.get("DB_PASSWORD");
        if (dbPassword != null) {
            System.setProperty("DB_PASSWORD", dbPassword);
        }

        String serpApiKey = dotenv.get("SERPAPI_API_KEY");
        if (serpApiKey != null) {
            System.setProperty("SERPAPI_API_KEY", serpApiKey);
        }

        String jwtSecret = dotenv.get("JWT_SECRET");
        if (jwtSecret != null) {
            System.setProperty("JWT_SECRET", jwtSecret);
        }

        SpringApplication.run(TravelplannerApplication.class, args);
    }
}