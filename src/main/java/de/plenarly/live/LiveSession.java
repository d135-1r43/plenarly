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
        return !slide.hideResults() || ids(revealed).contains(slide.id());
    }

    /** Nobody votes knowing the result: once it is shown, an election with hidden results takes no more ballots. */
    boolean closed(Slide slide) {
        return slide.kind() == Slide.Kind.ELECTION && slide.hideResults() && resultsVisible(slide);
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
