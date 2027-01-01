package de.plenarly;

import static de.plenarly.Api.as;
import static de.plenarly.Api.create;
import static de.plenarly.Api.deck;
import static de.plenarly.Api.slide;
import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import de.plenarly.deck.Image;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;

@QuarkusTest
class DeckResourceTest {

    private static final byte[] PNG = { (byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10 };

    @BeforeEach
    void emptyShelves() {
        for (String user : List.of("alice", "bob")) {
            List<Integer> ids = as(user).get("/api/decks").path("id");
            ids.forEach(id -> as(user).delete("/api/decks/" + id).then().statusCode(204));
        }
    }

    @Test
    void savesCopiesAndDeletes() {
        int id = create("alice", deck("Mine", slide("a", "CHOICE", "Tea?", "Yes", "No")));
        as("alice").body(deck("Renamed", slide("a", "OPEN", "Why?")).encode()).put("/api/decks/" + id).then().statusCode(200)
                .body("title", is("Renamed")).body("version", is(1)).body("slides[0].kind", is("OPEN"));
        as("alice").header("Accept-Language", "de").post("/api/decks/" + id + "/copy").then().statusCode(201)
                .body("title", is("Renamed (Kopie)"));
        as("alice").delete("/api/decks/" + id).then().statusCode(204);
        as("alice").get("/api/decks").then().body("title", contains("Renamed (Kopie)"));
    }

    @Test
    void authorsChooseHowAPollIsDrawn() {
        // The helper leaves the chart out, as decks from before this setting do
        int id = create("alice", deck("Mine", slide("a", "CHOICE", "Tea?", "Yes", "No"), slide("b", "CHOICE", "Cake?", "Yes", "No").put("chart", "FAN"), slide("c", "CHOICE", "Pie?", "Yes", "No").put("chart", "DOTS")));
        as("alice").get("/api/decks/" + id).then().body("slides.chart", contains("BARS", "FAN", "DOTS"));
        as("alice").body(deck("Mine", slide("a", "CHOICE", "Tea?", "Yes", "No").put("chart", "PIE")).encode()).put("/api/decks/" + id)
                .then().statusCode(400);
    }

    @Test
    void authorsChooseHowARatingIsDrawn() {
        int id = create("alice", deck("Mine", slide("a", "SCALE", "How was it?", "Food", "Music", "Room"), slide("b", "SCALE", "And now?", "Food", "Music", "Room").put("chart", "WEB")));
        as("alice").get("/api/decks/" + id).then().body("slides.chart", contains("BARS", "WEB"));
    }

    @Test
    void nobodyReachesSomeoneElsesDeck() {
        int id = create("alice", deck("Secret", slide("a", "OPEN", "Why?")));
        as("bob").get("/api/decks").then().body("$", hasSize(0));
        as("bob").get("/api/decks/" + id).then().statusCode(404);
        as("bob").body(deck("Stolen").encode()).put("/api/decks/" + id).then().statusCode(404);
        as("bob").post("/api/decks/" + id + "/copy").then().statusCode(404);
        as("bob").delete("/api/decks/" + id).then().statusCode(404);
        as("bob").body("{\"deckId\":" + id + "}").post("/api/sessions").then().statusCode(404);
        as("alice").get("/api/decks/" + id).then().body("title", is("Secret"));
    }

    @Test
    void visitorsMustSignIn() {
        given().get("/api/decks").then().statusCode(401);
        given().get("/api/sessions").then().statusCode(401);
        given().get("/api/me").then().statusCode(401);
        given().get("/api/auth/password").then().statusCode(401);
        given().contentType("application/octet-stream").body(PNG).post("/api/images").then().statusCode(401);
        as("alice").get("/api/me").then().body("username", is("alice"));
    }

    @Test
    void aStaleEditorCannotOverwriteNewerChanges() {
        int id = create("alice", deck("v0"));
        as("alice").body(deck("v1").encode()).put("/api/decks/" + id).then().statusCode(200);
        as("alice").body(deck("stale").encode()).put("/api/decks/" + id).then().statusCode(409);
    }

    @Test
    void savingTheSameAgainIsNoConflict() {
        int id = create("alice", deck("v0"));
        String saved = deck(" v1 ", slide("a", "CHOICE", "Tea?", "Yes", "")).encode();
        int version = as("alice").body(saved).put("/api/decks/" + id).then().statusCode(200).extract().path("version");
        as("alice").body(saved).put("/api/decks/" + id).then().statusCode(200).body("version", is(version));
    }

    @Test
    void halfWrittenDecksCanBePresentedButNotEmptyOnes() {
        int id = create("alice", deck("", slide("a", "CHOICE", "Tea?", "Yes", "")));
        as("alice").get("/api/decks").then().body("ready", contains(false));
        as("alice").body("{\"deckId\":" + id + "}").post("/api/sessions").then().statusCode(201);
        int empty = create("alice", deck(""));
        as("alice").body("{\"deckId\":" + empty + "}").post("/api/sessions").then().statusCode(409);
    }

    @Test
    void brokenDecksAreRejected() {
        as("alice").body(deck("x", slide("a", "OPEN", "?"), slide("a", "OPEN", "?")).encode()).post("/api/decks").then().statusCode(400);
        as("alice").body(deck("x", slide("not valid!", "OPEN", "?")).encode()).post("/api/decks").then().statusCode(400);
        as("alice").body(deck("x".repeat(101)).encode()).post("/api/decks").then().statusCode(400);
    }

    @Test
    void imagesAreRecognisedByTheirContent() {
        String id = given().auth().preemptive().basic("alice", "alice").contentType("application/octet-stream").body(PNG)
                .post("/api/images").then().statusCode(201).extract().path("id");
        given().get("/api/images/" + id).then().statusCode(200).contentType("image/png").header("X-Content-Type-Options", "nosniff");
        given().auth().preemptive().basic("alice", "alice").contentType("application/octet-stream")
                .body("<svg onload='alert(1)'/>".getBytes()).post("/api/images").then().statusCode(415);
        given().auth().preemptive().basic("alice", "alice").contentType(ContentType.JSON).body("{}").post("/api/images").then().statusCode(415);
    }

    private static int upload(String user, int size) {
        return given().auth().preemptive().basic(user, user).contentType("application/octet-stream").body(Arrays.copyOf(PNG, size))
                .post("/api/images").statusCode();
    }

    @Test
    void imagesHaveALimitPerAccount() {
        // The database may still have those of an earlier run
        QuarkusTransaction.requiringNew().run(() -> Image.delete("owner in ('alice', 'bob')"));
        assertEquals(201, upload("bob", 600_000));
        assertEquals(409, upload("bob", 600_000));
        assertEquals(201, upload("alice", 600_000));
        // Not on any slide for more than a day
        QuarkusTransaction.requiringNew().run(() -> Image.update("createdAt = ?1 where owner = ?2", Instant.now().minus(2, ChronoUnit.DAYS), "bob"));
        assertEquals(201, upload("bob", 600_000));
    }
}
