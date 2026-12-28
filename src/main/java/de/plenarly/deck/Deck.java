package de.plenarly.deck;

import java.time.Instant;
import java.util.List;

import io.quarkus.hibernate.orm.panache.PanacheEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Version;
import jakarta.ws.rs.NotFoundException;

@Entity
public class Deck extends PanacheEntity {

    @Column(nullable = false, updatable = false)
    public String owner;

    @Version
    public int version;

    @Column(nullable = false, length = 100)
    public String title;

    @Convert(converter = SlidesConverter.class)
    @Column(nullable = false, columnDefinition = "text")
    public List<Slide> slides;

    @Column(nullable = false)
    public Instant updatedAt;

    /** The only way to load a single deck: somebody else's is as good as missing. */
    public static Deck owned(Long id, String owner) {
        return Deck.<Deck> find("id = ?1 and owner = ?2", id, owner).firstResultOptional().orElseThrow(NotFoundException::new);
    }

    public boolean ready() {
        return !slides.isEmpty() && slides.stream().allMatch(Slide::complete);
    }

    public String displayTitle(Wording wording) {
        return title.isBlank() ? wording.untitled : title;
    }
}
