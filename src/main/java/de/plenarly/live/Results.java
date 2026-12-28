package de.plenarly.live;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import de.plenarly.deck.Slide;

/** What an audience said about one slide. Only the list that fits the kind of slide is filled; {@code abstained} is for elections. */
public record Results(long people, List<Integer> counts, List<Rating> ratings, List<Word> words, List<Entry> entries, Integer abstained) {

    /** {@code spread} counts the votes for every step, from the lowest to the highest. */
    public record Rating(double average, int count, List<Integer> spread) {
    }

    public record Word(String text, int count) {
    }

    public record Entry(Long id, String text) {
    }

    /** Hidden answers still count as people, but don't show up. */
    static Results of(Slide slide, List<Answer> answers) {
        long people = answers.stream().map(a -> a.participant).distinct().count();
        return switch (slide.kind()) {
            case CONTENT -> new Results(0, null, null, null, null, null);
            case CHOICE -> new Results(people, counts(slide.options().size(), 0, answers.stream().map(a -> a.item).toList()), null, null, null, null);
            case SCALE -> new Results(people, null, ratings(slide, answers), null, null, null);
            case WORDS -> new Results(people, null, null, words(answers), null, null);
            case OPEN -> new Results(people, null, null, null, answers.stream().filter(a -> !a.hidden)
                    .sorted(Comparator.comparing((Answer a) -> a.id).reversed()).map(a -> new Entry(a.id, a.text)).toList(), null);
            case ELECTION -> new Results(people, votes(slide.choices().size(), answers), null, null, null,
                    (int) answers.stream().filter(a -> a.item == null).count());
        };
    }

    private static List<Integer> counts(int size, int lowest, List<Integer> values) {
        int[] counts = new int[size];
        for (Integer value : values) {
            if (value != null && value >= lowest && value - lowest < size) {
                counts[value - lowest]++;
            }
        }
        return Arrays.stream(counts).boxed().toList();
    }

    private static List<Integer> votes(int size, List<Answer> answers) {
        int[] votes = new int[size];
        answers.stream().filter(a -> a.item != null).forEach(a -> votes[a.item] += a.amount);
        return Arrays.stream(votes).boxed().toList();
    }

    private static List<Rating> ratings(Slide slide, List<Answer> answers) {
        List<Rating> all = new ArrayList<>();
        for (int i = 0; i < slide.options().size(); i++) {
            int item = i;
            List<Integer> amounts = answers.stream().filter(a -> a.item != null && a.item == item).map(a -> a.amount).toList();
            double average = amounts.stream().mapToInt(Integer::intValue).average().orElse(0);
            all.add(new Rating(Math.round(average * 10) / 10.0, amounts.size(), counts(Slide.STEPS, 1, amounts)));
        }
        return all;
    }

    /** "Trust" and "trust" are the same word, shown the way most people wrote it. */
    private static List<Word> words(List<Answer> answers) {
        Map<String, Map<String, Integer>> spellings = new LinkedHashMap<>();
        answers.stream().filter(a -> !a.hidden).sorted(Comparator.comparing(a -> a.id))
                .forEach(a -> spellings.computeIfAbsent(a.text.toLowerCase(Locale.ROOT), k -> new HashMap<>()).merge(a.text, 1, Integer::sum));
        return spellings.values().stream()
                .map(s -> new Word(s.entrySet().stream()
                        .max(Map.Entry.<String, Integer> comparingByValue().thenComparing(Map.Entry.comparingByKey())).orElseThrow().getKey(),
                        s.values().stream().mapToInt(Integer::intValue).sum()))
                .sorted(Comparator.comparingInt(Word::count).reversed()).toList();
    }
}
