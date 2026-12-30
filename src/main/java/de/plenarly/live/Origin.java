package de.plenarly.live;

import io.quarkus.websockets.next.HttpUpgradeCheck;
import io.quarkus.websockets.next.UserData.TypedKey;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.ApplicationScoped;

/** Remembers for each connection where it comes from. Afterwards only the proxy's address is left. */
@ApplicationScoped
public class Origin implements HttpUpgradeCheck {

    static final TypedKey<String> IP = TypedKey.forString("ip");

    @Override
    public Uni<CheckResult> perform(HttpUpgradeContext context) {
        var address = context.httpRequest().remoteAddress();
        if (address != null && address.host() != null) {
            context.userData().put(IP, address.host());
        }
        return CheckResult.permitUpgrade();
    }
}
