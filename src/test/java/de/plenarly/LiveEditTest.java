package de.plenarly;

import static de.plenarly.Api.as;
import static de.plenarly.Api.deck;
import static de.plenarly.Api.slide;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.net.URI;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.ValidatableResponse;
import io.vertx.core.json.JsonArray;
import io.vertx.core.json.JsonObject;

/** Changing a presentation while it is running. */
@QuarkusTest
class LiveEditTest {

    @TestHTTPResource("/")
    URI base;

    private int deck;
    private JsonObject session;
    private LiveClient stage;
    private LiveClient guest;

    private static JsonObject go(int index) {
        return new JsonObject().put("t", "go").put("index", index);
    }

    private static JsonObject pick(JsonObject view, int option) {
        return new JsonObject().put("t", "answer").put("slide", view.getJsonObject("slide").getString("id")).put("asked", view.getInteger("asked"))
                .put("picks", new JsonArray().add(option));
    }

    private void start(JsonObject... slides) {
        deck = Api.create("alice", deck("Assembly", slides));
        session = new JsonObject(as("alice").body("{\"deckId\":" + deck + "}").post("/api/sessions").then().statusCode(201).extract().asString());
        String key = as("alice").get(path("")).then().body("deckId", is(deck)).extract().path("presenterKey");
        stage = new LiveClient(base, session.getString("code"), new JsonObject().put("t", "present").put("key", key));
        guest = new LiveClient(base, session.getString("code"), new JsonObject().put("t", "join").put("participant", UUID.randomUUID().toString()));
    }

    private String path(String more) {
        return "/api/sessions/" + session.getLong("id") + more;
    }

    private void save(JsonObject... slides) {
        int version = as("alice").get("/api/decks/" + deck).then().extract().path("version");
        as("alice").body(deck("Assembly", slides).put("version", version).encode()).put("/api/decks/" + deck).then().statusCode(200);
    }

    private ValidatableResponse bringIn(String... discard) {
        return as("alice").body(new JsonObject().put("discard", new JsonArray(Arrays.asList(discard))).encode()).post(path("/changes")).then();
    }

    @Test
    void slidesNobodyHasSeenChangeFreely() throws Exception {
        JsonObject first = slide("first", "CHOICE", "One?", "A", "B");
        start(first, slide("second", "CHOICE", "Two?", "A", "B"), slide("third", "CHOICE", "Three?", "A", "B"));
        stage.send(go(0));
        guest.send(pick(guest.on("first"), 0));
        stage.await(m -> m.getLong("answered") == 1);
        as("alice").get(path("/changes")).then().body("pending", is(false)).body("past.slide", is(List.of("first"))).body("past.people", is(List.of(1)));

        // One slide is new, one different, one gone, and the one on the screen moves
        save(slide("new", "WORDS", "New?"), slide("second", "CHOICE", "Two?", "A", "B", "C"), first);
        as("alice").get(path("/changes")).then().body("pending", is(true));
        bringIn().statusCode(200).body("refused", empty());
        JsonObject moved = stage.await(m -> m.getInteger("index") == 2);
        assertEquals("first", moved.getJsonObject("slide").getString("id"));
        assertEquals(1, moved.getLong("answered"));
        stage.send(go(1));
        assertEquals(3, guest.on("second").getJsonObject("slide").getJsonArray("options").size());
        as("alice").get(path("/changes")).then().body("pending", is(false));
    }

