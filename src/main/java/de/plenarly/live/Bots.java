package de.plenarly.live;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Queue;
import java.util.Random;
import java.util.Set;
import java.util.SplittableRandom;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;

import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import de.plenarly.deck.Slide;
import de.plenarly.live.SessionStore.Refused;
import io.quarkus.arc.profile.IfBuildProfile;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

/**
 * A made-up audience for trying things out. It answers every slide once, after a while, like people do. Votes have to be real,
 * so this doesn't exist in a production build and no setting can turn it on there.
 */
@ApplicationScoped
@IfBuildProfile(anyOf = { "dev", "test" })
class Bots {

    private static final Logger LOG = Logger.getLogger(Bots.class);
    private static final int MAX = 200;
    /** No real participant can have such an id, see {@link Rooms}. */
    private static final String PREFIX = "bot-";

    private static final List<String> WORDS = List.of("Vertrauen", "Zeit", "Klarheit", "Humor", "Respekt", "Offenheit", "Zuhören",
            "Mut", "Ziele", "Kaffee", "Geduld", "Ehrlichkeit", "Neugier", "Teamgeist");
    private static final List<String> TEXTS = List.of("Weniger Besprechungen, dafür mit klarer Tagesordnung.",
            "Entscheidungen früher mitteilen.", "Gerne so weitermachen!", "Mehr Zeit für die Jugendarbeit.",
            "Protokolle bitte innerhalb einer Woche verschicken.", "Die neue Website ist noch nicht für alle verständlich.",
            "Öfter gemeinsam essen gehen.", "Aufgaben auf mehr Schultern verteilen.");
    private static final List<String> QUESTIONS = List.of("Wie geht es nach der Wahl weiter?", "Wann findet das nächste Treffen statt?",
            "Bleibt der Beitrag im nächsten Jahr gleich?", "Wer kümmert sich um das Sommerfest?", "Gibt es das Protokoll auch per E-Mail?");

    @Inject
    SessionStore store;

    @Inject
    Rooms rooms;

    /** The slowest bot takes this long to answer. */
    @ConfigProperty(name = "plenarly.bots.slowest", defaultValue = "8S")
    Duration slowest;

    private final Map<Long, Queue<Bot>> audiences = new ConcurrentHashMap<>();
    private final Random random = new Random();
    private ScheduledExecutorService timer;

    /** {@code answered} has the questions it answered or is about to. */
    private record Bot(String id, Set<String> answered) {
    }

    @PostConstruct
    void start() {
        timer = Executors.newScheduledThreadPool(4, Thread.ofPlatform().name("plenarly-bots-", 0).daemon().factory());
    }

    @PreDestroy
    void stop() {
        timer.shutdownNow();
    }

    List<String> ids(Long session) {
        Queue<Bot> bots = audiences.get(session);
        return bots == null ? List.of() : bots.stream().map(Bot::id).toList();
    }

    void add(Long session, int count) {
        if (store.snapshot(session).session().invited != null) {
            throw new Refused("invited-only");
        }
        Queue<Bot> bots = audiences.computeIfAbsent(session, id -> new ConcurrentLinkedQueue<>());
        for (int i = 0; i < count && bots.size() < MAX; i++) {
            Bot bot = new Bot(PREFIX + UUID.randomUUID().toString().substring(0, 30), ConcurrentHashMap.newKeySet());
            bots.add(bot);
            if (random.nextInt(6) == 0) {
                later(session, () -> talk(session, bot));
            }
        }
    }

    /** With everything they said, also those from before a restart. */
    @Transactional
    void remove(Long session) {
        audiences.remove(session);
        Answer.delete("sessionId = ?1 and participant like ?2", session, PREFIX + "%");
        Question.delete("sessionId = ?1 and participant like ?2", session, PREFIX + "%");
    }

    /** Lets everybody answer who hasn't yet. */
    void react(Long session) {
        Queue<Bot> bots = audiences.get(session);
        SessionStore.Snapshot now = bots == null ? null : store.snapshot(session);
        Slide slide = now == null ? null : now.session().slide();
        if (slide == null || slide.kind() == Slide.Kind.CONTENT || !slide.complete() || now.session().closed(slide)) {
            return;
        }
        // An edited question is a new one
        int step = now.session().step(slide);
        List<Results.Entry> ideas = step == LiveSession.VOTE ? Results.ideas(now.answers()) : null;
        if (ideas != null && ideas.isEmpty()) {
            return;
        }
        String question = slide.id() + ' ' + slide.fingerprint() + ' ' + step;
        for (Bot bot : bots) {
            if (bot.answered.add(question)) {
                long delay = random.nextLong(slowest.toMillis() + 1);
                boolean writes = Rooms.takesText(slide, step);
                if (writes) {
                    later(session, Math.max(0, delay - 1500 - random.nextInt(2500)), () -> {
                        if (bots.contains(bot) && audiences.get(session) == bots) {
                            rooms.typing(session, bot.id, slide.id(), true);
                        }
                    });
                }
                later(session, delay, () -> {
                    try {
                        if (bots.contains(bot) && audiences.get(session) == bots) {
                            store.answer(session, bot.id, ideas == null ? answer(slide) : vote(slide, ideas));
                        }
                    } catch (Refused e) {
                        // Too late. It tries again when the slide comes back.
                        bot.answered.remove(question);
                    } finally {
                        if (writes) {
                            rooms.typing(session, bot.id, slide.id(), false);
                        }
                    }
                });
            }
        }
    }

