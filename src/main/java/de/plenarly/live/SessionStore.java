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
    /** Open ones in a session. The presenter makes room by answering or hiding some. */
    static final int QUESTIONS_OPEN = 300;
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

    /**
     * A complete slide that was on the screen or has answers, and how many people gave one. Incomplete ones are still being written. {@code votable}: its answers would survive adding,
     * changing or removing the vote on them.
     */
    public record Past(String slide, String title, long people, boolean votable) {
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

    /** On to what comes next: first through the steps of the slide. */
    @Transactional
    void next(Long id) {
        LiveSession s = locked(id);
        Slide slide = s.slide();
        if (slide != null && slide.complete() && slide.kind() == Slide.Kind.IDEAS && s.step(slide) != LiveSession.RANKING) {
            s.step(slide, s.step(slide) + 1);
        } else if (s.slideIndex < s.slides.size() - 1) {
            s.slideIndex++;
            s.show();
        }
    }

    /** Also backwards, for collecting more ideas or opening the vote again. */
    @Transactional
    void step(Long id, String slide, int step) {
        LiveSession s = locked(id);
        Slide current = s.slide();
        require(step >= LiveSession.COLLECT && step <= LiveSession.RANKING);
        if (current != null && current.id().equals(slide) && current.complete() && current.kind() == Slide.Kind.IDEAS) {
            s.step(current, step);
        }
    }

    @Transactional
    void reveal(Long id, boolean on) {
        LiveSession s = locked(id);
        if (s.slide() != null && s.slide().complete()) {
            s.reveal(s.slide(), on);
        }
    }

    @Transactional
    List<Past> past(Long id) {
        return past(live(id));
    }

    /**
     * Replaces the slides while people are looking at them. The screen stays on the same slide, wherever it is now. An open question can
     * always get a vote on its answers, or lose it while nobody has voted. Apart from that slides from the past only change if they are in {@code discard}, and then their answers go. Otherwise nothing happens, and those that stand in
     * the way are returned.
     */
    @Transactional
    List<Past> edit(Long id, String title, List<Slide> slides, Set<String> discard) {
        LiveSession s = locked(id);
        List<Past> past = past(s);
        Set<String> votable = past.stream().filter(Past::votable).map(Past::slide).collect(Collectors.toSet());
        List<Slide> changed = s.slides.stream().filter(old -> !slides.contains(old))
                .filter(old -> !votable.contains(old.id()) || slides.stream().noneMatch(old::asksTheSame)).toList();
        Set<String> ids = changed.stream().map(Slide::id).collect(Collectors.toSet());
        List<Past> refused = past.stream().filter(p -> ids.contains(p.slide()) && !discard.contains(p.slide())).toList();
        if (!refused.isEmpty()) {
            return refused;
        }
        for (Slide old : changed) {
            Answer.delete("sessionId = ?1 and slideId = ?2", id, old.id());
            s.forget(old);
        }
        // Without a vote for a while, it starts from the beginning
        s.slides.stream().filter(old -> slides.stream().anyMatch(n -> n.id().equals(old.id()) && n.kind() != old.kind()))
                .forEach(old -> s.step(old, LiveSession.COLLECT));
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

    /** How many people answered a slide, and how many of the answers are votes rather than texts. */
    private record Count(String slide, long people, long votes) {
    }

    /** Open editors ask for this every few seconds, so the database counts. */
    private List<Past> past(LiveSession s) {
        Map<String, Count> counts = em.createQuery("""
                select a.slideId, count(distinct a.participant), sum(case when a.text is null then 1 else 0 end)
                from Answer a where a.sessionId = :session group by a.slideId""", Object[].class).setParameter("session", s.id).getResultStream()
                .map(c -> new Count((String) c[0], ((Number) c[1]).longValue(), ((Number) c[2]).longValue()))
                .collect(Collectors.toMap(Count::slide, c -> c));
        Count none = new Count(null, 0, 0);
        Set<String> shown = LiveSession.ids(s.shown);
        return s.slides.stream().filter(Slide::complete).filter(slide -> slide == s.slide() || shown.contains(slide.id()) || counts.containsKey(slide.id()))
                .map(slide -> {
                    Count c = counts.getOrDefault(slide.id(), none);
                    return new Past(slide.id(), slide.title(), c.people(), slide.open() && c.votes() == 0);
                }).toList();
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
        LiveSession s = live(id);
        Answer a = Answer.find("id = ?1 and sessionId = ?2 and text is not null", answer, id).firstResult();
        if (a == null) {
            return;
        }
        a.hidden = true;
        // Ideas that several people had are shown once, so they go together
        if (s.slides.stream().anyMatch(slide -> slide.id().equals(a.slideId) && slide.kind() == Slide.Kind.IDEAS)) {
            hideWord(id, a.slideId, a.text);
        }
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
        // Otherwise a vote could end up with whoever now stands in that place of the list
        require(m.asked() != null);
        if (m.asked() != slide.fingerprint()) {
            throw new Refused("changed");
        }
        require(slide.complete());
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
            case IDEAS -> {
                if ((m.ballot() == null) != (s.step(slide) == LiveSession.COLLECT)) {
                    throw new Refused(s.closed(slide) ? "closed" : "moved-on");
                }
                if (m.ballot() == null) {
                    write(id, slide, participant, clean(m.text(), TEXT_LENGTH), TEXTS_EACH);
                } else if (s.closed(slide)) {
                    throw new Refused("closed");
                } else {
                    vote(id, slide, participant, m);
                }
            }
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
        if (Question.count("sessionId = ?1 and state = ?2", id, Question.State.OPEN) >= QUESTIONS_OPEN) {
            throw new Refused("many-questions");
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

    private static void vote(Long id, Slide slide, String participant, ClientMessage m) {
        Set<Long> ideas = Results.ideas(Answer.list("sessionId = ?1 and slideId = ?2", id, slide.id())).stream().map(Results.Entry::id)
                .collect(Collectors.toSet());
        require(m.ideas() != null && m.ideas().stream().distinct().count() == m.ideas().size() && slide.allows(m.ballot(), m.ideas().size()));
        if (!ideas.containsAll(m.ideas())) {
            throw new Refused("changed");
        }
        Answer.delete("sessionId = ?1 and slideId = ?2 and participant = ?3 and text is null", id, slide.id(), participant);
        for (int i = 0; i < m.ballot().size(); i++) {
            if (m.ballot().get(i) > 0) {
                add(id, slide, participant, null, m.ballot().get(i), null).idea = m.ideas().get(i);
            }
        }
        if (m.ballot().stream().allMatch(v -> v == 0)) {
            add(id, slide, participant, null, 0, null);
        }
    }

    private static void forget(Long id, Slide slide, String participant) {
        Answer.delete("sessionId = ?1 and slideId = ?2 and participant = ?3", id, slide.id(), participant);
    }

    private static void write(Long id, Slide slide, String participant, String text, int max) {
        List<Answer> mine = Answer.list("sessionId = ?1 and slideId = ?2 and participant = ?3 and text is not null", id, slide.id(), participant);
        if (mine.size() >= max) {
            throw new Refused("limit");
        }
        if (mine.stream().noneMatch(a -> a.text.equalsIgnoreCase(text))) {
            add(id, slide, participant, null, null, text);
        }
    }

    private static Answer add(Long id, Slide slide, String participant, Integer item, Integer amount, String text) {
        Answer a = new Answer();
        a.sessionId = id;
        a.slideId = slide.id();
        a.participant = participant;
        a.item = item;
        a.amount = amount;
        a.text = text;
        a.createdAt = Instant.now();
        a.persist();
        return a;
    }
}