    @Test
    void thePastOnlyChangesWithConsentAndLosesItsAnswers() throws Exception {
        start(slide("vote", "CHOICE", "Who?", "Ada", "Bo"), slide("seen", "CONTENT", "Hello"), slide("last", "CONTENT", "Bye"));
        stage.send(go(0));
        JsonObject before = guest.on("vote");
        guest.send(pick(before, 1));
        stage.await(m -> m.getLong("answered") == 1);
        stage.send(go(1));
        stage.await(m -> m.getInteger("index") == 1);
        stage.send(go(0));
        stage.await(m -> m.getInteger("index") == 0);

        save(slide("vote", "CHOICE", "Who?", "Cy", "Ada", "Bo"), slide("last", "CONTENT", "Bye"));
        bringIn().statusCode(200).body("refused.slide", is(List.of("vote", "seen"))).body("refused.people", is(List.of(1, 0)));
        bringIn("vote").statusCode(200).body("refused.slide", is(List.of("seen")));
        as("alice").get(path("/results")).then().body("slides[0].results.counts", is(List.of(0, 1)));

        bringIn("vote", "seen").statusCode(200).body("refused", empty());
        assertEquals(0, stage.await(m -> m.getInteger("total") == 2).getLong("answered"));
        JsonObject after = guest.await(m -> m.getInteger("total") == 2);
        assertNotEquals(before.getInteger("asked"), after.getInteger("asked"));
        // Sent from the old list, this would have gone to Ada instead of Bo
        guest.send(pick(before, 1));
        guest.refused("changed");
        guest.send(pick(after, 1).putNull("asked"));
        guest.refused("bad-message");
        guest.send(pick(after, 2));
        JsonObject counted = stage.await(m -> m.getLong("answered") == 1);
        assertEquals(new JsonArray().add(0).add(0).add(1), counted.getJsonObject("results").getJsonArray("counts"));
    }

    @Test
    void candidatesCanComeInWhileTheElectionIsOnTheScreen() throws Exception {
        JsonObject board = slide("board", "ELECTION", "Board").put("hideResults", true).put("lists", new JsonArray());
        JsonObject audit = slide("audit", "ELECTION", "Auditors").put("lists", new JsonArray());
        start(board, audit, slide("ideas", "IDEAS", ""));
        stage.send(go(2));
        guest.on("ideas");
        // No steps to go through yet
        stage.send(new JsonObject().put("t", "step").put("slide", "ideas").put("index", 1));
        stage.send(go(0));
        JsonObject before = guest.on("board");
        guest.send(ballot(before));
        guest.refused("bad-message");
        // Would close the election before it began
        stage.send(new JsonObject().put("t", "reveal").put("on", true));
        as("alice").get(path("/changes")).then().body("past", empty());

        // The other election is still unfinished, and nothing has to be given up
        JsonObject people = new JsonObject().put("name", "").put("candidates", new JsonArray().add("Ada").add("Bo"));
        save(board.copy().put("lists", new JsonArray().add(people)), audit, slide("ideas", "IDEAS", "Ideas?"));
        bringIn().statusCode(200).body("refused", empty());
        JsonObject after = guest.await(m -> m.getJsonObject("slide") != null && !m.getJsonObject("slide").getJsonArray("lists").isEmpty());
        assertEquals(false, after.getBoolean("closed"));
        guest.send(ballot(after, 0, 1));
        stage.await(m -> m.getLong("answered") == 1);
        as("alice").get(path("/changes")).then().body("past.slide", is(List.of("board")));
        stage.send(go(2));
        assertEquals(0, guest.on("ideas").getInteger("step"));
    }

    private static JsonObject ballot(JsonObject view, Integer... votes) {
        return new JsonObject().put("t", "answer").put("slide", view.getJsonObject("slide").getString("id")).put("asked", view.getInteger("asked"))
                .put("ballot", new JsonArray(List.of(votes)));
    }

    @Test
    void onlyRunningSessionsOfOnesOwnChangeAndNeverToNothing() {
        start(slide("a", "CONTENT", "A"));
        as("bob").body("{\"discard\":[]}").post(path("/changes")).then().statusCode(404);
        as("bob").get(path("/changes")).then().statusCode(404);
        save();
        bringIn().statusCode(409);
        as("alice").post(path("/end")).then().statusCode(204);
        bringIn().statusCode(409);
        // The report stays when the presentation goes
        as("alice").delete("/api/decks/" + deck).then().statusCode(204);
        as("alice").get(path("/results")).then().statusCode(200).body("slides.size()", is(1));
    }
}
