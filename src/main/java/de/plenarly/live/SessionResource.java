package de.plenarly.live;

import java.net.Inet4Address;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.resteasy.reactive.ResponseStatus;
import org.jboss.resteasy.reactive.RestQuery;

import de.plenarly.account.CurrentUser;
import de.plenarly.deck.Deck;
import de.plenarly.deck.Slide;
import de.plenarly.deck.Wording;
import io.quarkus.security.Authenticated;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.Response.Status;
import jakarta.ws.rs.core.UriInfo;

/** The signed-in user's sessions, running and past. */
@Path("/api/sessions")
@Authenticated
public class SessionResource {

    @Inject
    CurrentUser user;

    @Inject
    SessionStore store;

    @Inject
    Rooms rooms;

    @Inject
    InvitationStore invitationStore;

    @Inject
    Invitations invitations;

    @Inject
    EntityManager em;

    @ConfigProperty(name = "plenarly.invitations.enabled", defaultValue = "false")
    boolean invitationsEnabled;

    @ConfigProperty(name = "plenarly.public-url")
    Optional<String> publicUrl;

    /** Without {@code emails} everybody who knows the code can take part, otherwise only these people. */
    public record Open(@NotNull Long deckId, @Size(min = 1, max = 5000) List<@NotNull @Email @Pattern(regexp = "\\S+") @Size(max = 254) String> emails) {
    }

    public record Invite(@NotNull @Size(min = 1, max = 5000) List<@NotNull @Email @Pattern(regexp = "\\S+") @Size(max = 254) String> emails) {
    }

    /** {@code left} is how many more mails this account can send today. */
    public record Allowance(boolean available, int left) {
    }

    /** Addresses that got no mail. */
    public record Undelivered(List<String> failed) {
    }

    public record Opened(Long id, String code) {
    }

    public record Summary(Long id, String title, String code, boolean running, Instant startedAt, Instant endedAt, long people,
            Integer invited, Long deckId) {
    }

    /** {@code joinBase} is the address participants can reach this server at. */
    public record Desk(Long id, String title, String code, String presenterKey, boolean running, String joinBase, Long deckId) {
    }

    /** Whether the presentation differs from what the session has, and the slides that can't simply be changed any more. */
    public record Changes(boolean pending, List<SessionStore.Past> past) {
    }

    /** Without {@code refused} the changes are in. */
    public record Edited(List<SessionStore.Past> refused) {
    }

    /** {@code discard} has the slides from the past that may change, which costs their answers. */
    public record Edit(@NotNull @Size(max = 100) Set<@NotNull String> discard) {
    }

    /** While the session runs, {@code results} are missing as long as they are hidden, and {@code step} is where the slide is. */
    public record SlideResults(Slide slide, Results results, long answered, Integer step) {
    }

    public record Asked(String text, int votes, Question.State state) {
    }

    public record Report(Long id, String title, boolean running, Instant startedAt, Instant endedAt, long people, Integer invited,
            List<SlideResults> slides, List<Asked> questions) {
    }

    @POST
    @ResponseStatus(201)
    public Opened open(@Valid @NotNull Open request, @Context HttpHeaders headers, @Context UriInfo uri) {
        if (request.emails() != null) {
            requireInvitations();
        }
        Deck deck = Deck.owned(request.deckId(), user.id());
        requireSlides(deck);
        LiveSession s = store.open(user.id(), deck.id, deck.displayTitle(Wording.of(headers)), slides(deck),
                request.emails());
        if (request.emails() != null) {
            invitations.send(s.id, letter(headers, uri));
        }
        return new Opened(s.id, s.code);
    }

