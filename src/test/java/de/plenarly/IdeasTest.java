package de.plenarly;

import static de.plenarly.Api.as;
import static de.plenarly.Api.deck;
import static de.plenarly.Api.slide;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.empty;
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

/** Collecting answers, voting on them, and turning open questions into this and back. */
@QuarkusTest
class IdeasTest {

    @TestHTTPResource("/")
    URI base;

    private int deck;
    private JsonObject session;

    private static JsonObject ideas(int votes, int perCandidate) {
        return slide("plan", "IDEAS", "What next?").put("votes", votes).put("perCandidate", perCandidate);
    }

    private static JsonObject text(String text) {
        return new JsonObject().put("t", "answer").put("slide", "plan").put("text", text);
    }

    private static JsonObject vote(JsonObject view, Integer... votes) {
        JsonArray ids = new JsonArray();
        view.getJsonArray("ideas").forEach(i -> ids.add(((JsonObject) i).getLong("id")));
        return new JsonObject().put("t", "answer").put("slide", "plan").put("ideas", ids).put("ballot", new JsonArray(List.of(votes)));
    }

    private static JsonObject next() {
        return new JsonObject().put("t", "next");
    }

    private static JsonObject step(int step) {
        return new JsonObject().put("t", "step").put("slide", "plan").put("index", step);
    }

    private LiveClient start(JsonObject... slides) {
        deck = Api.create("alice", deck("Club", slides));
        session = new JsonObject(as("alice").body("{\"deckId\":" + deck + "}").post("/api/sessions").then().statusCode(201).extract().asString());
        String key = as("alice").get(path("")).then().extract().path("presenterKey");
        LiveClient stage = new LiveClient(base, session.getString("code"), new JsonObject().put("t", "present").put("key", key));
        stage.send(next());
        return stage;
    }

    private LiveClient guest() throws InterruptedException {
        LiveClient guest = new LiveClient(base, session.getString("code"), new JsonObject().put("t", "join").put("participant", UUID.randomUUID().toString()));
        guest.on("plan");
        return guest;
    }

    private String path(String more) {
        return "/api/sessions/" + session.getLong("id") + more;
    }

    private void save(JsonObject... slides) {
        int version = as("alice").get("/api/decks/" + deck).then().extract().path("version");
        as("alice").body(deck("Club", slides).put("version", version).encode()).put("/api/decks/" + deck).then().statusCode(200);
    }

    private static JsonObject typing(String slide, boolean on) {
        return new JsonObject().put("t", "typing").put("slide", slide).put("on", on);
    }

    @Test
    void theStageKnowsHowManyAreTyping() throws Exception {
        LiveClient stage = start(ideas(3, 2), slide("end", "CONTENT", "Bye"));
        LiveClient ada = guest();
        LiveClient bo = guest();
        ada.send(typing("plan", true));
        bo.send(typing("plan", true));
        stage.await(m -> m.getInteger("typing") == 2);
        bo.send(typing("plan", false));
        stage.await(m -> m.getInteger("typing") == 1);
        // The answer takes the place of the skeleton at once
        ada.send(text("Lights"));
        assertEquals(0, stage.await(m -> m.getLong("answered") == 1).getInteger("typing"));

        bo.send(typing("plan", true));
        stage.await(m -> m.getInteger("typing") == 1);
        bo.socket.closeAndAwait();
        stage.await(m -> m.getInteger("people") == 1 && m.getInteger("typing") == 0);

        // Nobody writes during the vote
        ada.send(typing("plan", true));
        stage.await(m -> m.getInteger("typing") == 1);
        stage.send(next());
        assertEquals(0, stage.await(m -> m.getInteger("step") == 1).getInteger("typing"));
    }

