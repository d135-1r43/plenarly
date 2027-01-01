package de.plenarly.live;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import de.plenarly.deck.Slide;
import de.plenarly.live.SessionStore.Asked;
import de.plenarly.live.SessionStore.Refused;
import de.plenarly.live.SessionStore.Snapshot;
import io.quarkus.websockets.next.WebSocketConnection;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Instance;
import jakarta.inject.Inject;
import tools.jackson.databind.json.JsonMapper;

/**
 * Who is connected to which session. Nothing in here is worth keeping: after a restart browsers reconnect and get everything
 * from the database again. Connections are only known to this process, so the app runs as a single instance.
 */
@ApplicationScoped
public class Rooms {

    private static final Logger LOG = Logger.getLogger(Rooms.class);
    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static final Pattern PARTICIPANT = Pattern.compile("[0-9a-f-]{36}");
    /** Changes within this time reach the screens together, however many people answer at once. */
    private static final int BUNDLE_MS = 150;
    /** Browsers repeat that somebody is typing more often than this. Whoever goes silent, because their phone sleeps, stops counting. */
    private static final int TYPING_SECONDS = 12;
    private static final int RETRY_MS = 2000;
    private static final int MAX_MESSAGES = 60;
    /** Those with the most votes. People also see all of their own. */
    private static final int QUESTIONS_SHOWN = 100;
    private static final long WINDOW_NANOS = TimeUnit.SECONDS.toNanos(10);

    @Inject
    SessionStore store;

    @Inject
    InvitationStore invitations;

    @Inject
    Guesses guesses;

    /** How many browsers can take part in one session at the same time. */
    @ConfigProperty(name = "plenarly.max-people", defaultValue = "5000")
    int maxPeople;

    /** Only there in development and tests. */
    @Inject
    Instance<Bots> bots;

    private final Map<String, Client> clients = new ConcurrentHashMap<>();
    private final Map<Long, Room> rooms = new ConcurrentHashMap<>();
    private ScheduledExecutorService timer;

    private static class Room {
        final Map<String, Client> clients = new ConcurrentHashMap<>();
        final AtomicBoolean dirty = new AtomicBoolean();
        /** By participant. */
        final Map<String, Typing> typing = new ConcurrentHashMap<>();
    }

    /** Somebody is writing an answer to this slide. What they write stays on their phone until they send it. */
    private record Typing(String slide, long since) {
    }

    private static class Client {
        final WebSocketConnection connection;
        final Long session;
        /** Null for the presenter. */
        final String participant;
        String lastSent;

        Client(WebSocketConnection connection, Long session, String participant) {
            this.connection = connection;
            this.session = session;
            this.participant = participant;
        }
    }

    /** Slows down scripts; people never get near the limit. */
    static class Pace {
        private long since = System.nanoTime();
        private int messages;

        synchronized boolean tooFast() {
            long now = System.nanoTime();
            if (now - since > WINDOW_NANOS) {
                since = now;
                messages = 0;
            }
            return ++messages > MAX_MESSAGES;
        }
    }

    record Problem(String t, String reason) {
    }

    record Ended(String t) {
    }

    record Asking(Long id, String text, int votes, boolean answered, boolean voted, boolean mine) {
    }

    /** What this participant has already answered to the current slide. {@code ballot} is null before voting. */
    record Mine(List<Integer> picks, List<Integer> ratings, List<String> texts, List<Integer> ballot) {
    }

    /**
     * {@code results} are missing while they are hidden, so they can't show up on the big screen by accident. {@code answered} counts
     * people out of {@code of}: all who are invited, or else all who are here or have answered this slide before they left.
     * {@code typing} counts those who are writing an answer right now.
     */
    record PresenterView(String t, String title, String code, int index, int total, Slide slide, int step, boolean revealed, long answered, int of, int typing,
            Results results, int people, Integer invited, InvitationStore.Mails mails, boolean qaOpen, List<Asking> questions) {
    }

    /** The turnout, for a session with invited people only: everybody can check the numbers. */
    record Turnout(int invited, int people, long answered) {
    }

    /** {@code ideas} are there to vote on; null before that. */
    record AudienceView(String t, String title, int index, int total, Slide slide, int step, List<Results.Entry> ideas, Integer asked, boolean closed, Mine mine, Turnout turnout, boolean qaOpen,
            List<Asking> questions) {
    }

