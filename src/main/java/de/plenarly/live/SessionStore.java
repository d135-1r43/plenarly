package de.plenarly.live;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import de.plenarly.deck.Images;
import de.plenarly.deck.Slide;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.transaction.Transactional;

/** Reads and changes sessions in the database. {@link Rooms} tells the connected screens and phones afterwards. */
@ApplicationScoped
public class SessionStore {

    static final int WORDS_EACH = 3;
    static final int TEXTS_EACH = 5;
    static final int QUESTIONS_EACH = 10;
    static final int WORD_LENGTH = 40;
    static final int TEXT_LENGTH = 250;
    static final int QUESTION_LENGTH = 300;

    @Inject
    EntityManager em;

    @Inject
    Images images;

    @Inject
    InvitationStore invitations;

    private final SecureRandom random = new SecureRandom();

    /** What a participant may not do right now; the reason is shown on their phone. */
    static class Refused extends RuntimeException {
        final String reason;

        Refused(String reason) {
            super(reason);
            this.reason = reason;
        }
    }

    /** A slide that was on the screen or has answers, and how many people gave one. */
    public record Past(String slide, String title, long people) {
    }

    record Asked(Question question, Set<String> voters) {
    }

    /** Everything the screens show at one moment. {@code answers} are those to the current slide, {@code mails} may be null. */
    record Snapshot(LiveSession session, List<Answer> answers, List<Asked> questions, InvitationStore.Mails mails) {
    }

    /** {@code emails}: the only people who can take part, or null for everybody who knows the code. */
    @Transactional
    public LiveSession open(String owner, Long deck, String title, List<Slide> slides, List<String> emails) {
        LiveSession s = new LiveSession();
        s.owner = owner;
        s.deckId = deck;
        s.title = title;
        s.slides = slides;
        s.slideIndex = LiveSession.LOBBY;
        s.revealed = "";
        s.qaOpen = true;
        s.invited = emails == null ? null : 0;
        s.startedAt = Instant.now();
        byte[] key = new byte[24];
        random.nextBytes(key);
        s.presenterKey = HexFormat.of().formatHex(key);
        do {
            s.code = String.valueOf(100_000 + random.nextInt(900_000));
        } while (LiveSession.running(s.code) != null);
        s.persistAndFlush();
        if (emails != null) {
            invitations.add(s.id, owner, emails);
        }
        return s;
    }

    @Transactional
    public LiveSession running(String code) {
        return LiveSession.running(code);
    }

    /** Null when the session is over or deleted. */
    @Transactional
    Snapshot snapshot(Long id) {
        LiveSession s = LiveSession.findById(id);
        if (s == null || s.endedAt != null) {
            return null;
        }
        Slide slide = s.slide();
        List<Answer> answers = slide == null ? List.of() : Answer.list("sessionId = ?1 and slideId = ?2", id, slide.id());
        return new Snapshot(s, answers, questions(id), s.invited == null ? null : invitations.mails(id));
    }

    @Transactional
    List<Asked> questions(Long id) {
        Map<Long, Set<String>> voters = new HashMap<>();
        @SuppressWarnings("unchecked")
        List<Object[]> votes = em.createNativeQuery("""
                select v.question_id, v.participant from question_vote v join question q on q.id = v.question_id
                where q.session_id = :session""").setParameter("session", id).getResultList();
        votes.forEach(v -> voters.computeIfAbsent(((Number) v[0]).longValue(), k -> new HashSet<>()).add((String) v[1]));
        return Question.<Question> list("sessionId = ?1 order by id", id).stream()
                .map(q -> new Asked(q, voters.getOrDefault(q.id, Set.of())))
                .sorted(Comparator.comparing((Asked a) -> a.question().state)
                        .thenComparing(a -> -a.voters().size()))
                .toList();
    }

    // --- The presenter ---

    @Transactional
    void go(Long id, int index) {
        LiveSession s = locked(id);
        s.slideIndex = Math.clamp(index, LiveSession.LOBBY, s.slides.size() - 1);
        s.show();
    }

    @Transactional
    void reveal(Long id, boolean on) {
        LiveSession s = locked(id);
        if (s.slide() != null) {
            s.reveal(s.slide(), on);
        }
    }

    @Transactional
    List<Past> past(Long id) {
        return past(live(id));
    }

