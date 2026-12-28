package de.plenarly.live;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.jboss.logging.Logger;

import de.plenarly.live.SessionStore.Refused;
import io.quarkus.websockets.next.OnClose;
import io.quarkus.websockets.next.OnError;
import io.quarkus.websockets.next.OnOpen;
import io.quarkus.websockets.next.OnTextMessage;
import io.quarkus.websockets.next.PathParam;
import io.quarkus.websockets.next.WebSocket;
import io.quarkus.websockets.next.WebSocketConnection;
import jakarta.inject.Inject;

/** The first message says who is talking: {@code present} with the presenter's key, or {@code join} with a participant id. */
@WebSocket(path = "/ws/{code}")
public class RoomSocket {

    private static final Logger LOG = Logger.getLogger(RoomSocket.class);

    @Inject
    Rooms rooms;

    private final Map<String, Rooms.Pace> paces = new ConcurrentHashMap<>();

    @OnOpen
    void open(WebSocketConnection connection) {
        paces.put(connection.id(), new Rooms.Pace());
    }

    @OnTextMessage
    void message(ClientMessage message, WebSocketConnection connection, @PathParam String code) {
        Rooms.Pace pace = paces.get(connection.id());
        if (pace == null || pace.tooFast()) {
            throw new Refused("too-fast");
        }
        rooms.message(connection, code, message);
    }

    @OnClose
    void close(WebSocketConnection connection) {
        paces.remove(connection.id());
        rooms.left(connection);
    }

    @OnError
    void refused(Refused e, WebSocketConnection connection) {
        Rooms.refuse(connection, e.reason);
    }

    @OnError
    void error(Exception e, WebSocketConnection connection) {
        LOG.debug("Message refused", e);
        Rooms.refuse(connection, "bad-message");
    }
}
