package de.plenarly;

import static de.plenarly.Api.as;
import static de.plenarly.Api.deck;
import static de.plenarly.Api.slide;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.hibernate.orm.panache.Panache;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.vertx.core.json.JsonArray;
import io.vertx.core.json.JsonObject;

@QuarkusTest
class SessionFlowTest {

    @TestHTTPResource("/")
    URI base;

    private static JsonObject msg(String t) {
        return new JsonObject().put("t", t);
    }

    private static JsonObject answer(String slide) {
        return msg("answer").put("slide", slide);
    }

    private LiveClient participant(String code) {
        return new LiveClient(base, code, msg("join").put("participant", UUID.randomUUID().toString()));
    }

    private LiveClient presenter(JsonObject session) {
        String key = as("alice").get("/api/sessions/" + session.getLong("id")).then().statusCode(200).extract().path("presenterKey");
        return new LiveClient(base, session.getString("code"), msg("present").put("key", key));
    }

    @Test
    void runsAWholeSession() throws Exception {
        JsonObject rating = slide("rate", "SCALE", "How was it?", "Food", "Talks").put("hideResults", true);
        JsonObject session = Api.open("alice", deck("All-hands", slide("hello", "CONTENT", "Welcome"),
                slide("pick", "CHOICE", "Where?", "Lake", "Roof", " "), slide("words", "WORDS", "One word?"), rating));
        String code = session.getString("code");
        given().get("/api/rooms/" + code).then().body("exists", is(true));

        LiveClient stage = presenter(session);
        assertEquals(-1, stage.await(m -> true).getInteger("index"));
        LiveClient ada = participant(code);
        String boId = UUID.randomUUID().toString();
        LiveClient bo = new LiveClient(base, code, msg("join").put("participant", boId));
        stage.await(m -> m.getInteger("people") == 2);

        stage.send(msg("go").put("index", 1));
        assertEquals(2, ada.on("pick").getJsonObject("slide").getJsonArray("options").size(), "empty options are gone");
        bo.on("pick");
        ada.send(answer("pick").put("picks", new JsonArray().add(0)));
        ada.await(m -> new JsonArray().add(0).equals(m.getJsonObject("mine").getJsonArray("picks")));
        ada.send(answer("pick").put("picks", new JsonArray().add(1))); // changed their mind
        bo.send(answer("pick").put("picks", new JsonArray().add(1)));
        JsonObject counted = stage.await(m -> m.getLong("answered") == 2
                && new JsonArray().add(0).add(2).equals(m.getJsonObject("results").getJsonArray("counts")));
        assertTrue(counted.getBoolean("revealed"));
        ada.send(answer("pick").put("picks", new JsonArray().add(0).add(1)));
        ada.refused("bad-message");

        stage.send(msg("go").put("index", 2));
        ada.on("words");
        bo.on("words");
        ada.send(answer("pick").put("picks", new JsonArray().add(0)));
        ada.refused("moved-on");
        ada.send(answer("words").put("text", "  Trust "));
        ada.send(answer("words").put("text", "rude"));
        bo.send(answer("words").put("text", "trust"));
        stage.await(m -> m.getJsonObject("results") != null && m.getJsonObject("results").getJsonArray("words") != null
                && m.getJsonObject("results").getJsonArray("words").size() == 2
                && m.getJsonObject("results").getJsonArray("words").getJsonObject(0).getInteger("count") == 2);
        stage.send(msg("hide-word").put("slide", "words").put("text", "RUDE"));
        stage.await(m -> m.getJsonObject("results").getJsonArray("words").size() == 1);
        ada.send(answer("words").put("text", "three"));
        ada.send(answer("words").put("text", "four"));
        ada.refused("limit");

        stage.send(msg("go").put("index", 99)); // stops at the last slide
        ada.on("rate");
        ada.send(answer("rate").put("ratings", new JsonArray().add(4).addNull()));
        JsonObject secret = stage.await(m -> m.getInteger("index") == 3 && m.getLong("answered") == 1);
        assertNull(secret.getValue("results"), "hidden results must not reach the big screen");
        stage.send(msg("reveal").put("on", true));
        JsonObject shown = stage.await(m -> m.getBoolean("revealed") && m.getInteger("index") == 3);
        assertEquals(4.0, shown.getJsonObject("results").getJsonArray("ratings").getJsonObject(0).getDouble("average"));

        // Bo's phone drops and comes back as the same person
        stage.send(msg("go").put("index", 1));
        stage.await(m -> m.getInteger("index") == 1);
        bo.socket.closeAndAwait();
        stage.await(m -> m.getInteger("people") == 1);
        LiveClient again = new LiveClient(base, code, msg("join").put("participant", boId));
        assertEquals(new JsonArray().add(1), again.on("pick").getJsonObject("mine").getJsonArray("picks"));

        String path = "/api/sessions/" + session.getLong("id");
        stage.send(msg("end"));
        ada.await(m -> "ended".equals(m.getString("t")));
        given().get("/api/rooms/" + code).then().body("exists", is(false));
        as("alice").get(path + "/results").then().statusCode(200).body("running", is(false)).body("people", is(2))
                .body("slides[1].results.counts", is(List.of(0, 2)));
        as("bob").get(path + "/results").then().statusCode(404);
        as("bob").get(path + "/results.csv").then().statusCode(404);
        as("bob").get(path).then().statusCode(404);
        as("bob").post(path + "/end").then().statusCode(404);
        as("bob").delete(path).then().statusCode(404);
        as("alice").delete(path).then().statusCode(204);
        as("alice").get("/api/sessions").then().body("id", not(hasItem(session.getInteger("id"))));
    }

