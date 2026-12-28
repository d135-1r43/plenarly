package de.plenarly.live;

import java.time.Instant;

import io.quarkus.hibernate.orm.panache.PanacheEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

/** Something the audience wants to know. */
@Entity
public class Question extends PanacheEntity {

    public enum State {
        OPEN, ANSWERED, HIDDEN
    }

    @Column(nullable = false)
    public Long sessionId;

    @Column(nullable = false, length = 36)
    public String participant;

    @Column(nullable = false, length = 300)
    public String text;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "varchar(10)")
    public State state;

    @Column(nullable = false)
    public Instant createdAt;
}
