package de.plenarly.deck;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * One slide. {@code id} stays the same while the slide is edited and moved; answers refer to it. {@code options} are the
 * choices of a poll or the statements of a rating. Half-written slides are valid, because the editor saves while people
 * type; {@link #complete()} says whether the audience can do something with it. Until then it may be on the screen, but takes no answers.
 * <p>
 * An election has {@code lists} instead of options, a single one without a name if there are no lists. Everybody has
 * {@code votes}, may give up to {@code perCandidate} of them to the same person, and with {@code mixed} spread them over
 * several lists.
 */
public record Slide(
        @NotNull @Pattern(regexp = "[A-Za-z0-9-]{1,36}") String id,
        @NotNull Kind kind,
        @NotNull @Size(max = 160) String title,
        @Size(max = 1000) String text,
        @Pattern(regexp = "[0-9a-f-]{36}") String image,
        @NotNull @Size(max = 8) List<@NotNull @Size(max = 100) String> options,
        boolean multiple,
        boolean hideResults,
        @Size(max = 40) String low,
        @Size(max = 40) String high,
        Chart chart,
        @Size(max = 10) List<@NotNull @Valid Group> lists,
        @Min(1) @Max(MAX_VOTES) Integer votes,
        @Min(1) @Max(MAX_VOTES) Integer perCandidate,
        Boolean mixed) {

    public enum Kind {
        CONTENT, CHOICE, WORDS, OPEN, SCALE, ELECTION,
        /** An open question whose answers are voted on afterwards. */
        IDEAS
    }

    /** How the result of a poll or a rating is drawn. {@code WEB} is for ratings, which are curves with any other value. */
    public enum Chart {
        BARS, FAN, DOTS, WEB
    }

    /** A list of candidates in an election. */
    public record Group(@NotNull @Size(max = 60) String name, @NotNull @Size(max = 200) List<@NotNull @Size(max = 100) String> candidates) {
    }

    /** Slides written before these settings existed don't have them. */
    public Slide {
        chart = chart == null ? Chart.BARS : chart;
        lists = lists == null ? List.of() : lists;
        votes = votes == null ? 1 : votes;
        perCandidate = perCandidate == null ? 1 : perCandidate;
        mixed = mixed == null || mixed;
    }

    public static final int MAX_VOTES = 50;
    public static final int MAX_CANDIDATES = 60;

    /** Ratings go from 1 to this. */
    public static final int STEPS = 5;

    public boolean complete() {
        long filled = options.stream().filter(o -> !o.isBlank()).count();
        return switch (kind) {
            case CONTENT -> !title.isBlank() || text != null && !text.isBlank() || image != null;
            case CHOICE -> !title.isBlank() && filled >= 2;
            case SCALE -> !title.isBlank() && filled >= 1;
            case WORDS, OPEN, IDEAS -> !title.isBlank();
            case ELECTION -> {
                List<Group> used = filled(lists);
                long candidates = used.stream().mapToLong(g -> g.candidates().size()).sum();
                yield !title.isBlank() && candidates >= 1 && candidates <= MAX_CANDIDATES
                        && (used.size() == 1 || used.stream().noneMatch(g -> g.name().isEmpty()));
            }
        };
    }

    /** What an answer's item number refers to. The candidates of an election are counted through all lists. */
    public List<String> choices() {
        return kind == Kind.ELECTION ? lists.stream().flatMap(g -> g.candidates().stream()).toList() : options;
    }

    /** Whether somebody may vote like this: {@code ballot} has the votes for each candidate. All zero means abstaining. */
    public boolean allows(List<Integer> ballot) {
        if (!allows(ballot, choices().size())) {
            return false;
        }
        int at = 0;
        int touched = 0;
        for (Group list : lists) {
            int end = at + list.candidates().size();
            touched += ballot.subList(at, end).stream().anyMatch(v -> v > 0) ? 1 : 0;
            at = end;
        }
        return mixed || touched <= 1;
    }

    /** The same without lists, for {@code size} things to vote on. */
    public boolean allows(List<Integer> ballot, int size) {
        return ballot != null && ballot.size() == size && ballot.stream().noneMatch(v -> v == null || v < 0 || v > perCandidate)
                && ballot.stream().mapToInt(Integer::intValue).sum() <= votes;
    }

    /** People write answers to it in their own words. */
    public boolean open() {
        return kind == Kind.OPEN || kind == Kind.IDEAS;
    }

    /** Whether only the vote on the answers is different, if there is one at all. The answers fit both slides then. */
    public boolean asksTheSame(Slide other) {
        return open() && other.open() && withoutVote().equals(other.withoutVote());
    }

    private Slide withoutVote() {
        return new Slide(id, Kind.OPEN, title, text, image, options, multiple, hideResults, low, high, chart, lists, 1, 1, mixed);
    }

    private static List<Group> filled(List<Group> lists) {
        return lists.stream()
                .map(g -> new Group(g.name().strip(), g.candidates().stream().map(String::strip).filter(c -> !c.isEmpty()).toList()))
                .filter(g -> !g.candidates().isEmpty()).toList();
    }

    /** What gets presented: without empty options and stray spaces. */
    public Slide tidy() {
        return new Slide(id, kind, title.strip(), strip(text), image,
                options.stream().map(String::strip).filter(o -> !o.isEmpty()).toList(), multiple, hideResults, strip(low), strip(high), chart,
                filled(lists), votes, Math.min(perCandidate, votes), mixed);
    }

    /** Different whenever anything on the slide is. An answer has to come with the number of the slide it was given to. */
    public int fingerprint() {
        return toString().hashCode();
    }

    private static String strip(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }
}
