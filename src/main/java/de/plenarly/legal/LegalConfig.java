package de.plenarly.legal;

import java.util.Optional;

import io.smallrye.config.ConfigMapping;
import io.smallrye.config.WithDefault;

/** Who runs this installation. Shown in the legal notice and the privacy policy, so none of it belongs in the source code. */
@ConfigMapping(prefix = "plenarly.legal")
public interface LegalConfig {

    /** The person or company, with its legal form. */
    Optional<String> name();

    /** Street and town, separated by a comma. */
    Optional<String> address();

    Optional<String> email();

    Optional<String> phone();

    /** Who acts for a company. */
    Optional<String> representative();

    /** For example "Amtsgericht München, HRB 12345". */
    Optional<String> register();

    Optional<String> vatId();

    /** How to reach the data protection officer, if there is one. */
    Optional<String> dataProtectionOfficer();

    /** The company whose servers this runs on, with its address. */
    Optional<String> hosting();

    /** The company that delivers the mails, if it is another one. */
    Optional<String> mail();

    /** Whether that company stores data in the USA; the privacy policy then says on which grounds. */
    @WithDefault("false")
    boolean mailInUsa();

    /** Whether a server in front of Plenarly keeps access logs with IP addresses; the privacy policy then says so. */
    @WithDefault("false")
    boolean accessLog();

    /** Whether the legal notice has a contact form. It needs a mail server, see quarkus.mailer.*. */
    @WithDefault("false")
    boolean contactForm();

    default boolean formAvailable() {
        return contactForm() && email().isPresent();
    }
}