    /**
     * Replaces the slides while people are looking at them. The screen stays on the same slide, wherever it is now. Slides from the
     * past only change if they are in {@code discard}, and then their answers go. Otherwise nothing happens, and those that stand in
     * the way are returned.
     */
    @Transactional
    List<Past> edit(Long id, String title, List<Slide> slides, Set<String> discard) {
        LiveSession s = locked(id);
        List<Slide> changed = s.slides.stream().filter(old -> !slides.contains(old)).toList();
        Set<String> ids = changed.stream().map(Slide::id).collect(Collectors.toSet());
        List<Past> refused = past(s).stream().filter(p -> ids.contains(p.slide()) && !discard.contains(p.slide())).toList();
        if (!refused.isEmpty()) {
            return refused;
        }
        for (Slide old : changed) {
            Answer.delete("sessionId = ?1 and slideId = ?2", id, old.id());
            s.forget(old);
        }
        Slide current = s.slide();
        int now = current == null ? -1 : slides.stream().map(Slide::id).toList().indexOf(current.id());
        s.slideIndex = now >= 0 ? now : Math.min(s.slideIndex, slides.size() - 1);
        s.title = title;
        s.slides = slides;
        s.show();
        s.persistAndFlush();
        images.deleteUnused(s.owner);
        return List.of();
    }

    private static List<Past> past(LiveSession s) {
        Map<String, Set<String>> people = Answer.<Answer> list("sessionId", s.id).stream()
                .collect(Collectors.groupingBy(a -> a.slideId, Collectors.mapping(a -> a.participant, Collectors.toSet())));
        Set<String> shown = LiveSession.ids(s.shown);
        return s.slides.stream().filter(slide -> slide == s.slide() || shown.contains(slide.id()) || people.containsKey(slide.id()))
                .map(slide -> new Past(slide.id(), slide.title(), people.getOrDefault(slide.id(), Set.of()).size())).toList();
    }

    @Transactional
    void openQuestions(Long id, boolean on) {
        locked(id).qaOpen = on;
    }

    @Transactional
    void mark(Long id, Long question, Question.State state) {
        live(id);
        Question.update("state = ?1 where id = ?2 and sessionId = ?3", state, question, id);
    }

    @Transactional
    void hideText(Long id, Long answer) {
        live(id);
        Answer.update("hidden = true where id = ?1 and sessionId = ?2", answer, id);
    }

    @Transactional
    void hideWord(Long id, String slide, String word) {
        live(id);
        // Compared here rather than in SQL, so that upper and lower case mean the same as in the word cloud
        Answer.<Answer> list("sessionId = ?1 and slideId = ?2", id, slide).stream()
                .filter(a -> a.text != null && a.text.toLowerCase(Locale.ROOT).equals(word.toLowerCase(Locale.ROOT)))
                .forEach(a -> a.hidden = true);
    }

    @Transactional
    public void end(Long id) {
        LiveSession s = LiveSession.findById(id, LockModeType.PESSIMISTIC_WRITE);
        if (s != null && s.endedAt == null) {
            s.endedAt = Instant.now();
            invitations.forget(id);
        }
    }

    /** Sessions somebody forgot to end. Returns their ids. */
    @Transactional
    List<Long> endForgotten() {
        List<LiveSession> old = LiveSession.list("endedAt is null and startedAt < ?1", Instant.now().minus(7, ChronoUnit.DAYS));
        old.forEach(s -> {
            s.endedAt = Instant.now();
            invitations.forget(s.id);
        });
        return old.stream().map(s -> s.id).toList();
    }

    /** Answers, questions and votes go with it. */
    @Transactional
    public void delete(Long id, String owner) {
        LiveSession.owned(id, owner).delete();
        images.deleteUnused(owner);
    }

    // --- The audience ---

