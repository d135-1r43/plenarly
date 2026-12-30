package de.plenarly.legal;

import java.util.List;

import org.jboss.logging.Logger;
import org.jboss.resteasy.reactive.ResponseStatus;

import io.quarkiverse.bucket4j.runtime.RateLimited;
import io.quarkiverse.bucket4j.runtime.resolver.IpResolver;
import io.quarkus.mailer.MailTemplate.MailTemplateInstance;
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
import jakarta.ws.rs.core.UriInfo;

/** The contact form of the legal notice. Messages go to the operator by mail and are not stored here. */
@Path("/api/contact")
public class ContactResource {

    private static final Logger LOG = Logger.getLogger(ContactResource.class);

    @Inject
    LegalConfig config;

    @Inject
    ContactLimit everybody;

    /** The mail, see templates/ContactResource. {@code site} is where the app runs, without a slash at the end. */
    record contact(String email, List<String> lines, String site) implements MailTemplateInstance {
    }

    /** {@code website} is a field that people don't see. Whoever fills it in is a program. */
    public record Message(
            @NotBlank @Email @Pattern(regexp = "\\S+") @Size(max = 254) String email,
            @NotBlank @Size(max = 5000) String text,
            String website) {
    }

    @POST
    @ResponseStatus(204)
    @RateLimited(bucket = "contact", identityResolver = IpResolver.class)
    public void send(@NotNull @Valid Message message, UriInfo uri) {
        if (!config.formAvailable()) {
            throw new NotFoundException();
        }
        if (message.website() != null && !message.website().isBlank()) {
            return;
        }
        everybody.count();
        try {
            String site = uri.getBaseUri().resolve("/").toString().replaceFirst("/$", "");
            new contact(message.email(), message.text().strip().lines().toList(), site)
                    .to(config.email().orElseThrow())
                    .subject("Plenarly: Nachricht über das Kontaktformular")
                    .replyTo(message.email())
                    .sendAndAwait();
        } catch (RuntimeException e) {
            LOG.error("Could not send a message from the contact form", e);
            throw new ServerErrorException(502);
        }
    }
}