    @Test
    void theAudienceAsksAndVotes() throws Exception {
        JsonObject session = Api.open("alice", deck("Q&A", slide("a", "CONTENT", "Hello")));
        LiveClient stage = presenter(session);
        LiveClient ada = participant(session.getString("code"));
        LiveClient bo = participant(session.getString("code"));
        ada.send(msg("ask").put("text", "First?"));
        bo.await(m -> m.getJsonArray("questions").size() == 1);
        bo.send(msg("ask").put("text", "=1+1"));
        JsonArray both = ada.await(m -> m.getJsonArray("questions").size() == 2).getJsonArray("questions");
        assertTrue(both.getJsonObject(0).getBoolean("mine"));
        assertFalse(both.getJsonObject(1).getBoolean("mine"));
        long second = both.getJsonObject(1).getLong("id");

        ada.send(msg("vote").put("id", second).put("on", true));
        ada.send(msg("vote").put("id", second).put("on", true)); // counts once
        JsonObject top = stage.await(m -> m.getJsonArray("questions").size() == 2
                && m.getJsonArray("questions").getJsonObject(0).getInteger("votes") > 0).getJsonArray("questions").getJsonObject(0);
        assertEquals(second, top.getLong("id"));
        assertEquals(1, top.getInteger("votes"));

        String csv = as("alice").get("/api/sessions/" + session.getLong("id") + "/results.csv?lang=de").then().statusCode(200).extract().asString();
        assertTrue(csv.contains("\"'=1+1\""), "spreadsheets must not run what the audience wrote");

        stage.send(msg("mark").put("id", second).put("state", "HIDDEN"));
        ada.await(m -> m.getJsonArray("questions").size() == 1);
        stage.send(msg("qa").put("on", false));
        ada.await(m -> !m.getBoolean("qaOpen"));
        ada.send(msg("ask").put("text", "Too late?"));
        ada.refused("questions-closed");
    }

    @Test
    void onlyThePresenterSteers() throws Exception {
        JsonObject session = Api.open("alice", deck("Mine", slide("a", "CONTENT", "Hello")));
        String code = session.getString("code");
        new LiveClient(base, code, msg("present").put("key", "guess")).refused("not-presenter");
        LiveClient eve = participant(code);
        eve.await(m -> "audience".equals(m.getString("t")));
        eve.send(msg("go").put("index", 0));
        eve.refused("bad-message");
        eve.send(msg("end"));
        eve.refused("bad-message");
        given().get("/api/rooms/" + code).then().body("exists", is(true));
        new LiveClient(base, "000000", msg("join").put("participant", UUID.randomUUID().toString())).refused("no-session");
    }

