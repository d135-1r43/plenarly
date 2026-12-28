package de.plenarly.legal;

import org.jboss.logging.Logger;
import org.jboss.resteasy.reactive.ResponseStatus;

import io.quarkiverse.bucket4j.runtime.RateLimited;
import io.quarkiverse.bucket4j.runtime.resolver.IpResolver;
import io.quarkus.mailer.Mail;
import io.quarkus.mailer.Mailer;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.ServerErrorException;

/** The contact form of the legal notice. Messages go to the operator by mail and are not stored here. */
@Path("/api/contact")
public class ContactResource {

    private static final Logger LOG = Logger.getLogger(ContactResource.class);

    @Inject
    LegalConfig config;

    @Inject
    Mailer mailer;

    /** {@code website} is a field that people don't see. Whoever fills it in is a program. */
    public record Message(
            @NotBlank @Email @Pattern(regexp = "\\S+") @Size(max = 254) String email,
            @NotBlank @Size(max = 5000) String text,
            String website) {
    }

    @POST
    @ResponseStatus(204)
    @RateLimited(bucket = "contact", identityResolver = IpResolver.class)
    @RateLimited(bucket = "contact-all")
    public void send(@NotNull @Valid Message message) {
        if (!config.formAvailable()) {
            throw new NotFoundException();
        }
        if (message.website() != null && !message.website().isBlank()) {
            return;
        }
        try {
            mailer.send(Mail.withText(config.email().orElseThrow(), "Plenarly: Nachricht über das Kontaktformular",
                    "Von: " + message.email() + "\n\n" + message.text().strip() + "\n").setReplyTo(message.email()));
        } catch (RuntimeException e) {
            LOG.error("Could not send a message from the contact form", e);
            throw new ServerErrorException(502);
        }
    }
}
