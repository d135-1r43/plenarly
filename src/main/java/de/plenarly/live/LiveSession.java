package de.plenarly.live;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import de.plenarly.deck.Slide;
import de.plenarly.deck.SlidesConverter;
import io.quarkus.hibernate.orm.panache.PanacheEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.ws.rs.NotFoundException;

/** One presentation in front of one audience, with everything needed to carry on after a restart. */
@Entity
public class LiveSession extends PanacheEntity {

    /** Before the first slide, while people are joining. */
    public static final int LOBBY = -1;

    /** The steps of {@link Slide.Kind#IDEAS}. All other slides stay at the first. */
    public static final int COLLECT = 0;
    public static final int VOTE = 1;
    public static final int RANKING = 2;

    @Column(nullable = false, updatable = false)
    public String owner;

    /** The presentation it was started from. Null once that is deleted. */
    @Column(updatable = false)
    public Long deckId;

    @Column(nullable = false, length = 6)
    public String code;

    /** Lets the presenter's screen steer the session. Only the owner can read it. */
    @Column(nullable = false, length = 64)
    public String presenterKey;

    @Column(nullable = false, length = 100)
    public String title;

    @Convert(converter = SlidesConverter.class)
    @Column(nullable = false, columnDefinition = "text")
    public List<Slide> slides;

    @Column(nullable = false)
    public int slideIndex;

    /** Ids of the slides whose hidden results the presenter has shown, separated by spaces. */
    @Column(nullable = false, columnDefinition = "text")
    public String revealed;

    /** Ids of the slides that were on the screen, separated by spaces. */
    @Column(nullable = false, columnDefinition = "text")
    public String shown = "";

    /** How far slides with several steps have come, as "slide:step" separated by spaces. */
    @Column(nullable = false, columnDefinition = "text")
    public String steps = "";

    @Column(nullable = false)
    public boolean qaOpen;

    /** How many people got a personal link. Null when the code is enough to take part. Later changes go through InvitationStore. */
    @Column(updatable = false)
    public Integer invited;

    @Column(nullable = false)
    public Instant startedAt;

    public Instant endedAt;

    public static LiveSession owned(Long id, String owner) {
        return LiveSession.<LiveSession> find("id = ?1 and owner = ?2", id, owner).firstResultOptional()
                .orElseThrow(NotFoundException::new);
    }

    public static LiveSession running(String code) {
        return find("code = ?1 and endedAt is null", code).firstResult();
    }

    /** The slide on screen, or null in the lobby. */
    public Slide slide() {
        return slideIndex < 0 || slideIndex >= slides.size() ? null : slides.get(slideIndex);
    }

    public boolean resultsVisible(Slide slide) {
        return !slide.hideResults() || ids(revealed).contains(slide.id()) || step(slide) != COLLECT;
    }

    /** Whether the owner may see this answer yet: neither hidden results nor how a vote is going, until the session is over. */
    boolean known(Slide slide, Answer answer) {
        return endedAt != null || resultsVisible(slide) && (answer.text != null || slide.kind() != Slide.Kind.IDEAS || step(slide) == RANKING);
    }

    /** Nobody votes knowing the result: once it is shown, an election with hidden results takes no more ballots. */
    boolean closed(Slide slide) {
        return slide.kind() == Slide.Kind.ELECTION && slide.hideResults() && resultsVisible(slide) || step(slide) == RANKING;
    }

    public int step(Slide slide) {
        return slide.kind() != Slide.Kind.IDEAS ? COLLECT : ids(steps).stream().filter(s -> s.startsWith(slide.id() + ":"))
                .mapToInt(s -> Integer.parseInt(s.substring(s.indexOf(':') + 1))).findFirst().orElse(COLLECT);
    }

    void step(Slide slide, int step) {
        Set<String> all = ids(steps);
        all.removeIf(s -> s.startsWith(slide.id() + ":"));
        if (step != COLLECT) {
            all.add(slide.id() + ":" + step);
        }
        steps = String.join(" ", all);
    }

    void reveal(Slide slide, boolean on) {
        revealed = with(revealed, slide, on);
    }

    /** Remembers what is on the screen now. */
    void show() {
        if (slide() != null) {
            shown = with(shown, slide(), true);
        }
    }

    void forget(Slide slide) {
        shown = with(shown, slide, false);
        revealed = with(revealed, slide, false);
        step(slide, COLLECT);
    }

    private static String with(String list, Slide slide, boolean on) {
        Set<String> ids = ids(list);
        if (on) {
            ids.add(slide.id());
        } else {
            ids.remove(slide.id());
        }
        return String.join(" ", ids);
    }

    static Set<String> ids(String list) {
        return new LinkedHashSet<>(list.isEmpty() ? List.of() : List.of(list.split(" ")));
    }
}
