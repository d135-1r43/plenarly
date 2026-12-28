package de.plenarly.account;

import java.net.URI;

import org.eclipse.microprofile.jwt.JsonWebToken;

import io.quarkus.security.Authenticated;
import io.quarkus.security.identity.SecurityIdentity;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.core.Response;

/**
 * Sign-in runs entirely on the server: Quarkus sends people to Keycloak and keeps the tokens in an
 * encrypted, http-only cookie. The logout path is handled by Quarkus itself, see application.properties.
 */
@Path("/api")
@Authenticated
public class AccountResource {

    @Inject
    SecurityIdentity identity;

    public record Me(String username) {
    }

    /** Only reachable after signing in, so opening it starts the login. {@code ?prompt=create} opens the registration. */
    @GET
    @Path("/auth/login")
    public Response login() {
        return Response.seeOther(URI.create("/decks")).build();
    }

    @GET
    @Path("/me")
    public Me me() {
        String username = identity.getPrincipal() instanceof JsonWebToken token ? token.getClaim("preferred_username") : null;
        return new Me(username == null ? identity.getPrincipal().getName() : username);
    }
}
