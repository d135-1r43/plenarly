package de.plenarly.deck;

import java.time.Instant;
import java.util.List;

import org.jboss.resteasy.reactive.ResponseStatus;

import de.plenarly.account.CurrentUser;
import io.quarkus.security.Authenticated;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.Response.Status;

/** The signed-in user's presentations. */
@Path("/api/decks")
@Authenticated
public class DeckResource {

    private static final int TITLE = 100;
    private static final int DECKS_EACH = 500;

    @Inject
    CurrentUser user;

    @Inject
    Images images;

    public record Summary(Long id, String title, int slideCount, boolean ready, Instant updatedAt) {
        static Summary of(Deck d) {
            return new Summary(d.id, d.title, d.slides.size(), d.ready(), d.updatedAt);
        }
    }

    /** {@code version} is the one the editor loaded; saving over a newer one is refused. New decks have none. */
    public record Draft(
            @NotNull @Size(max = TITLE) String title,
            @NotNull @Size(max = 100) List<@NotNull @Valid Slide> slides,
            Integer version) {
    }

    public record Full(Long id, String title, List<Slide> slides, int version, Instant updatedAt) {
        static Full of(Deck d) {
            return new Full(d.id, d.title, d.slides, d.version, d.updatedAt);
        }
    }

    @GET
    public List<Summary> list() {
        return Deck.<Deck> list("owner = ?1 order by updatedAt desc, id desc", user.id()).stream().map(Summary::of).toList();
    }

    @GET
    @Path("/{id}")
    public Full get(Long id) {
        return Full.of(Deck.owned(id, user.id()));
    }

    @POST
    @Transactional
    @ResponseStatus(201)
    public Full create(@Valid @NotNull Draft draft) {
        return Full.of(store(fresh(), draft.title(), draft.slides()));
    }

    @POST
    @Path("/{id}/copy")
    @Transactional
    @ResponseStatus(201)
    public Full copy(Long id, @Context HttpHeaders headers) {
        Wording wording = Wording.of(headers);
        Deck original = Deck.owned(id, user.id());
        String title = original.displayTitle(wording);
        String start = title.substring(0, Math.min(title.length(), TITLE - wording.copy.length()));
        return Full.of(store(fresh(), start + wording.copy, original.slides));
    }

    @PUT
    @Path("/{id}")
    @Transactional
    public Full update(Long id, @Valid @NotNull Draft draft) {
        Deck deck = Deck.owned(id, user.id());
        if (!Integer.valueOf(deck.version).equals(draft.version())) {
            // Saved before, but the answer got lost on the way to the editor
            if (deck.title.equals(draft.title().strip()) && deck.slides.equals(draft.slides())) {
                return Full.of(deck);
            }
            throw new ClientErrorException("This presentation was changed somewhere else", Status.CONFLICT);
        }
        return Full.of(store(deck, draft.title(), draft.slides()));
    }

    @DELETE
    @Path("/{id}")
    @Transactional
    public void delete(Long id) {
        Deck.owned(id, user.id()).delete();
        images.deleteUnused(user.id());
    }

    private Deck fresh() {
        if (Deck.count("owner", user.id()) >= DECKS_EACH) {
            throw new ClientErrorException("Too many presentations", Status.CONFLICT);
        }
        Deck deck = new Deck();
        deck.owner = user.id();
        return deck;
    }

    private static Deck store(Deck deck, String title, List<Slide> slides) {
        if (slides.stream().map(Slide::id).distinct().count() < slides.size()) {
            throw new BadRequestException("Two slides have the same id");
        }
        deck.title = title.strip();
        deck.slides = List.copyOf(slides);
        deck.updatedAt = Instant.now();
        deck.persistAndFlush();
        return deck;
    }
}
