package de.plenarly.live;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Supplier;

import org.jboss.logging.Logger;

import de.plenarly.live.InvitationStore.Next;
import io.quarkus.mailer.MailTemplate.MailTemplateInstance;
import io.quarkus.runtime.StartupEvent;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.inject.Inject;

/** Sends the personal links in the background, a few at a time, because mail servers slow down whoever is in a hurry. */
@ApplicationScoped
public class Invitations {

    private static final Logger LOG = Logger.getLogger(Invitations.class);
    private static final int AT_ONCE = 2;
    private static final int TRIES = 3;
    /** With the pauses in between, about a quarter of an hour. */
    private static final int DATABASE_TRIES = 20;

    @Inject
    InvitationStore store;

    @Inject
    Rooms rooms;

    private final ExecutorService sender = Executors.newFixedThreadPool(AT_ONCE, Thread.ofPlatform().name("plenarly-mail-", 0).daemon().factory());

    /** What all mails of a session have in common. {@code site} is where the app runs, without a slash at the end. */
    record Letter(boolean german, String site, String host) {
    }

    /** The mail, see templates/Invitations. */
    record invite(boolean german, String title, String host, String link, String site) implements MailTemplateInstance {
    }

    void start(@Observes StartupEvent event) {
        store.recover();
    }

    @PreDestroy
    void stop() {
        sender.shutdownNow();
    }

    void send(Long session, Letter letter) {
        sender.execute(() -> {
            try {
                for (Next mail = insist(() -> store.next(session)); mail != null; mail = insist(() -> store.next(session))) {
                    Next done = mail;
                    boolean sent = deliver(mail, letter);
                    insist(() -> {
                        store.done(done, sent);
                        return null;
                    });
                    rooms.touch(session);
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } catch (RuntimeException e) {
                LOG.errorf(e, "Could not send the invitations of session %d", session);
            }
        });
    }

    /** The database may be away for some minutes. Nobody else would go on with the remaining addresses. */
    private static <T> T insist(Supplier<T> work) throws InterruptedException {
        for (int attempt = 1;; attempt++) {
            try {
                return work.get();
            } catch (RuntimeException e) {
                if (attempt == DATABASE_TRIES) {
                    throw e;
                }
                LOG.warnf("Invitations are waiting for the database, attempt %d of %d: %s", attempt, DATABASE_TRIES, e.getClass().getSimpleName());
                Thread.sleep(Math.min(60_000, 500L << attempt));
            }
        }
    }

    private static boolean deliver(Next mail, Letter letter) {
        // Browsers keep what follows the # to themselves, so the key is in no server's log
        String link = letter.site() + "/s/" + mail.code() + "#" + mail.ticket().key();
        String title = mail.title().replaceAll("\\s+", " ");
        for (int attempt = 1; attempt <= TRIES; attempt++) {
            try {
                new invite(letter.german(), title, letter.host(), link, letter.site()).to(mail.email())
                        // Never the presenter's words, or strangers could send anything they like in our name
                        .subject(letter.german() ? "Einladung zu einer Abstimmung" : "Invitation to a vote").sendAndAwait();
                return true;
            } catch (RuntimeException e) {
                // Without the address: logs outlive the session
                LOG.warnf("Could not send an invitation, attempt %d of %d: %s", attempt, TRIES, e.getClass().getSimpleName());
                try {
                    Thread.sleep(1500L * attempt);
                } catch (InterruptedException stop) {
                    Thread.currentThread().interrupt();
                    return false;
                }
            }
        }
        return false;
    }
}