    @PostConstruct
    void start() {
        timer = Executors.newScheduledThreadPool(4, Thread.ofPlatform().name("plenarly-rooms-", 0).daemon().factory());
        timer.scheduleWithFixedDelay(this::endForgotten, 1, 60, TimeUnit.MINUTES);
    }

    @PreDestroy
    void stop() {
        timer.shutdownNow();
    }

    void message(WebSocketConnection connection, String code, ClientMessage m) {
        if (m.t() == null) {
            throw new Refused("bad-message");
        }
        switch (m.t()) {
            case "present", "join" -> enter(connection, code, m);
            default -> {
                Client client = clients.get(connection.id());
                if (client == null) {
                    throw new Refused("bad-message");
                }
                if (client.participant != null && "typing".equals(m.t())) {
                    typing(client.session, client.participant, need(m.slide()), need(m.on()));
                    return;
                }
                if (client.participant == null) {
                    steer(client.session, m);
                } else {
                    takePart(client.session, client.participant, m);
                }
                touch(client.session);
            }
        }
    }

    private void enter(WebSocketConnection connection, String code, ClientMessage m) {
        // One person per connection, or a single one could act as a whole audience
        if (clients.containsKey(connection.id())) {
            throw new Refused("bad-message");
        }
        String ip = connection.userData().get(Origin.IP);
        if (guesses.tooMany(ip)) {
            throw new Refused("wrong-codes");
        }
        LiveSession session = store.running(code);
        if (session == null) {
            guesses.wrong(ip);
            throw new Refused("no-session");
        }
        boolean presenter = "present".equals(m.t());
        if (presenter && !same(session.presenterKey, m.key())) {
            throw new Refused("not-presenter");
        }
        Room full = rooms.get(session.id);
        if (!presenter && full != null && full.clients.size() >= maxPeople) {
            throw new Refused("full");
        }
        Client client = new Client(connection, session.id, presenter ? null : participant(session, m));
        clients.put(connection.id(), client);
        rooms.compute(session.id, (id, room) -> {
            Room r = room == null ? new Room() : room;
            r.clients.put(connection.id(), client);
            return r;
        });
        if (connection.isClosed()) {
            left(connection);
        }
        touch(session.id);
    }

    private String participant(LiveSession session, ClientMessage m) {
        if (session.invited != null) {
            Ticket ticket = new Ticket(m.ticket());
            if (m.ticket() == null || !invitations.admits(session.id, ticket)) {
                throw new Refused("invited-only");
            }
            return ticket.participant();
        }
        if (m.participant() == null || !PARTICIPANT.matcher(m.participant()).matches()) {
            throw new Refused("bad-message");
        }
        return m.participant();
    }

    private static boolean same(String key, String guess) {
        return guess != null && MessageDigest.isEqual(key.getBytes(StandardCharsets.UTF_8), guess.getBytes(StandardCharsets.UTF_8));
    }

    private void steer(Long session, ClientMessage m) {
        switch (m.t()) {
            case "go" -> store.go(session, need(m.index()));
            case "next" -> store.next(session);
            case "step" -> store.step(session, need(m.slide()), need(m.index()));
            case "reveal" -> store.reveal(session, need(m.on()));
            case "qa" -> store.openQuestions(session, need(m.on()));
            case "mark" -> store.mark(session, need(m.id()), need(m.state()));
            case "hide-text" -> store.hideText(session, need(m.id()));
            case "hide-word" -> store.hideWord(session, need(m.slide()), need(m.text()));
            case "end" -> store.end(session);
            case "bots" -> {
                if (!bots.isResolvable()) {
                    throw new Refused("bad-message");
                }
                if (need(m.count()) > 0) {
                    bots.get().add(session, m.count());
                } else {
                    bots.get().remove(session);
                }
            }
            default -> throw new Refused("bad-message");
        }
        if (bots.isResolvable()) {
            bots.get().react(session);
        }
    }

    private void takePart(Long session, String participant, ClientMessage m) {
        switch (m.t()) {
            case "answer" -> {
                store.answer(session, participant, m);
                typing(session, participant, m.slide(), false);
            }
            case "ask" -> store.ask(session, participant, m.text());
            case "vote" -> store.vote(session, participant, need(m.id()), need(m.on()));
            default -> throw new Refused("bad-message");
        }
    }