    @Transactional
    void answer(Long id, String participant, ClientMessage m) {
        // The slides can't be edited between checking this answer and storing it
        LiveSession s = running(LiveSession.findById(id, LockModeType.PESSIMISTIC_READ));
        Slide slide = s.slide();
        if (slide == null || !slide.id().equals(m.slide())) {
            throw new Refused("moved-on");
        }
        // Otherwise a vote could end up with whoever now stands in that place of the list. Only pages from before an update lack it.
        if (m.asked() != null && m.asked() != slide.fingerprint()) {
            throw new Refused("changed");
        }
        // One at a time per person: two devices with the same link could otherwise each leave an answer
        em.createNativeQuery("select cast(pg_advisory_xact_lock(hashtextextended(:who, 0)) as text)")
                .setParameter("who", id + participant).getSingleResult();
        switch (slide.kind()) {
            case CONTENT -> throw new Refused("bad-message");
            case CHOICE -> {
                List<Integer> picks = m.picks() == null ? List.of() : m.picks().stream().filter(Objects::nonNull).distinct().toList();
                require(!picks.isEmpty() && (slide.multiple() || picks.size() == 1)
                        && picks.stream().allMatch(p -> p >= 0 && p < slide.options().size()));
                forget(id, slide, participant);
                picks.forEach(p -> add(id, slide, participant, p, null, null));
            }
            case SCALE -> {
                List<Integer> ratings = m.ratings() == null ? List.of() : m.ratings();
                require(ratings.size() == slide.options().size() && ratings.stream().anyMatch(Objects::nonNull)
                        && ratings.stream().allMatch(r -> r == null || r >= 1 && r <= Slide.STEPS));
                forget(id, slide, participant);
                for (int i = 0; i < ratings.size(); i++) {
                    if (ratings.get(i) != null) {
                        add(id, slide, participant, i, ratings.get(i), null);
                    }
                }
            }
            case ELECTION -> {
                if (s.closed(slide)) {
                    throw new Refused("closed");
                }
                require(slide.allows(m.ballot()));
                forget(id, slide, participant);
                for (int i = 0; i < m.ballot().size(); i++) {
                    if (m.ballot().get(i) > 0) {
                        add(id, slide, participant, i, m.ballot().get(i), null);
                    }
                }
                if (m.ballot().stream().allMatch(v -> v == 0)) {
                    add(id, slide, participant, null, 0, null);
                }
            }
            case WORDS -> write(id, slide, participant, clean(m.text(), WORD_LENGTH), WORDS_EACH);
            case OPEN -> write(id, slide, participant, clean(m.text(), TEXT_LENGTH), TEXTS_EACH);
        }
    }

    @Transactional
    void ask(Long id, String participant, String text) {
        if (!live(id).qaOpen) {
            throw new Refused("questions-closed");
        }
        String clean = clean(text, QUESTION_LENGTH);
        if (Question.count("sessionId = ?1 and participant = ?2", id, participant) >= QUESTIONS_EACH) {
            throw new Refused("limit");
        }
        Question q = new Question();
        q.sessionId = id;
        q.participant = participant;
        q.text = clean;
        q.state = Question.State.OPEN;
        q.createdAt = Instant.now();
        q.persist();
    }

    @Transactional
    void vote(Long id, String participant, Long question, boolean on) {
        live(id);
        String sql = on ? """
                insert into question_vote (question_id, participant)
                select q.id, :participant from question q where q.id = :question and q.session_id = :session and q.state = 'OPEN'
                on conflict do nothing""" : """
                delete from question_vote v using question q
                where v.question_id = q.id and q.id = :question and q.session_id = :session and v.participant = :participant""";
        em.createNativeQuery(sql).setParameter("participant", participant).setParameter("question", question)
                .setParameter("session", id).executeUpdate();
    }

    private static LiveSession live(Long id) {
        return running(LiveSession.<LiveSession> findById(id));
    }

    /** For changing the session: Hibernate writes the whole row, which must not bring back slides from before an edit. */
    private static LiveSession locked(Long id) {
        return running(LiveSession.<LiveSession> findById(id, LockModeType.PESSIMISTIC_WRITE));
    }

    private static LiveSession running(LiveSession s) {
        if (s == null || s.endedAt != null) {
            throw new Refused("over");
        }
        return s;
    }

    private static void require(boolean valid) {
        if (!valid) {
            throw new Refused("bad-message");
        }
    }

    private static String clean(String text, int max) {
        String clean = text == null ? "" : text.replaceAll("[\\s\\p{Cntrl}]+", " ").strip();
        require(!clean.isEmpty() && clean.length() <= max);
        return clean;
    }

    private static void forget(Long id, Slide slide, String participant) {
        Answer.delete("sessionId = ?1 and slideId = ?2 and participant = ?3", id, slide.id(), participant);
    }

    private static void write(Long id, Slide slide, String participant, String text, int max) {
        List<Answer> mine = Answer.list("sessionId = ?1 and slideId = ?2 and participant = ?3", id, slide.id(), participant);
        if (mine.size() >= max) {
            throw new Refused("limit");
        }
        if (mine.stream().noneMatch(a -> a.text.equalsIgnoreCase(text))) {
            add(id, slide, participant, null, null, text);
        }
    }

    private static void add(Long id, Slide slide, String participant, Integer item, Integer amount, String text) {
        Answer a = new Answer();
        a.sessionId = id;
        a.slideId = slide.id();
        a.participant = participant;
        a.item = item;
        a.amount = amount;
        a.text = text;
        a.createdAt = Instant.now();
        a.persist();
    }
}