    @Test
    void fromTheFirstIdeaToTheRanking() throws Exception {
        LiveClient stage = start(ideas(3, 2), slide("end", "CONTENT", "Bye"));
        LiveClient ada = guest();
        LiveClient bo = guest();
        ada.send(text("Lights"));
        stage.await(m -> m.getLong("answered") == 1);
        bo.send(text("Paint"));
        stage.await(m -> m.getLong("answered") == 2);
        bo.send(text("lights")); // the same idea again
        stage.await(m -> m.getJsonObject("results").getJsonArray("entries").size() == 3);
        ada.send(new JsonObject().put("t", "answer").put("slide", "plan").put("ideas", new JsonArray()).put("ballot", new JsonArray()));
        ada.refused("moved-on");

        stage.send(next());
        JsonObject voting = ada.await(m -> m.getInteger("step") == 1);
        assertEquals(2, voting.getJsonArray("ideas").size());
        ada.send(text("Too late"));
        ada.refused("moved-on");
        for (JsonObject wrong : List.of(vote(voting, 3, 0), vote(voting, 2, 2), vote(voting, 1), vote(voting, -1, 1))) {
            ada.send(wrong);
            ada.refused("bad-message");
        }
        JsonObject elsewhere = vote(voting, 1, 1);
        elsewhere.put("ideas", new JsonArray().add(1).add(2));
        ada.send(elsewhere);
        ada.refused("changed");
        ada.send(vote(voting, 0, 1));
        ada.await(m -> new JsonArray().add(0).add(1).equals(m.getJsonObject("mine").getJsonArray("ballot")));
        ada.send(vote(voting, 2, 1)); // changed their mind
        bo.send(vote(voting, 0, 0)); // abstains
        JsonObject open = stage.await(m -> m.getInteger("step") == 1 && m.getLong("answered") == 2);
        assertNull(open.getJsonObject("results").getValue("counts"));
        // Nor does the report say how the vote is going
        as("alice").get(path("/results")).then().body("slides[0].results.counts", nullValue()).body("slides[0].results.entries.size()", is(2));
        as("alice").get(path("/results.csv?lang=de")).then().body(containsString("\"Lights\";\"\"")).body(not(containsString("\"Lights\";\"2\"")));

        ada.await(m -> new JsonArray().add(2).add(1).equals(m.getJsonObject("mine").getJsonArray("ballot")));
        stage.send(next());
        JsonObject results = stage.await(m -> m.getInteger("step") == 2).getJsonObject("results");
        assertEquals(new JsonArray().add(2).add(1), results.getJsonArray("counts"));
        assertEquals(1, results.getInteger("abstained"));
        bo.await(m -> m.getBoolean("closed"));
        bo.send(vote(voting, 0, 2));
        bo.refused("closed");

        as("alice").get(path("/results")).then().body("slides[0].results.counts", is(List.of(2, 1)));
        as("alice").get(path("/results.csv?lang=de")).then().body(containsString("\"Ideensammlung\"")).body(containsString("\"Lights\";\"2\""));

        // Back and forth between slides doesn't open the vote again, only asking for it does
        stage.send(next());
        stage.await(m -> m.getInteger("index") == 1);
        stage.send(new JsonObject().put("t", "go").put("index", 0));
        stage.await(m -> m.getInteger("index") == 0 && m.getInteger("step") == 2);
        stage.send(step(1));
        stage.await(m -> m.getInteger("step") == 1);
        bo.await(m -> !m.getBoolean("closed"));

        // An idea off the screen can't be voted for, whoever wrote it
        stage.send(new JsonObject().put("t", "hide-text").put("id", ((JsonObject) voting.getJsonArray("ideas").getValue(0)).getLong("id")));
        assertEquals("Paint", ((JsonObject) bo.await(m -> m.getJsonArray("ideas").size() == 1).getJsonArray("ideas").getValue(0)).getString("text"));
        bo.send(vote(voting, 1, 0));
        bo.refused("changed");
    }

    @Test
    void openQuestionsGetAVoteWithoutLosingTheirAnswers() throws Exception {
        LiveClient stage = start(slide("plan", "OPEN", "What next?"));
        LiveClient ada = guest();
        ada.send(text("Lights"));
        stage.await(m -> m.getLong("answered") == 1);
        as("alice").get(path("/changes")).then().body("past[0].votable", is(true));

        save(ideas(2, 1));
        as("alice").body("{\"discard\":[]}").post(path("/changes")).then().statusCode(200).body("refused", empty());
        assertEquals(1, stage.await(m -> "IDEAS".equals(m.getJsonObject("slide").getString("kind"))).getLong("answered"));
        stage.send(next());
        JsonObject voting = ada.await(m -> m.getInteger("step") == 1);

        // Without votes it can still go back, and starts over when it returns
        save(slide("plan", "OPEN", "What next?"));
        as("alice").body("{\"discard\":[]}").post(path("/changes")).then().body("refused", empty());
        assertEquals(1, stage.await(m -> "OPEN".equals(m.getJsonObject("slide").getString("kind"))).getLong("answered"));
        save(ideas(2, 1));
        as("alice").body("{\"discard\":[]}").post(path("/changes")).then().body("refused", empty());
        stage.await(m -> "IDEAS".equals(m.getJsonObject("slide").getString("kind")) && m.getInteger("step") == 0);
        stage.send(next());
        stage.await(m -> m.getInteger("step") == 1);
        ada.await(m -> m.getInteger("step") == 1);
        ada.send(vote(voting, 1));
        stage.await(m -> m.getInteger("step") == 1 && m.getLong("answered") == 1);

        // Now there is something to lose
        as("alice").get(path("/changes")).then().body("past[0].votable", is(false));
        save(slide("plan", "OPEN", "What next?"));
        as("alice").body("{\"discard\":[]}").post(path("/changes")).then().body("refused.slide", is(List.of("plan")));
        as("alice").body("{\"discard\":[\"plan\"]}").post(path("/changes")).then().body("refused", empty());
        assertEquals(0, stage.await(m -> "OPEN".equals(m.getJsonObject("slide").getString("kind"))).getLong("answered"));
    }
}
