package de.plenarly.deck;

import java.time.Instant;
import java.util.UUID;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;

/** A picture on a slide. The id cannot be guessed, and whoever knows it may see the picture: the audience has no account. */
@Entity
public class Image extends PanacheEntityBase {

    @Id
    public UUID id;

    @Column(nullable = false)
    public String owner;

    @Column(nullable = false, length = 20)
    public String contentType;

    @Column(nullable = false)
    public byte[] data;

    @Column(nullable = false)
    public Instant createdAt;
}
