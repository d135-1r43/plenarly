package de.plenarly.live;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/**
 * The key in a personal link. The database only knows {@link #hash}, and answers only carry {@link #participant}. Both come
 * from the key, but without it neither leads to the other.
 */
record Ticket(String key) {

    private static final SecureRandom RANDOM = new SecureRandom();

    static Ticket create() {
        byte[] key = new byte[24];
        RANDOM.nextBytes(key);
        return new Ticket(Base64.getUrlEncoder().withoutPadding().encodeToString(key));
    }

    String hash() {
        return HexFormat.of().formatHex(digest("ticket:"));
    }

    /** The same on every device, so that one link is one person. */
    String participant() {
        return HexFormat.of().formatHex(digest("participant:")).substring(0, 36);
    }

    private byte[] digest(String purpose) {
        try {
            return MessageDigest.getInstance("SHA-256").digest((purpose + key).getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
