package de.plenarly.live;

import io.quarkus.hibernate.orm.panache.PanacheEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

/** An address that gets a personal link. Never linked to the ticket behind that link, so nobody can look up who answered what. */
@Entity
public class Invitation extends PanacheEntity {

    public enum State {
        PENDING, SENDING, SENT, FAILED
    }

    @Column(nullable = false, updatable = false)
    public Long sessionId;

    @Column(nullable = false, updatable = false, length = 254)
    public String email;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    public State state;
}
