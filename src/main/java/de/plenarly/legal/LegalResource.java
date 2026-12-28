package de.plenarly.legal;

import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;

/** For the legal notice and the privacy policy, which everybody can read. */
@Path("/api/legal")
public class LegalResource {

    @Inject
    LegalConfig config;

    /** What has not been configured is null. */
    public record Operator(String name, String address, String email, String phone, String representative, String register, String vatId,
            String dataProtectionOfficer, String hosting, String mail, boolean mailInUsa, boolean contactForm, boolean accessLog) {
    }

    @GET
    public Operator operator() {
        return new Operator(config.name().orElse(null), config.address().orElse(null), config.email().orElse(null),
                config.phone().orElse(null), config.representative().orElse(null), config.register().orElse(null),
                config.vatId().orElse(null), config.dataProtectionOfficer().orElse(null), config.hosting().orElse(null),
                config.mail().orElse(null), config.mailInUsa(), config.formAvailable(), config.accessLog());
    }
}
