package de.plenarly.legal;

import io.quarkiverse.bucket4j.runtime.RateLimited;
import jakarta.enterprise.context.ApplicationScoped;

/**
 * What everybody together may send. Not at the endpoint, next to the limit per IP address: there every refused message would count,
 * too, and a single address could close the form for all others.
 */
@ApplicationScoped
public class ContactLimit {

    @RateLimited(bucket = "contact-all")
    void count() {
    }
}
