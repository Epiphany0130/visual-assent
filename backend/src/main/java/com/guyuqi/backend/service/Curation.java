package com.guyuqi.backend.service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public final class Curation {
    private Curation() {}

    public record Pick(String id, String note, String difference) {}

    public static List<Pick> select(List<Pick> ranked, Set<String> candidates,
                                    Set<String> preferredDimensions, int count) {
        List<Pick> selected = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (Pick pick : ranked) {
            if (selected.size() >= count) break;
            if (pick == null || pick.id() == null || !candidates.contains(pick.id())
                    || pick.note() == null || pick.note().isBlank() || !seen.add(pick.id())) {
                continue;
            }
            String note = truncate(pick.note().strip(), 100);
            String difference = pick.difference() == null ? "" : pick.difference().strip();
            if (difference.isEmpty() && !preferredDimensions.contains(pick.id())) {
                difference = "方向或尺寸与要求不同";
            }
            selected.add(new Pick(pick.id(), note, truncate(difference, 100)));
        }
        return selected;
    }

    public static String truncate(String text, int limit) {
        int end = text.offsetByCodePoints(0, Math.min(limit, text.codePointCount(0, text.length())));
        return text.substring(0, end);
    }
}
