package de.plenarly.live;

import java.time.Duration;
import java.util.Arrays;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.eclipse.microprofile.config.inject.ConfigProperty;

import io.github.bucket4j.Bucket;
import io.netty.util.NetUtil;
import jakarta.enterprise.context.ApplicationScoped;

/**
 * Stops programs that try out session codes. Only wrong codes count, because a whole audience often shares one IP address.
 * The rate limiter's annotations can't do that: they count every call.
 */
@ApplicationScoped
public class Guesses {

    /** Wrong codes in ten minutes. Enough for the typos in a full hall, but trying out all codes would take weeks. */
    @ConfigProperty(name = "plenarly.wrong-codes", defaultValue = "300")
    int most;

    private final Map<String, Bucket> networks = new ConcurrentHashMap<>();

    boolean tooMany(String ip) {
        Bucket left = networks.get(network(ip));
        return left != null && left.getAvailableTokens() == 0;
    }

    void wrong(String ip) {
        networks.computeIfAbsent(network(ip), n -> Bucket.builder()
                .addLimit(limit -> limit.capacity(most).refillGreedy(most, Duration.ofMinutes(10))).build()).tryConsume(1);
    }

    /** Addresses that have not guessed for a while. */
    void forget() {
        networks.values().removeIf(left -> left.getAvailableTokens() >= most);
    }

    /** With IPv6 everybody has countless addresses, but they share the first half. */
    private static String network(String ip) {
        byte[] address = ip == null ? null : NetUtil.createByteArrayFromIpAddressString(ip);
        return address == null || address.length != 16 ? String.valueOf(ip) : Arrays.toString(Arrays.copyOf(address, 8));
    }
}
