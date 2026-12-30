package de.plenarly.deck;

import java.time.Instant;
import java.util.UUID;

import org.jboss.resteasy.reactive.ResponseStatus;

import de.plenarly.account.CurrentUser;
import io.quarkus.security.Authenticated;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.Response.Status;

@Path("/api/images")
public class ImageResource {

    private static final int MAX_BYTES = 5 * 1024 * 1024;

    @Inject
    CurrentUser user;

    @Inject
    Images images;

    public record Stored(UUID id) {
    }

    @POST
    @Authenticated
    @Consumes("application/octet-stream")
    @Transactional
    @ResponseStatus(201)
    public Stored upload(byte[] data) {
        if (data != null && data.length > MAX_BYTES) {
            throw new ClientErrorException("Images can have up to 5 MB", Status.REQUEST_ENTITY_TOO_LARGE);
        }
        String type = Images.typeOf(data);
        if (type == null) {
            throw new ClientErrorException("Only PNG, JPEG, WebP and GIF", Status.UNSUPPORTED_MEDIA_TYPE);
        }
        if (!images.fits(user.id(), data.length)) {
            throw new ClientErrorException("No space left for more images", Status.CONFLICT);
        }
        Image image = new Image();
        image.id = UUID.randomUUID();
        image.owner = user.id();
        image.contentType = type;
        image.data = data;
        image.createdAt = Instant.now();
        image.persist();
        return new Stored(image.id);
    }

    @GET
    @Path("/{id}")
    public Response get(UUID id) {
        Image image = Image.findById(id);
        if (image == null) {
            throw new NotFoundException();
        }
        return Response.ok(image.data, image.contentType)
                .header("Cache-Control", "public, max-age=31536000, immutable")
                .header("X-Content-Type-Options", "nosniff").build();
    }
}
