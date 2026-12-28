package de.plenarly.live;

import java.time.Instant;

import io.quarkus.hibernate.orm.panache.PanacheEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;

/**
 * One pick, rating, word or text. Picks have an {@code item} (which option), ratings an item (which statement) and an
 * {@code amount}, words and texts a {@code text}. In an election the item is the candidate and the amount their votes; whoever
 * abstains has a single row without an item. Votes on ideas are the same, with the row of the {@code idea} instead of an item.
 */
@Entity
public class Answer extends PanacheEntity {

    @Column(nullable = false)
    public Long sessionId;

    @Column(nullable = false, length = 36)
    public String slideId;

    @Column(nullable = false, length = 36)
    public String participant;

    public Integer item;

    public Integer amount;

    /** Another answer to the same slide. */
    public Long idea;

    @Column(length = 250)
    public String text;

    /** Taken off the screen by the presenter. */
    @Column(nullable = false)
    public boolean hidden;

    @Column(nullable = false)
    public Instant createdAt;
}