    @Test
    void deletingARunningSessionSendsEverybodyHome() throws Exception {
        JsonObject session = Api.open("alice", deck("Gone", slide("a", "OPEN", "Hello?")));
        LiveClient ada = participant(session.getString("code"));
        ada.await(m -> "audience".equals(m.getString("t")));
        as("alice").delete("/api/sessions/" + session.getLong("id")).then().statusCode(204);
        ada.await(m -> "ended".equals(m.getString("t")));
    }

    @Test
    void aConnectionIsOnePerson() throws Exception {
        JsonObject session = Api.open("alice", deck("Mine", slide("a", "CONTENT", "Hello")));
        LiveClient stage = presenter(session);
        LiveClient eve = participant(session.getString("code"));
        stage.await(m -> m.getInteger("people") == 1);
        eve.send(msg("join").put("participant", UUID.randomUUID().toString()));
        eve.refused("bad-message");
    }

    @Test
    void codesCannotBeTriedOut() throws Exception {
        String code = Api.open("alice", deck("Mine", slide("a", "CONTENT", "Hello"))).getString("code");
        JsonObject join = msg("join").put("participant", UUID.randomUUID().toString());
        for (int i = 0; i < 5; i++) {
            given().header("X-Forwarded-For", "2001:db8::" + i).get("/api/rooms/00000" + i).then().body("exists", is(false));
            new LiveClient(base, "00000" + i, join, "2001:db8::1:" + i).refused("no-session");
        }
        given().header("X-Forwarded-For", "2001:db8::9").get("/api/rooms/" + code).then().statusCode(429);
        new LiveClient(base, code, join, "2001:db8::9").refused("wrong-codes");
        given().header("X-Forwarded-For", "2001:db8:1::9").get("/api/rooms/" + code).then().body("exists", is(true));
        new LiveClient(base, code, join, "2001:db8:1::9").await(m -> "audience".equals(m.getString("t")));
    }

    @Test
    void onlyTheTopQuestionsAreShown() throws Exception {
        JsonObject session = Api.open("alice", deck("Q&A", slide("a", "CONTENT", "Hello")));
        List<LiveClient> crowd = new ArrayList<>();
        for (int i = 0; i < 30; i++) {
            LiveClient one = participant(session.getString("code"));
            crowd.add(one);
            for (int j = 0; j < 10; j++) {
                one.send(msg("ask").put("text", "Question " + i + "." + j));
            }
        }
        for (LiveClient one : crowd) {
            one.await(m -> m.getJsonArray("questions").stream().filter(q -> ((JsonObject) q).getBoolean("mine")).count() == 10);
            one.socket.closeAndAwait();
        }
        LiveClient late = participant(session.getString("code"));
        assertEquals(100, late.await(m -> "audience".equals(m.getString("t"))).getJsonArray("questions").size());
        late.send(msg("ask").put("text", "One more?"));
        late.refused("many-questions");
    }

    @Test
    void screensCatchUpAfterTheDatabaseWasAway() throws Exception {
        JsonObject session = Api.open("alice", deck("Mine", slide("a", "CONTENT", "Hello")));
        LiveClient stage = presenter(session);
        LiveClient phone = participant(session.getString("code"));
        stage.await(m -> m.getInteger("people") == 1);
        phone.await(m -> "audience".equals(m.getString("t")));
        sql("alter table question_vote rename to question_vote_away");
        try {
            stage.send(msg("go").put("index", 0));
            Thread.sleep(500);
        } finally {
            sql("alter table question_vote_away rename to question_vote");
        }
        phone.on("a");
        stage.on("a");
    }

    private static void sql(String statement) {
        QuarkusTransaction.requiringNew().run(() -> Panache.getEntityManager().createNativeQuery(statement).executeUpdate());
    }
}