    private void later(Long session, Runnable what) {
        later(session, random.nextLong(slowest.toMillis() + 1), what);
    }

    private void later(Long session, long delay, Runnable what) {
        timer.schedule(() -> {
            try {
                what.run();
                rooms.touch(session);
            } catch (RuntimeException e) {
                LOG.warnf(e, "A bot in session %d stumbled", session);
            }
        }, delay, TimeUnit.MILLISECONDS);
    }

    private void talk(Long session, Bot bot) {
        String text = pick(QUESTIONS);
        try {
            var asked = store.questions(session).stream().filter(q -> q.question().text.equals(text)).findFirst();
            if (asked.isPresent()) {
                store.vote(session, bot.id, asked.get().question().id, true);
            } else {
                store.ask(session, bot.id, text);
            }
        } catch (Refused e) {
            LOG.debugf("No question from a bot: %s", e.reason);
        }
    }

    private ClientMessage answer(Slide slide) {
        List<Integer> picks = null;
        List<Integer> ratings = null;
        List<Integer> ballot = null;
        String text = null;
        switch (slide.kind()) {
            case CHOICE -> {
                int many = slide.multiple() ? 1 + random.nextInt(Math.min(3, slide.options().size())) : 1;
                picks = IntStream.range(0, many).mapToObj(i -> favourite(slide, all(slide.options().size()))).distinct().toList();
            }
            case SCALE -> ratings = all(slide.options().size()).stream()
                    .map(i -> (int) Math.clamp(Math.round(2 + weight(slide, i) / 6.0 + random.nextGaussian() * .9), 1, Slide.STEPS)).toList();
            case WORDS -> text = pick(WORDS);
            case OPEN, IDEAS -> text = pick(TEXTS);
            case ELECTION -> ballot = ballot(slide);
            case CONTENT -> throw new IllegalArgumentException("Nothing to answer");
        }
        return new ClientMessage("answer", null, null, null, slide.id(), null, null, null, picks, ratings, ballot, text, null, null, slide.fingerprint(), null);
    }

    private ClientMessage vote(Slide slide, List<Results.Entry> ideas) {
        List<Integer> ballot = spend(slide, ideas.size(), new ArrayList<>(all(ideas.size())));
        return new ClientMessage("answer", null, null, null, slide.id(), null, null, null, null, null, ballot, null, null, null, slide.fingerprint(),
                ideas.stream().map(Results.Entry::id).toList());
    }

    /** A valid ballot for an election. */
    private List<Integer> ballot(Slide slide) {
        List<Integer> open = new ArrayList<>(all(slide.choices().size()));
        if (!slide.mixed()) {
            int start = 0;
            int liked = favourite(slide, open);
            for (Slide.Group list : slide.lists()) {
                int from = start;
                int to = start += list.candidates().size();
                if (liked >= from && liked < to) {
                    open.removeIf(i -> i < from || i >= to);
                }
            }
        }
        return spend(slide, slide.choices().size(), open);
    }

    /** A few abstain, and some don't use all their votes. */
    private List<Integer> spend(Slide slide, int size, List<Integer> open) {
        int[] votes = new int[size];
        int left = random.nextInt(20) == 0 ? 0 : random.nextInt(4) == 0 ? 1 + random.nextInt(slide.votes()) : slide.votes();
        while (left-- > 0 && !open.isEmpty()) {
            Integer choice = favourite(slide, open);
            if (++votes[choice] == slide.perCandidate()) {
                open.remove(choice);
            }
        }
        return IntStream.of(votes).boxed().toList();
    }

    /** Some are more popular than others, always the same ones, so that results look like results. */
    private int favourite(Slide slide, List<Integer> among) {
        int at = random.nextInt(among.stream().mapToInt(i -> weight(slide, i)).sum());
        for (int i : among) {
            at -= weight(slide, i);
            if (at < 0) {
                return i;
            }
        }
        throw new IllegalStateException();
    }

    /** 1, 4, 9 or 16. */
    private static int weight(Slide slide, int item) {
        int liking = new SplittableRandom((slide.id() + slide.title() + item).hashCode()).nextInt(1, 5);
        return liking * liking;
    }

    private static List<Integer> all(int size) {
        return IntStream.range(0, size).boxed().toList();
    }

    private String pick(List<String> from) {
        return from.get(random.nextInt(from.size()));
    }
}
