package de.plenarly.deck;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;

@ApplicationScoped
public class Images {

    @Inject
    EntityManager em;

    /** The type found in the bytes themselves, or null. What the browser claims doesn't count; SVG can carry scripts and is refused. */
    static String typeOf(byte[] b) {
        if (starts(b, 0, 0x89, 'P', 'N', 'G')) {
            return "image/png";
        }
        if (starts(b, 0, 0xFF, 0xD8, 0xFF)) {
            return "image/jpeg";
        }
        if (starts(b, 0, 'G', 'I', 'F', '8')) {
            return "image/gif";
        }
        if (starts(b, 0, 'R', 'I', 'F', 'F') && starts(b, 8, 'W', 'E', 'B', 'P')) {
            return "image/webp";
        }
        return null;
    }

    private static boolean starts(byte[] b, int at, int... wanted) {
        if (b == null || b.length < at + wanted.length) {
            return false;
        }
        for (int i = 0; i < wanted.length; i++) {
            if ((b[at + i] & 0xFF) != wanted[i]) {
                return false;
            }
        }
        return true;
    }

    /**
     * Removes pictures that are on no slide any more. Copies and past sessions share them, so all of the owner's are searched.
     * Recent ones stay: an open editor may be about to save them.
     */
    public void deleteUnused(String owner) {
        em.flush();
        em.createNativeQuery("""
                delete from image i where i.owner = :owner and i.created_at < now() - interval '1 day'
                and not exists (select 1 from deck d where d.owner = i.owner and position(cast(i.id as text) in d.slides) > 0)
                and not exists (select 1 from live_session s where s.owner = i.owner and position(cast(i.id as text) in s.slides) > 0)
                """).setParameter("owner", owner).executeUpdate();
    }
}
