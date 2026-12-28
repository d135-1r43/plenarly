package de.plenarly;

import static de.plenarly.Api.as;
import static de.plenarly.Api.deck;
import static de.plenarly.Api.slide;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusTest;
import io.vertx.core.json.JsonArray;
import io.vertx.core.json.JsonObject;

@QuarkusTest
class BotsTest {

    @TestHTTPResource("/")
    URI base;

    private static JsonObject bots(int count) {
        return new JsonObject().put("t", "bots").put("count", count);
    }

    private static JsonObject group(String name, String... candidates) {
        return new JsonObject().put("name", name).put("candidates", new JsonArray(List.of(candidates)));
    }

    private LiveClient stage(JsonObject session) {
        String key = as("alice").get("/api/sessions/" + session.getLong("id")).then().statusCode(200).extract().path("presenterKey");
        return new LiveClient(base, session.getString("code"), new JsonObject().put("t", "present").put("key", key));
    }

    @Test
    void botsAnswerEveryKindOfSlideAndLeaveNothingBehind() throws Exception {
        JsonObject board = slide("board", "ELECTION", "Who?").put("votes", 3).put("perCandidate", 2).put("mixed", false)
                .put("lists", new JsonArray().add(group("Red", "Ada", "Bo")).add(group("Blue", "Cy", "Di")));
        JsonObject session = Api.open("alice", deck("Trial", board, slide("poll", "CHOICE", "Where?", "Here", "There").put("multiple", true),
                slide("rating", "SCALE", "How?", "Food", "Music"), slide("words", "WORDS", "What?"), slide("open", "OPEN", "Why?"),
                slide("ideas", "IDEAS", "What next?").put("votes", 3).put("perCandidate", 2)));
        LiveClient stage = stage(session);
        stage.send(bots(20));
        stage.await(m -> Integer.valueOf(20).equals(m.getInteger("people")));

        List<String> slides = List.of("board", "poll", "rating", "words", "open", "ideas");
        for (int i = 0; i < slides.size(); i++) {
            String id = slides.get(i);
            stage.send(new JsonObject().put("t", "go").put("index", i));
            stage.await(m -> m.getJsonObject("slide") != null && id.equals(m.getJsonObject("slide").getString("id")) && m.getLong("answered") == 20);
        }
        stage.send(new JsonObject().put("t", "next"));
        stage.await(m -> m.getInteger("step") == 1 && m.getLong("answered") == 20);
        stage.send(bots(0));
        JsonObject empty = stage.await(m -> m.getInteger("people") == 0);
        assertEquals(0, empty.getLong("answered"));
        assertTrue(empty.getJsonArray("questions").isEmpty());
    }

    @Test
    void theAudienceCannotBringBots() throws Exception {
        JsonObject session = Api.open("alice", deck("Trial", slide("words", "WORDS", "What?")));
        LiveClient guest = new LiveClient(base, session.getString("code"), new JsonObject().put("t", "join").put("participant", UUID.randomUUID().toString()));
        guest.await(m -> "audience".equals(m.getString("t")));
        guest.send(bots(5));
        guest.refused("bad-message");
    }
}
