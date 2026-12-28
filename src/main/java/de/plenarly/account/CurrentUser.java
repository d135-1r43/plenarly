package de.plenarly.account;

import io.quarkus.security.identity.SecurityIdentity;
import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;

/** Decks, images and sessions belong to a Keycloak user id (the token's "sub"). */
@RequestScoped
public class CurrentUser {

    @Inject
    SecurityIdentity identity;

    public String id() {
        if (identity.isAnonymous()) {
            throw new IllegalStateException("Only for endpoints that require signing in");
        }
        return identity.getPrincipal().getName();
    }
}
