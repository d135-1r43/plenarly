package de.plenarly;

import static io.restassured.RestAssured.given;

import io.restassured.http.ContentType;
import io.restassured.specification.RequestSpecification;
import io.vertx.core.json.JsonArray;
import io.vertx.core.json.JsonObject;

/** What the tests need over and over. */
final class Api {

    private Api() {
    }

    static RequestSpecification as(String user) {
        return given().auth().preemptive().basic(user, user).contentType(ContentType.JSON);
    }

    static JsonObject slide(String id, String kind, String title, String... options) {
        return new JsonObject().put("id", id).put("kind", kind).put("title", title).put("text", null).put("image", null)
                .put("options", new JsonArray(java.util.List.of(options))).put("multiple", false).put("hideResults", false)
                .put("low", null).put("high", null);
    }

    static JsonObject deck(String title, JsonObject... slides) {
        return new JsonObject().put("title", title).put("version", 0).put("slides", new JsonArray(java.util.List.of(slides)));
    }

    static int create(String user, JsonObject deck) {
        return as(user).body(deck.encode()).post("/api/decks").then().statusCode(201).extract().path("id");
    }

    static JsonObject open(String user, JsonObject deck) {
        int id = create(user, deck);
        return new JsonObject(as(user).body("{\"deckId\":" + id + "}").post("/api/sessions").then().statusCode(201).extract().asString());
    }
}