    private static <T> T need(T value) {
        if (value == null) {
            throw new Refused("bad-message");
        }
        return value;
    }

    void left(WebSocketConnection connection) {
        Client client = clients.remove(connection.id());
        if (client != null) {
            rooms.computeIfPresent(client.session, (id, room) -> {
                room.clients.remove(connection.id());
                if (client.participant != null) {
                    room.typing.remove(client.participant);
                }
                return room.clients.isEmpty() ? null : room;
            });
            touch(client.session);
        }
    }

    void typing(Long session, String participant, String slide, boolean on) {
        Room room = rooms.get(session);
        if (room == null) {
            return;
        }
        if (!on) {
            if (room.typing.remove(participant) != null) {
                touch(session);
            }
            return;
        }
        Typing now = new Typing(slide, System.nanoTime());
        Typing before = room.typing.put(participant, now);
        if (before == null || !before.slide.equals(slide)) {
            touch(session);
        }
        timer.schedule(() -> {
            // Unless they have typed on
            if (room.typing.remove(participant, now)) {
                touch(session);
            }
        }, TYPING_SECONDS, TimeUnit.SECONDS);
    }

    /** Whether people write something at this point. */
    static boolean takesText(Slide slide, int step) {
        return slide.complete() && switch (slide.kind()) {
            case WORDS, OPEN -> true;
            case IDEAS -> step == LiveSession.COLLECT;
            default -> false;
        };
    }

    /** Something about this session changed: everybody connected gets the news shortly. */
    public void touch(Long session) {
        Room room = rooms.get(session);
        if (room != null && room.dirty.compareAndSet(false, true)) {
            timer.schedule(() -> refresh(session, room), BUNDLE_MS, TimeUnit.MILLISECONDS);
        }
    }

    /** The slides are different now. */
    void edited(Long session) {
        if (bots.isResolvable()) {
            bots.get().react(session);
        }
        touch(session);
    }

    private void endForgotten() {
        try {
            guesses.forget();
            store.endForgotten().forEach(this::touch);
        } catch (RuntimeException e) {
            LOG.error("Could not end forgotten sessions", e);
        }
    }

    /** What is the same for everybody in the room, or found faster when it is prepared once: this runs for every phone. */
    private record Shared(Map<String, List<Answer>> answers, List<Results.Entry> ideas, List<Asked> questions, Turnout turnout) {
        static Shared of(Snapshot now, Turnout turnout) {
            LiveSession s = now.session();
            Slide slide = s.slide();
            return new Shared(now.answers().stream().collect(Collectors.groupingBy(a -> a.participant)),
                    slide == null || s.step(slide) == LiveSession.COLLECT ? null : Results.ideas(now.answers()), visible(now), turnout);
        }
    }

    private void refresh(Long session, Room room) {
        synchronized (room) {
            // First, so that a change during the refresh starts another one
            room.dirty.set(false);
            try {
                Snapshot now = store.snapshot(session);
                List<Client> all = new ArrayList<>(room.clients.values());
                if (now == null) {
                    all.forEach(c -> send(c, new Ended("ended")));
                    return;
                }
                Set<String> here = all.stream().filter(c -> c.participant != null).map(c -> c.participant).collect(Collectors.toSet());
                if (bots.isResolvable()) {
                    here.addAll(bots.get().ids(session));
                }
                int people = here.size();
                PresenterView presenter = presenterView(now, here, room.typing.values());
                Turnout turnout = presenter.invited() == null ? null : new Turnout(presenter.invited(), people, presenter.answered());
                Shared shared = Shared.of(now, turnout);
                for (Client c : all) {
                    send(c, c.participant == null ? presenter : audienceView(now, c.participant, shared));
                }
            } catch (RuntimeException e) {
                LOG.errorf(e, "Could not refresh session %d", session);
                // Or the screens would show the old state until the next change
                timer.schedule(() -> touch(session), RETRY_MS, TimeUnit.MILLISECONDS);
            }
        }
    }

