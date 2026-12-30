package de.plenarly.live;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.ClientErrorException;

/** The daily limit of 20 and the end of a session, without anything being sent. */
@QuarkusTest
class InvitationStoreTest {

    @Inject
    InvitationStore store;

    @Inject
    SessionStore sessions;

    @Inject
    EntityManager em;

    @BeforeEach
    @Transactional
    void startOver() {
        em.createNativeQuery("delete from invitation_quota").executeUpdate();
    }

    private final String owner = UUID.randomUUID().toString();

    private Long open(String... emails) {
        return sessions.open(owner, null, "Club", List.of(), List.of(emails)).id;
    }

    @Test
    void aRestartCostsNothing() {
        Long session = open("ada@example.org", "bo@example.org", "cy@example.org");
        store.done(store.next(session), true);
        assertEquals(17, store.left(owner));
        store.recover();
        assertEquals(19, store.left(owner), "only one mail went out");
        assertEquals(2, store.retry(session, owner));
        assertEquals(17, store.left(owner));
    }

    @Test
    void aMailThatFailedCostsNothing() {
        Long session = open("ada@example.org");
        store.done(store.next(session), false);
        assertEquals(20, store.left(owner));
        assertEquals(1, store.retry(session, owner));
        assertEquals(19, store.left(owner));
    }

    @Test
    void nobodyIsInvitedToASessionThatIsOver() {
        Long session = open("ada@example.org");
        sessions.end(session);
        assertNull(store.next(session));
        assertThrows(ClientErrorException.class, () -> store.add(session, owner, List.of("bo@example.org")));
        assertThrows(ClientErrorException.class, () -> store.retry(session, owner));
        assertEquals(0, Invitation.count("sessionId", session));
    }

    @Test
    void manyAccountsTogetherHaveALimitToo() {
        String[] twenty = IntStream.range(0, 20).mapToObj(i -> "p" + i + "@example.org").toArray(String[]::new);
        for (int i = 0; i < 5; i++) {
            sessions.open("account " + i, null, "Club", List.of(), List.of(twenty));
        }
        assertEquals(0, store.left(owner));
        assertThrows(ClientErrorException.class, () -> open("ada@example.org"));
        store.recover();
        assertEquals(20, store.left(owner), "nothing was sent after all");
    }
}
