package de.plenarly;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.net.URI;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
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
    /** What came with each slide, by its id. Browsers send it back with the answer. */
    private final Map<String, Integer> asked = new ConcurrentHashMap<>();

    LiveClient(URI base, String code, JsonObject hello) {
        this(base, code, hello, "127.0.0.1");
    }

    LiveClient(URI base, String code, JsonObject hello, String ip) {
        socket = BasicWebSocketConnector.create().baseUri(base).addHeader("X-Forwarded-For", ip).path("/ws/" + code)
                .onTextMessage((c, m) -> receive(new JsonObject(m))).connectAndAwait();
        send(hello);
    }

    private void receive(JsonObject m) {
        if (m.getInteger("asked") != null) {
            asked.put(m.getJsonObject("slide").getString("id"), m.getInteger("asked"));
        }
        inbox.add(m);
    }

    /** Answers get the number of the slide unless they already say something about it. */
    void send(JsonObject message) {
        JsonObject m = message.copy();
        if ("answer".equals(m.getString("t")) && !m.containsKey("asked")) {
            m.put("asked", asked.get(m.getString("slide")));
        }
        socket.sendTextAndAwait(m.encode());
    }

    JsonObject await(Predicate<JsonObject> wanted) throws InterruptedException {
        JsonObject last = null;
        long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (System.nanoTime() < end) {
            JsonObject m = inbox.poll(100, TimeUnit.MILLISECONDS);
            if (m != null && wanted.test(m)) {
                return m;
            }
            last = m != null ? m : last;
        }
        throw new AssertionError("Expected message never came. The last other one: " + last);
    }

    JsonObject on(String slide) throws InterruptedException {
        return await(m -> m.getJsonObject("slide") != null && slide.equals(m.getJsonObject("slide").getString("id")));
    }

    void refused(String reason) throws InterruptedException {
        assertEquals(reason, await(m -> "problem".equals(m.getString("t"))).getString("reason"));
    }
}
