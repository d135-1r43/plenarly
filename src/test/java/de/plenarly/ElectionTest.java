package de.plenarly;

import static de.plenarly.Api.as;
import static de.plenarly.Api.deck;
import static de.plenarly.Api.slide;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.net.URI;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusTest;
import io.vertx.core.json.JsonArray;
import io.vertx.core.json.JsonObject;

@QuarkusTest
class ElectionTest {

    @TestHTTPResource("/")
    URI base;

    /** Three votes, at most two for one person, two lists. */
    private static JsonObject board(boolean mixed) {
        return slide("board", "ELECTION", "Who?").put("hideResults", true).put("votes", 3).put("perCandidate", 2).put("mixed", mixed)
                .put("lists", new JsonArray().add(list("Red", "Ada", " ", "Bo")).add(list("Blue", "Cy")).add(list("Empty", "")));
    }

    private static JsonObject list(String name, String... candidates) {
        return new JsonObject().put("name", name).put("candidates", new JsonArray(List.of(candidates)));
    }

    private static JsonObject ballot(Integer... votes) {
        return new JsonObject().put("t", "answer").put("slide", "board").put("ballot", new JsonArray(List.of(votes)));
    }

    private LiveClient voter(JsonObject session) throws InterruptedException {
        LiveClient voter = new LiveClient(base, session.getString("code"), new JsonObject().put("t", "join").put("participant", UUID.randomUUID().toString()));
        voter.on("board");
        return voter;
    }

    private LiveClient stage(JsonObject session) {
        String key = as("alice").get("/api/sessions/" + session.getLong("id")).then().statusCode(200).extract().path("presenterKey");
        LiveClient stage = new LiveClient(base, session.getString("code"), new JsonObject().put("t", "present").put("key", key));
        stage.send(new JsonObject().put("t", "go").put("index", 0));
        return stage;
    }

    @Test
    void votesAreCountedAndTheResultClosesTheElection() throws Exception {
        JsonObject session = Api.open("alice", deck("Club", board(true)));
        LiveClient stage = stage(session);
        LiveClient ada = voter(session);
        LiveClient bo = voter(session);
        LiveClient cy = voter(session);

        for (JsonObject wrong : List.of(ballot(3, 0, 0), ballot(2, 2, 0), ballot(-1, 1, 1), ballot(1, 1), ballot(1, 1, 1, 0))) {
            ada.send(wrong);
            ada.refused("bad-message");
        }
        ada.send(ballot(0, 0, 1));
        ada.await(m -> m.getJsonObject("mine") != null && new JsonArray().add(0).add(0).add(1).equals(m.getJsonObject("mine").getJsonArray("ballot")));
        ada.send(ballot(2, 0, 1)); // changed their mind
        bo.send(ballot(1, 0, 0)); // nobody has to use every vote
        cy.send(ballot(0, 0, 0)); // abstains
        assertNull(stage.await(m -> m.getLong("answered") == 3).getValue("results"));

        LiveClient late = voter(session);
        stage.await(m -> m.getLong("answered") == 3 && m.getInteger("of") == 4);
        cy.socket.closeAndAwait(); // their ballot still counts, so they do too
        stage.await(m -> m.getInteger("people") == 3 && m.getInteger("of") == 4);
        late.socket.closeAndAwait();
        stage.await(m -> m.getInteger("people") == 2 && m.getInteger("of") == 3);

        String path = "/api/sessions/" + session.getLong("id");
        as("alice").get(path + "/results").then().body("slides[0].results", nullValue()).body("slides[0].answered", is(3));
        as("alice").get(path + "/results.csv?lang=de").then().statusCode(200).body(not(containsString("\"Wahl\"")));

        JsonObject reveal = new JsonObject().put("t", "reveal").put("on", true);
        stage.send(reveal);
        JsonObject results = stage.await(m -> m.getBoolean("revealed")).getJsonObject("results");
        assertEquals(new JsonArray().add(3).add(0).add(1), results.getJsonArray("counts"));
        assertEquals(1, results.getInteger("abstained"));
        assertEquals(3, results.getInteger("people"));
        bo.await(m -> Boolean.TRUE.equals(m.getBoolean("closed")));
        bo.send(ballot(0, 0, 2));
        bo.refused("closed");

        as("alice").get(path + "/results").then().body("slides[0].results.counts", is(List.of(3, 0, 1)));
        as("alice").get(path + "/results.csv?lang=de").then().statusCode(200).body(containsString("\"Wahl\"")).body(containsString("\"Enthaltung\""));
    }

    @Test
    void withoutMixingAllVotesStayInOneList() throws Exception {
        JsonObject session = Api.open("alice", deck("Club", board(false)));
        LiveClient stage = stage(session);
        LiveClient ada = voter(session);
        ada.send(ballot(1, 0, 1));
        ada.refused("bad-message");
        ada.send(ballot(1, 2, 0));
        stage.await(m -> m.getLong("answered") == 1);
    }

    @Test
    void anElectionNeedsCandidatesAndNamesForItsLists() {
        JsonObject nobody = board(true).put("lists", new JsonArray().add(list("", " ")));
        JsonObject nameless = board(true).put("lists", new JsonArray().add(list("Red", "Ada")).add(list(" ", "Bo")));
        JsonObject simple = board(true).put("lists", new JsonArray().add(list("", "Ada")));
        for (JsonObject slide : List.of(nobody, nameless)) {
            int id = Api.create("alice", deck("Club", slide));
            as("alice").get("/api/decks").then().body("find { it.id == " + id + " }.ready", is(false));
        }
        int id = Api.create("alice", deck("Club", simple));
        as("alice").get("/api/decks").then().body("find { it.id == " + id + " }.ready", is(true));
        as("alice").body(deck("Club", board(true).put("votes", 0)).encode()).post("/api/decks").then().statusCode(400);
    }

    @Test
    void theEndMakesHiddenResultsKnown() throws Exception {
        JsonObject session = Api.open("alice", deck("Club", board(true)));
        LiveClient stage = stage(session);
        voter(session).send(ballot(1, 0, 0));
        stage.await(m -> m.getLong("answered") == 1);
        stage.send(new JsonObject().put("t", "end"));
        stage.await(m -> "ended".equals(m.getString("t")));
        String path = "/api/sessions/" + session.getLong("id");
        as("alice").get(path + "/results").then().body("slides[0].results.counts", is(List.of(1, 0, 0)));
        as("alice").get(path + "/results.csv?lang=de").then().body(containsString("\"Wahl\""));
    }
}
