package de.plenarly.live;

import java.util.List;

/**
 * Everything a browser may send; {@code t} says which fields matter. {@code asked} is {@link de.plenarly.deck.Slide#fingerprint()} of
 * the slide on their screen. {@code ideas} says what the votes in {@code ballot} are for.
 */
public record ClientMessage(String t, String key, String participant, String ticket, String slide, Integer index, Boolean on, Long id,
        List<Integer> picks, List<Integer> ratings, List<Integer> ballot, String text, Question.State state,
        Integer count, Integer asked, List<Long> ideas) {
}