    @GET
    public List<Summary> list() {
        @SuppressWarnings("unchecked")
        List<Object[]> rows = em.createNativeQuery("""
                select a.session_id, count(distinct a.participant) from answer a join live_session s on s.id = a.session_id
                where s.owner = :owner group by a.session_id""").setParameter("owner", user.id()).getResultList();
        Map<Long, Long> people = new HashMap<>();
        rows.forEach(r -> people.put(((Number) r[0]).longValue(), ((Number) r[1]).longValue()));
        return LiveSession.<LiveSession> list("owner = ?1 order by startedAt desc", user.id()).stream()
                .map(s -> new Summary(s.id, s.title, s.code, s.endedAt == null, s.startedAt, s.endedAt, people.getOrDefault(s.id, 0L), s.invited,
                        s.deckId))
                .toList();
    }

    @GET
    @Path("/{id}")
    public Desk get(Long id, @Context UriInfo uri) {
        LiveSession s = LiveSession.owned(id, user.id());
        return new Desk(s.id, s.title, s.code, s.presenterKey, s.endedAt == null, joinBase(uri), s.deckId);
    }

    @GET
    @Path("/{id}/changes")
    public Changes changes(Long id, @Context HttpHeaders headers) {
        LiveSession s = requireRunning(id);
        Deck deck = source(s);
        List<Slide> slides = slides(deck);
        boolean pending = !s.slides.equals(slides) || !s.title.equals(deck.displayTitle(Wording.of(headers)));
        return new Changes(pending, store.past(id));
    }

    /** Brings the presentation as it is now into the running session, unless slides from the past would change without consent. */
    @POST
    @Path("/{id}/changes")
    public Edited edit(Long id, @Valid @NotNull Edit request, @Context HttpHeaders headers) {
        Deck deck = source(requireRunning(id));
        requireSlides(deck);
        List<SessionStore.Past> refused = store.edit(id, deck.displayTitle(Wording.of(headers)), slides(deck), request.discard());
        rooms.edited(id);
        return new Edited(refused);
    }

    private LiveSession requireRunning(Long id) {
        LiveSession s = LiveSession.owned(id, user.id());
        if (s.endedAt != null) {
            throw new ClientErrorException("This session is over", Status.CONFLICT);
        }
        return s;
    }

    private Deck source(LiveSession s) {
        if (s.deckId == null) {
            throw new NotFoundException();
        }
        return Deck.owned(s.deckId, user.id());
    }

    /** Incomplete slides are fine: the presenter may only learn during the session who stands for election. */
    private static void requireSlides(Deck deck) {
        if (deck.slides.isEmpty()) {
            throw new ClientErrorException("This presentation has no slides", Status.CONFLICT);
        }
    }

    private static List<Slide> slides(Deck deck) {
        return deck.slides.stream().map(Slide::tidy).toList();
    }

    @GET
    @Path("/invitations")
    public Allowance allowance() {
        return new Allowance(invitationsEnabled, invitationStore.left(user.id()));
    }

    @GET
    @Path("/{id}/invitations")
    public Undelivered undelivered(Long id) {
        return new Undelivered(invitationStore.failed(LiveSession.owned(id, user.id()).id));
    }

    /** More people, after the session was opened. */
    @POST
    @Path("/{id}/invitations")
    public void invite(Long id, @Valid @NotNull Invite request, @Context HttpHeaders headers, @Context UriInfo uri) {
        requireInvitedOnly(id);
        invitationStore.add(id, user.id(), request.emails());
        invitations.send(id, letter(headers, uri));
        rooms.touch(id);
    }

    @POST
    @Path("/{id}/invitations/retry")
    public void retry(Long id, @Context HttpHeaders headers, @Context UriInfo uri) {
        requireInvitedOnly(id);
        invitationStore.retry(id, user.id());
        invitations.send(id, letter(headers, uri));
        rooms.touch(id);
    }

    private void requireInvitedOnly(Long id) {
        requireInvitations();
        LiveSession s = LiveSession.owned(id, user.id());
        if (s.invited == null || s.endedAt != null) {
            throw new ClientErrorException("Only for running sessions with invitations", Status.CONFLICT);
        }
    }

    private void requireInvitations() {
        if (!invitationsEnabled) {
            throw new ClientErrorException("This installation sends no mails", Status.CONFLICT);
        }
    }

