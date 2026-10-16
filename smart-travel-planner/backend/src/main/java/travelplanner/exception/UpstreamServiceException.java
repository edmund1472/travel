package travelplanner.exception;

/**
 * SerpAPI failed, timed out, or returned something we couldn't use.
 * Mapped to 502 Bad Gateway (or 504 Gateway Timeout when {@link #isTimeout()}).
 */
public class UpstreamServiceException extends RuntimeException {

    private final boolean timeout;

    public UpstreamServiceException(String message, boolean timeout, Throwable cause) {
        super(message, cause);
        this.timeout = timeout;
    }

    public UpstreamServiceException(String message) {
        this(message, false, null);
    }

    public boolean isTimeout() {
        return timeout;
    }
}
