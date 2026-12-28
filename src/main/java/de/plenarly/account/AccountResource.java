package de.plenarly.account;

import java.net.URI;

import org.eclipse.microprofile.jwt.JsonWebToken;

import io.quarkus.oidc.OidcSession;
import io.quarkus.security.Authenticated;
import io.quarkus.security.identity.SecurityIdentity;
import io.smallrye.mutiny.Uni;
import jakarta.inject.Inject;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriBuilder;

/**
 * Sign-in runs entirely on the server: Quarkus sends people to Keycloak and keeps the tokens in an
 * encrypted, http-only cookie. The logout path is handled by Quarkus itself, see application.properties.
 */
@Path("/api")
@Authenticated
public class AccountResource {

    @Inject
    SecurityIdentity identity;

    @Inject
    OidcSession session;

    /** {@code email} is null when the sign-in doesn't name one. */
    public record Me(String username, String email) {
    }

    /** Only reachable after signing in, so opening it starts the login. {@code ?prompt=create} opens the registration. */
    @GET
    @Path("/auth/login")
    public Response login() {
        return Response.seeOther(URI.create("/decks")).build();
    }

    /**
     * Keycloak changes the password, on its own page. Quarkus only sends people there when they are signed out, so this
     * forgets the session here; Keycloak still knows them. It asks for the old password if they signed in a while ago.
     */
    @GET
    @Path("/auth/password")
    public Uni<Response> changePassword(@QueryParam("ui_locales") @DefaultValue("en") String language) {
        URI change = UriBuilder.fromPath("/api/auth/password/changed").queryParam("kc_action", "UPDATE_PASSWORD")
                .queryParam("ui_locales", "{language}").build(language);
        return session.logout().replaceWith(Response.seeOther(change).build());
    }

    @GET
    @Path("/auth/password/changed")
    public Response passwordChanged() {
        return Response.seeOther(URI.create("/account")).build();
    }

    @GET
    @Path("/me")
    public Me me() {
        if (identity.getPrincipal() instanceof JsonWebToken token && token.getClaim("preferred_username") != null) {
            return new Me(token.getClaim("preferred_username"), token.getClaim("email"));
        }
        return new Me(identity.getPrincipal().getName(), null);
    }
}
