package de.plenarly;

import static de.plenarly.Api.as;
import static de.plenarly.Api.deck;
import static de.plenarly.Api.slide;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import io.quarkus.mailer.Mail;
import io.quarkus.mailer.MockMailbox;
import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.vertx.core.json.JsonArray;
import io.vertx.core.json.JsonObject;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;

/** Sessions in which only invited people take part. */
@QuarkusTest
class InvitationTest {

    @TestHTTPResource("/")
    URI base;

    @Inject
    MockMailbox mailbox;

    @Inject
    EntityManager em;

    @BeforeEach
    @Transactional
    void startOver() {
        mailbox.clear();
        em.createNativeQuery("delete from invitation_quota").executeUpdate();
    }

    private static JsonObject request(int deck, String... emails) {
        return new JsonObject().put("deckId", deck).put("emails", new JsonArray(List.of(emails)));
    }

    private static JsonObject open(String... emails) {
        int deck = Api.create("alice", deck("Works council", slide("pick", "CHOICE", "Agree?", "Yes", "No")));
        return new JsonObject(as("alice").header("Accept-Language", "de").body(request(deck, emails).encode()).post("/api/sessions")
                .then().statusCode(201).extract().asString());
    }

    private Mail mailTo(String email) throws InterruptedException {
        for (int i = 0; i < 100 && mailbox.getMailsSentTo(email).isEmpty(); i++) {
            Thread.sleep(50);
        }
        assertEquals(1, mailbox.getMailsSentTo(email).size(), "one mail to " + email);
        return mailbox.getMailsSentTo(email).getFirst();
    }

    private String key(String email, String code) throws InterruptedException {
        Matcher link = Pattern.compile("/s/" + code + "#([\\w-]{32})\\s").matcher(mailTo(email).getText());
        assertTrue(link.find());
        return link.group(1);
    }

    private LiveClient join(String code, String ticket) {
        return new LiveClient(base, code, new JsonObject().put("t", "join").put("participant", UUID.randomUUID().toString()).put("ticket", ticket));
    }

    private LiveClient presenter(JsonObject session) {
        String key = as("alice").get("/api/sessions/" + session.getLong("id")).then().extract().path("presenterKey");
        return new LiveClient(base, session.getString("code"), new JsonObject().put("t", "present").put("key", key));
    }

    private static JsonObject pick(int option) {
        return new JsonObject().put("t", "answer").put("slide", "pick").put("picks", new JsonArray().add(option));
    }

    private long count(String sql, Object id) {
        return ((Number) em.createNativeQuery(sql).setParameter(1, id).getSingleResult()).longValue();
    }

    @Test
    void oneLinkIsOneAnonymousVote() throws Exception {
        JsonObject session = open("Ada@example.org", "bo@example.org", "ada@example.org");
        long id = session.getLong("id");
        String code = session.getString("code");
        String ada = key("ada@example.org", code);
        String bo = key("bo@example.org", code);
        assertNotEquals(ada, bo);
        assertEquals("Einladung zu einer Abstimmung", mailTo("ada@example.org").getSubject(), "nothing the presenter wrote");
        assertTrue(mailTo("ada@example.org").getText().contains("Titel: Works council"));
        assertTrue(mailTo("ada@example.org").getHtml().contains("#" + ada));

        LiveClient stage = presenter(session);
        stage.await(m -> m.getInteger("invited") == 2 && m.getJsonObject("mails").getLong("sent") == 2);
        join(code, null).refused("invited-only");
        join(code, "x".repeat(32)).refused("invited-only");

        LiveClient phone = join(code, ada);
        LiveClient laptop = join(code, ada);
        LiveClient other = join(code, bo);
        stage.await(m -> m.getInteger("people") == 2);
        stage.send(new JsonObject().put("t", "go").put("index", 0));
        phone.on("pick");
        laptop.on("pick");
        phone.send(pick(0));
        laptop.send(pick(1));
        JsonObject seen = other.await(m -> m.getJsonObject("turnout") != null && m.getJsonObject("turnout").getLong("answered") == 1);
        assertEquals(2, seen.getJsonObject("turnout").getInteger("invited"), "everybody sees the numbers");
        other.send(pick(0));
        JsonObject counted = stage.await(m -> m.getLong("answered") == 2);
        assertEquals(counted.getInteger("invited"), counted.getInteger("of"));
        assertEquals(2, counted.getJsonObject("results").getJsonArray("counts").stream().mapToInt(c -> (Integer) c).sum(), "two people, two votes");

        // Neither the key nor the address is stored next to an answer
        List<?> participants = em.createNativeQuery("select distinct participant from answer where session_id = ?1").setParameter(1, id).getResultList();
        List<?> hashes = em.createNativeQuery("select hash from ticket where session_id = ?1").setParameter(1, id).getResultList();
        assertEquals(2, hashes.size());
        for (Object hash : hashes) {
            assertFalse(participants.stream().anyMatch(p -> hash.toString().startsWith(p.toString())));
            assertFalse(List.of(ada, bo).contains(hash.toString()));
        }

        // Comparing two exports would tell who voted when
        as("alice").get("/api/sessions/" + id + "/results.csv?lang=en").then().statusCode(409);

        stage.send(new JsonObject().put("t", "end"));
        phone.await(m -> "ended".equals(m.getString("t")));
        assertEquals(0, count("select count(*) from invitation where session_id = ?1", id), "the addresses are gone");
        assertEquals(0, count("select count(*) from ticket where session_id = ?1", id));
        as("alice").get("/api/sessions/" + id + "/results").then().body("invited", is(2)).body("people", is(2));
        String csv = as("alice").get("/api/sessions/" + id + "/results.csv?lang=en").then().statusCode(200).extract().asString();
        assertTrue(csv.contains("\"Agree?\",\"Poll\",\"\",\"Yes\",\"\",\"\",\"\""), csv);
    }

