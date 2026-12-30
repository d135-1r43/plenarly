package de.plenarly.live;

import io.vertx.core.http.HttpServerRequest;
import jakarta.inject.Inject;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.Response.Status;

/** For the audience, who has no account. */
@Path("/api/rooms")
public class RoomResource {

    @Inject
    SessionStore store;

    @Inject
    Guesses guesses;

    public record Exists(boolean exists) {
    }

    @GET
    @Path("/{code}")
    public Exists exists(String code, @Context HttpServerRequest request) {
        String ip = request.remoteAddress().host();
        if (guesses.tooMany(ip)) {
            throw new ClientErrorException("Too many wrong codes", Status.TOO_MANY_REQUESTS);
        }
        boolean exists = store.running(code) != null;
        if (!exists) {
            guesses.wrong(ip);
        }
        return new Exists(exists);
    }
}
