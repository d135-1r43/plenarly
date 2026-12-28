package de.plenarly.account;

import org.eclipse.microprofile.jwt.JsonWebToken;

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

    /** What other people see. */
    public String name() {
        String name = identity.getPrincipal() instanceof JsonWebToken token ? token.getClaim("preferred_username") : null;
        return name == null ? identity.getPrincipal().getName() : name;
    }
}