    @Test
    void morePeopleCanBeInvitedLater() throws Exception {
        JsonObject session = open("ada@example.org");
        String path = "/api/sessions/" + session.getLong("id") + "/invitations";
        String more = "{\"emails\":[\"ada@example.org\",\"cy@example.org\"]}";
        as("bob").body(more).post(path).then().statusCode(404);
        as("bob").get(path).then().statusCode(404);
        as("alice").body(more).post(path).then().statusCode(204);
        LiveClient stage = presenter(session);
        stage.await(m -> m.getInteger("invited") == 2 && m.getJsonObject("mails").getLong("sent") == 2);
        mailTo("ada@example.org");
        mailTo("cy@example.org");
        as("alice").get(path).then().body("failed", is(List.of()));

        JsonObject open = Api.open("alice", deck("Open", slide("a", "CONTENT", "Hello")));
        as("alice").body(more).post("/api/sessions/" + open.getLong("id") + "/invitations").then().statusCode(409);
    }

    @Test
    void nobodySendsMassesOfMail() {
        as("alice").get("/api/sessions/invitations").then().body("available", is(true)).body("left", is(20));
        int deck = Api.create("alice", deck("Many", slide("a", "CONTENT", "Hello")));
        String[] many = java.util.stream.IntStream.range(0, 21).mapToObj(i -> "p" + i + "@example.org").toArray(String[]::new);
        int before = as("alice").get("/api/sessions").then().extract().<List<?>> path("id").size();
        as("alice").body(request(deck, many).encode()).post("/api/sessions").then().statusCode(429);
        as("alice").body(request(deck, "nobody").encode()).post("/api/sessions").then().statusCode(400);
        as("alice").body(request(deck).encode()).post("/api/sessions").then().statusCode(400);
        assertEquals(before, as("alice").get("/api/sessions").then().extract().<List<?>> path("id").size(), "no session is left behind");
        assertEquals(0, mailbox.getTotalMessagesSent());
        open("a@example.org", "b@example.org");
        as("alice").get("/api/sessions/invitations").then().body("left", is(18));
        as("bob").get("/api/sessions/invitations").then().body("left", is(20));
    }

    /** Two senders at the same time, with a commit that takes long enough for the second to read what the first is changing. */
    @Test
    void nobodyGetsTwoLinks() throws Exception {
        sql("create function slow() returns trigger language plpgsql as 'begin perform pg_sleep(0.2); return null; end'");
        sql("create constraint trigger slow after update on invitation deferrable initially deferred for each row execute function slow()");
        try {
            JsonObject session = open("ada@example.org", "bo@example.org", "cy@example.org");
            as("alice").post("/api/sessions/" + session.getLong("id") + "/invitations/retry").then().statusCode(204);
            presenter(session).await(m -> m.getJsonObject("mails").getLong("pending") == 0);
            for (String email : List.of("ada@example.org", "bo@example.org", "cy@example.org")) {
                mailTo(email);
            }
            assertEquals(3, count("select count(*) from ticket where session_id = ?1", session.getLong("id")));
        } finally {
            sql("drop trigger slow on invitation");
            sql("drop function slow()");
        }
    }

    @Test
    void mailsGoOutAfterTheDatabaseWasAway() throws Exception {
        sql("create function broken() returns trigger language plpgsql as 'begin raise exception ''away''; end'");
        sql("create trigger broken before insert on ticket for each row execute function broken()");
        try {
            open("ada@example.org", "bo@example.org");
            Thread.sleep(500);
            assertEquals(0, mailbox.getTotalMessagesSent());
        } finally {
            sql("drop trigger broken on ticket");
            sql("drop function broken()");
        }
        mailTo("ada@example.org");
        mailTo("bo@example.org");
    }

    private void sql(String statement) {
        QuarkusTransaction.requiringNew().run(() -> em.createNativeQuery(statement).executeUpdate());
    }
}