    private static PresenterView presenterView(Snapshot now, Set<String> here, Collection<Typing> typing) {
        LiveSession s = now.session();
        Slide slide = s.slide();
        boolean visible = slide != null && s.resultsVisible(slide);
        Results results = slide == null ? null : Results.of(slide, now.answers(), s.step(slide));
        Set<String> able = new HashSet<>(here);
        now.answers().forEach(a -> able.add(a.participant));
        int writing = slide == null || !takesText(slide, s.step(slide)) ? 0 : (int) typing.stream().filter(t -> t.slide.equals(slide.id())).count();
        return new PresenterView("presenter", s.title, s.code, s.slideIndex, s.slides.size(), slide, slide == null ? 0 : s.step(slide), visible,
                results == null ? 0 : results.people(), s.invited == null ? able.size() : s.invited, writing,
                visible ? results : null, here.size(), s.invited, now.mails(), s.qaOpen, questions(visible(now), null));
    }

    private static AudienceView audienceView(Snapshot now, String participant, Shared shared) {
        LiveSession s = now.session();
        Slide slide = s.slide();
        int step = slide == null ? LiveSession.COLLECT : s.step(slide);
        return new AudienceView("audience", s.title, s.slideIndex, s.slides.size(), slide, step, shared.ideas(),
                slide == null ? null : slide.fingerprint(), slide != null && s.closed(slide), slide == null ? null : mine(slide, shared.answers().getOrDefault(participant, List.of()), shared.ideas()),
                shared.turnout(), s.qaOpen, questions(shared.questions(), participant));
    }

    private static Mine mine(Slide slide, List<Answer> own, List<Results.Entry> ideas) {
        List<Integer> ratings = new ArrayList<>();
        if (slide.kind() == Slide.Kind.SCALE) {
            for (int i = 0; i < slide.options().size(); i++) {
                int item = i;
                ratings.add(own.stream().filter(a -> a.item == item).map(a -> a.amount).findFirst().orElse(null));
            }
        }
        return new Mine(slide.kind() == Slide.Kind.CHOICE ? own.stream().map(a -> a.item).sorted().toList() : List.of(), ratings,
                own.stream().filter(a -> a.text != null).map(a -> a.text).toList(), ideas == null ? ballot(slide, own) : ballot(ideas, own));
    }

    private static List<Integer> ballot(Slide slide, List<Answer> own) {
        if (slide.kind() != Slide.Kind.ELECTION || own.isEmpty()) {
            return null;
        }
        Integer[] votes = new Integer[slide.choices().size()];
        Arrays.fill(votes, 0);
        own.stream().filter(a -> a.item != null).forEach(a -> votes[a.item] = a.amount);
        return List.of(votes);
    }

    /** Null before voting. */
    private static List<Integer> ballot(List<Results.Entry> ideas, List<Answer> own) {
        List<Answer> votes = own.stream().filter(a -> a.text == null).toList();
        return votes.isEmpty() ? null : ideas.stream()
                .map(i -> votes.stream().filter(a -> i.id().equals(a.idea)).map(a -> a.amount).findFirst().orElse(0)).toList();
    }

    private static List<Asked> visible(Snapshot now) {
        return now.questions().stream().filter(a -> a.question().state != Question.State.HIDDEN).toList();
    }

    private static List<Asking> questions(List<Asked> visible, String participant) {
        return IntStream.range(0, visible.size())
                .filter(i -> i < QUESTIONS_SHOWN || visible.get(i).question().participant.equals(participant)).mapToObj(visible::get)
                .map(a -> new Asking(a.question().id, a.question().text, a.voters().size(), a.question().state == Question.State.ANSWERED,
                        participant != null && a.voters().contains(participant), a.question().participant.equals(participant)))
                .toList();
    }

    /** Only called while holding the room, which keeps messages in order. */
    private static void send(Client client, Object message) {
        String json = MAPPER.writeValueAsString(message);
        if (!json.equals(client.lastSent)) {
            client.lastSent = json;
            send(client.connection, json);
        }
    }

    static void refuse(WebSocketConnection connection, String reason) {
        send(connection, MAPPER.writeValueAsString(new Problem("problem", reason)));
    }

    private static void send(WebSocketConnection connection, String json) {
        if (connection.isOpen()) {
            connection.sendText(json).subscribe().with(ok -> {
            }, e -> LOG.debugf("Could not reach %s: %s", connection.id(), e.getMessage()));
        }
    }
}