    private Invitations.Letter letter(HttpHeaders headers, UriInfo uri) {
        return new Invitations.Letter(Wording.of(headers) == Wording.DE, joinBase(uri), user.name());
    }

    @GET
    @Path("/{id}/results")
    public Report results(Long id) {
        LiveSession s = LiveSession.owned(id, user.id());
        List<Answer> answers = Answer.list("sessionId", id);
        Map<String, List<Answer>> bySlide = answers.stream().collect(Collectors.groupingBy(a -> a.slideId));
        return new Report(s.id, s.title, s.endedAt == null, s.startedAt, s.endedAt,
                answers.stream().map(a -> a.participant).distinct().count(), s.invited,
                s.slides.stream().map(slide -> slideResults(s, slide, bySlide.getOrDefault(slide.id(), List.of()))).toList(),
                store.questions(id).stream().map(q -> new Asked(q.question().text, q.voters().size(), q.question().state)).toList());
    }

    private static SlideResults slideResults(LiveSession s, Slide slide, List<Answer> answers) {
        if (s.endedAt != null) {
            Results results = Results.of(slide, answers);
            return new SlideResults(slide, results, results.people(), null);
        }
        Results results = Results.of(slide, answers, s.step(slide));
        return new SlideResults(slide, s.resultsVisible(slide) ? results : null, results.people(), s.step(slide));
    }

    /** With invited people only after the end: comparing two of these files would tell who voted when, and what else they chose. */
    @GET
    @Path("/{id}/results.csv")
    @Produces("text/csv; charset=utf-8")
    public Response csv(Long id, @RestQuery String lang) {
        LiveSession s = LiveSession.owned(id, user.id());
        if (s.invited != null && s.endedAt == null) {
            throw new ClientErrorException("Only after the session", Status.CONFLICT);
        }
        Map<String, Slide> slides = s.slides.stream().collect(Collectors.toMap(Slide::id, slide -> slide));
        List<Answer> answers = Answer.<Answer> list("sessionId = ?1 order by id", id).stream()
                .filter(a -> slides.containsKey(a.slideId) && s.known(slides.get(a.slideId), a)).toList();
        String csv = CsvExport.write(s, answers, store.questions(id), "de".equals(lang));
        return Response.ok(csv).header("Content-Disposition", "attachment; filename=\"plenarly-" + s.code + ".csv\"").build();
    }

    @POST
    @Path("/{id}/end")
    public void end(Long id) {
        store.end(LiveSession.owned(id, user.id()).id);
        rooms.touch(id);
    }

    @DELETE
    @Path("/{id}")
    public void delete(Long id) {
        store.delete(id, user.id());
        rooms.touch(id);
    }

    /** Phones can't open "localhost", so there they get this machine's LAN address instead. */
    private String joinBase(UriInfo uri) {
        if (publicUrl.isPresent()) {
            return publicUrl.get().replaceAll("/+$", "");
        }
        String name = uri.getBaseUri().getHost();
        boolean local = "localhost".equals(name) || "127.0.0.1".equals(name);
        String host = local ? lanAddress().orElse(name) : name;
        int port = uri.getBaseUri().getPort();
        return uri.getBaseUri().getScheme() + "://" + host + (port > 0 ? ":" + port : "");
    }

    private static Optional<String> lanAddress() {
        try {
            return NetworkInterface.networkInterfaces()
                    .filter(SessionResource::usable)
                    .sorted(Comparator.comparingInt(NetworkInterface::getIndex))
                    .flatMap(NetworkInterface::inetAddresses)
                    .filter(a -> a instanceof Inet4Address && a.isSiteLocalAddress())
                    .map(a -> a.getHostAddress())
                    .findFirst();
        } catch (SocketException e) {
            return Optional.empty();
        }
    }

    private static boolean usable(NetworkInterface n) {
        try {
            return n.isUp() && !n.isLoopback() && !n.isPointToPoint() && !n.isVirtual()
                    && !n.getName().startsWith("bridge") && !n.getName().startsWith("docker");
        } catch (SocketException e) {
            return false;
        }
    }
}
