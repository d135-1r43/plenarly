package de.plenarly.live;

import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;

/** For the audience, who has no account. */
@Path("/api/rooms")
public class RoomResource {

    @Inject
    SessionStore store;

    public record Exists(boolean exists) {
    }

    @GET
    @Path("/{code}")
    public Exists exists(String code) {
        return new Exists(store.running(code) != null);
    }
}
