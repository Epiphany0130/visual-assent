package com.guyuqi.backend.service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public final class Curation {
    private Curation() {}

    public record Pick(String id, String note, String difference) {}
    public record Selection(List<Pick> matches, List<Pick> similar) {}

    public static Selection select(List<Pick> ranked, Set<String> candidates, Set<String> exact, int count) {
        List<Pick> matches = new ArrayList<>();
        List<Pick> similar = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (Pick pick : ranked) {
            if (pick == null || pick.id() == null || !candidates.contains(pick.id())
                    || pick.note() == null || pick.note().isBlank() || !seen.add(pick.id())) {
                continue;
            }
            String note = truncate(pick.note(), 100);
            String difference = pick.difference() == null ? "匹配程度未确认" : pick.difference().strip();
            if (difference.isEmpty() && exact.contains(pick.id())) {
                if (matches.size() < count) {
                    matches.add(new Pick(pick.id(), note, ""));
                }
            } else {
                if (difference.isEmpty()) {
                    difference = "方向或尺寸与要求不同";
                }
                similar.add(new Pick(pick.id(), note, truncate(difference, 100)));
            }
        }
        return new Selection(matches, similar.stream().limit(count - matches.size()).toList());
    }

    public static String truncate(String text, int limit) {
        int end = text.offsetByCodePoints(0, Math.min(limit, text.codePointCount(0, text.length())));
        return text.substring(0, end);
    }
}
