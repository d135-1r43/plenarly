package de.plenarly;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.net.URI;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.function.Predicate;

import io.quarkus.websockets.next.BasicWebSocketConnector;
import io.quarkus.websockets.next.WebSocketClientConnection;
import io.vertx.core.json.JsonObject;

/** A browser in a live session. */
class LiveClient {
    final BlockingQueue<JsonObject> inbox = new LinkedBlockingQueue<>();
    final WebSocketClientConnection socket;

    LiveClient(URI base, String code, JsonObject hello) {
        socket = BasicWebSocketConnector.create().baseUri(base).path("/ws/" + code)
                .onTextMessage((c, m) -> inbox.add(new JsonObject(m))).connectAndAwait();
        send(hello);
    }

    void send(JsonObject m) {
        socket.sendTextAndAwait(m.encode());
    }

    JsonObject await(Predicate<JsonObject> wanted) throws InterruptedException {
        long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < end) {
            JsonObject m = inbox.poll(100, TimeUnit.MILLISECONDS);
            if (m != null && wanted.test(m)) {
                return m;
            }
        }
        throw new AssertionError("Expected message never came");
    }

    JsonObject on(String slide) throws InterruptedException {
        return await(m -> m.getJsonObject("slide") != null && slide.equals(m.getJsonObject("slide").getString("id")));
    }

    void refused(String reason) throws InterruptedException {
        assertEquals(reason, await(m -> "problem".equals(m.getString("t"))).getString("reason"));
    }
}
